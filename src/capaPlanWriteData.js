import { requireCapaIncident, requireCapaAction } from './capaQueryData'
import { planValues, planField, requirePlanPatch, validPlanDate, PLAN_WRITING, PLAN_RUNNING, PLAN_TEXT_FIELDS } from './capaPlanFields'

const copy = v => JSON.parse(JSON.stringify(v))
const fail = () => { throw new Error('CAPA 계획의 사건·문서·조치·권한 연결을 확인해 주세요') }
export function validatePlan(data, id) {
  const p = data?.sections?.plan
  if (data?.incident_id !== requireCapaIncident(id) || !p || p.capa_no !== data.capa_no || !Array.isArray(p.actions)) fail()
  if (typeof data.can_edit !== 'boolean' || typeof data.can_approve !== 'boolean' || !Array.isArray(data.missing_fields)) fail()
  const ids = new Set()
  for (const a of p.actions) { requireCapaAction(a.action_id); if (ids.has(a.action_id) || !a.cause_label || !a.action_type) fail(); ids.add(a.action_id) }
  if (!(p.approved_date === null || validPlanDate(p.approved_date)) || p.approved_date && !Number.isSafeInteger(p.approver?.person_id)) fail()
  return data
}
export const planIdentity = d => ({ incident_id: d.incident_id, capa_id: d.capa_id, capa_no: d.capa_no, product_code: d.sections.plan.product_code,
  batch_no: d.sections.plan.batch_no, incident_no: d.sections.plan.incident_no, rca_no: d.sections.plan.rca_no })
export function matchPlan(identity, data) { if (identity && JSON.stringify(identity) !== JSON.stringify(planIdentity(data))) fail() }
export const planWriteState = () => ({ server: null, identity: null, values: {}, baseline: null, edits: {}, generation: 0, version: 0, anchorVersion: null,
  processing: false, approving: false, needsReview: false, needsApprovalCheck: false, receipt: null, error: '', cacheError: '' })
export const planDirty = state => state.baseline ? Object.keys(state.values).filter(k => state.values[k] !== state.baseline[k]) : []
export const planSnapshot = s => copy({ values: s.values, baseline: s.baseline, edits: s.edits, generation: s.generation, version: s.version, anchorVersion: s.anchorVersion })
export const planCanEdit = s => s.server?.can_edit === true && s.server.status === PLAN_WRITING && !s.server.sections.plan.approved_date
export const planInputLocked = s => !planCanEdit(s) || s.approving || s.needsApprovalCheck || s.needsReview
export const isPlanPhase = s => !!s.server && ([PLAN_WRITING, PLAN_RUNNING].includes(s.server.status) || s.needsApprovalCheck || s.needsReview || planDirty(s).length > 0)
export const planApproved = d => !!d?.sections.plan.approved_date && !!d.sections.plan.approver && !d.can_edit && !d.can_approve && [PLAN_RUNNING, '완료보고서 작성 중', '완료'].includes(d.status)
export function acceptPlan(state, data, snapshot, mutation = false) {
  matchPlan(state.identity, data)
  if (!mutation && snapshot.version !== state.version) return false
  const baseline = planValues(data), dirty = planDirty(snapshot)
  if (!mutation && dirty.some(k => baseline[k] !== snapshot.baseline[k] && baseline[k] !== state.values[k])) state.needsReview = true
  if (!mutation && dirty.length && state.anchorVersion !== baseline.plan_version) state.needsReview = true
  for (const [k, value] of Object.entries(baseline)) {
    const untouched = (state.edits[k] ?? 0) === (snapshot.edits[k] ?? 0) && state.values[k] === snapshot.values[k]
    const requested = dirty.includes(k)
    if (untouched && (!mutation || !requested || value === snapshot.values[k]) && (mutation || !snapshot.baseline || !Object.hasOwn(snapshot.baseline, k) || snapshot.values[k] === snapshot.baseline[k])) state.values[k] = value
    state.edits[k] ??= 0
  }
  for (const k of Object.keys(state.values)) if (!Object.hasOwn(baseline, k) && !dirty.includes(k) && state.values[k] === snapshot.values[k] && (state.edits[k] ?? 0) === (snapshot.edits[k] ?? 0)) delete state.values[k]
  state.server = data; state.identity = planIdentity(data); state.baseline = baseline; state.version++
  if (mutation || !planDirty(state).length) state.anchorVersion = baseline.plan_version
  if (state.needsReview) state.error = '서버 계획 버전 또는 입력 대상이 변경됐습니다. 입력을 보존했습니다. 다시 불러온 뒤 미저장 입력을 검토해 주세요.'
  else if (planDirty(state).length && !planCanEdit(state)) state.error = '현재 저장 권한으로 저장할 수 없는 미저장 계획 입력을 보존했습니다.'
  return true
}
export function planPatch(state, snapshot = planSnapshot(state)) {
  const body = {}, actions = new Map(), current = planValues(state.server)
  for (const key of planDirty(snapshot)) {
    const target = planField(key)
    if (!Object.hasOwn(current, key)) throw new Error('서버에서 없어진 조치의 입력을 보존했습니다. 현재 조치 목록을 확인해 주세요.')
    if (snapshot.values[key] === current[key]) continue
    if (!target.action_id) body.plan_version = snapshot.values[key]
    else { if (!actions.has(target.action_id)) actions.set(target.action_id, { action_id: target.action_id }); actions.get(target.action_id)[target.field] = snapshot.values[key] }
  }
  if (actions.size) body.actions = [...actions.values()]
  return requirePlanPatch(body)
}
export function planMissing(state) {
  const missing = [], p = state.server?.sections.plan
  if (!String(state.values.plan_version ?? '').trim()) missing.push('plan_version')
  if (!p?.actions.length) missing.push('actions')
  for (const action of p?.actions ?? []) for (const field of PLAN_TEXT_FIELDS) {
    const value = state.values[JSON.stringify([action.action_id, field])]
    if (typeof value !== 'string' || !value.trim()) missing.push(`${action.action_id}.${field}`)
  }
  return missing
}
export function planApprovalReason(s) {
  if (!s.server) return 'CAPA 계획을 불러오는 중입니다.'
  if (s.needsApprovalCheck) return '이전 계획 승인 결과를 먼저 조회합니다.'
  if (s.needsReview) return '변경된 서버 계획을 다시 불러와 검토해 주세요.'
  if (s.server.sections.plan.approved_date) return '이미 승인된 CAPA 계획입니다.'
  if (s.server.status !== PLAN_WRITING || !s.server.can_approve) return '현재 사건 상태와 담당 QA 권한으로 계획을 승인할 수 없습니다.'
  if (planDirty(s).length && !planCanEdit(s)) return '저장 권한이 없어 미저장 입력을 승인에 반영할 수 없습니다.'
  if (planMissing(s).length) return '계획 버전과 조치의 필수 입력을 확인해 주세요.'
  return ''
}
export function planInputRecord(s) {
  return planDirty(s).length || s.needsApprovalCheck || s.needsReview ? copy({ identity: s.identity, baseline: s.baseline, values: s.values, anchorVersion: s.anchorVersion,
    needsReview: s.needsReview, needsApprovalCheck: s.needsApprovalCheck, receipt: s.receipt }) : null
}
export function restorePlanInput(s, record) {
  if (!record) return
  if (!record.identity || !record.baseline || !record.values) fail()
  for (const key of [...Object.keys(record.baseline), ...Object.keys(record.values)]) planField(key)
  Object.assign(s, { identity: record.identity, baseline: record.baseline, values: record.values, anchorVersion: record.anchorVersion,
    needsReview: record.needsReview === true, needsApprovalCheck: record.needsApprovalCheck === true, receipt: record.receipt ?? null })
}
