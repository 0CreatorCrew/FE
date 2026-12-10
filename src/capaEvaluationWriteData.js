import { requireCapaIncident } from './capaQueryData'

export const EVALUATION_FIELDS = ['evidence_summary', 'review_opinion', 'overall_judgment']
export const EVALUATION_JUDGMENTS = { effective: '효과적', insufficient: '미흡', observe: '추가 관찰' }
export const EVALUATION_WRITING = 'CAPA 진행 중'
export const EVALUATION_APPROVED = '완료보고서 작성 중'
const copy = value => JSON.parse(JSON.stringify(value))
const fail = () => { throw new Error('유효성 평가의 필드·권한·사건 연결을 확인해 주세요') }
export function evaluationFields(value) {
  return Object.fromEntries(EVALUATION_FIELDS.map(field => [field, value[field]]))
}
export function requireEvaluationPatch(patch) {
  if (!patch || Array.isArray(patch) || Object.keys(patch).some(field => !EVALUATION_FIELDS.includes(field))) fail()
  for (const [field, value] of Object.entries(patch)) {
    if (field === 'overall_judgment' ? value !== null && !Object.values(EVALUATION_JUDGMENTS).includes(value) : value !== null && typeof value !== 'string') fail()
  }
  return { ...patch }
}
export function validateEvaluationServer(data, incidentId) {
  if (data?.incident_id !== requireCapaIncident(incidentId)) fail()
  for (const key of ['can_edit', 'can_approve', 'actions_done', 'capa_running']) if (typeof data[key] !== 'boolean') fail()
  if (!Array.isArray(data.pending_actions) || !Array.isArray(data.missing_fields)) fail()
  if (!data.review || EVALUATION_FIELDS.some(field => !Object.hasOwn(data.review, field))) fail()
  requireEvaluationPatch(evaluationFields(data.review))
  if (!(data.review.approved_at === null || typeof data.review.approved_at === 'string' && Number.isFinite(Date.parse(data.review.approved_at)))) fail()
  return data
}
export const evaluationIdentity = data => ({ incident_id: data.incident_id, capa_id: data.capa_id, capa_no: data.capa_no, product_code: data.product_code, batch_no: data.batch_no })
export function matchEvaluation(identity, data) {
  if (identity && JSON.stringify(identity) !== JSON.stringify(evaluationIdentity(data))) fail()
  return data
}
export function evaluationWriteState() {
  return { server: null, identity: null, baseline: null, values: Object.fromEntries(EVALUATION_FIELDS.map(f => [f, null])),
    edits: Object.fromEntries(EVALUATION_FIELDS.map(f => [f, 0])), generation: 0, version: 0,
    processing: false, approving: false, needsApprovalCheck: false, receipt: null, error: '', cacheError: '' }
}
export const evaluationDirty = state => state.baseline ? EVALUATION_FIELDS.filter(f => state.values[f] !== state.baseline[f]) : []
export const evaluationSnapshot = state => copy({ baseline: state.baseline, values: state.values, edits: state.edits, version: state.version, generation: state.generation })
export function evaluationPatch(state, snapshot = evaluationSnapshot(state)) {
  return requireEvaluationPatch(Object.fromEntries(EVALUATION_FIELDS.filter(f => snapshot.baseline && snapshot.values[f] !== snapshot.baseline[f]).map(f => [f, snapshot.values[f]])))
}
export function acceptEvaluation(state, data, snapshot, mutation = false) {
  matchEvaluation(state.identity, data)
  if (!mutation && snapshot.version !== state.version) return false
  const baseline = evaluationFields(data.review)
  for (const field of EVALUATION_FIELDS) {
    const untouched = state.edits[field] === snapshot.edits[field] && state.values[field] === snapshot.values[field]
    if (untouched && (mutation || !snapshot.baseline || snapshot.values[field] === snapshot.baseline[field])) state.values[field] = baseline[field]
  }
  state.server = data; state.identity = evaluationIdentity(data); state.baseline = baseline; state.version++
  if (evaluationDirty(state).length && !evaluationCanEdit(state)) state.error = '현재 서버 권한으로 저장할 수 없는 미저장 입력을 보존했습니다.'
  return true
}
export const evaluationCanEdit = state => state.server?.can_edit === true && state.server.status === EVALUATION_WRITING && !state.server.review.approved_at
export const evaluationInputLocked = state => !evaluationCanEdit(state) || state.approving || state.needsApprovalCheck
export function evaluationApprovalReason(state, { required = true } = {}) {
  const server = state.server
  if (!server) return '평가 자료를 불러오는 중입니다.'
  if (state.needsApprovalCheck) return '이전 승인 결과를 먼저 조회합니다.'
  if (server.review.approved_at) return '이미 승인된 평가입니다.'
  if (!server.actions_done || server.pending_actions.length) return `미완료 조치: ${server.pending_actions.join(', ') || '등록된 조치 없음'}`
  if (server.capa_running) return 'CAPA가 평가를 작성 중입니다.'
  if (!server.can_approve || server.status !== EVALUATION_WRITING) return '현재 계정·사건 상태에서는 평가를 승인할 수 없습니다.'
  if (evaluationDirty(state).length && !evaluationCanEdit(state)) return '저장 권한이 없어 미저장 입력을 승인에 반영할 수 없습니다.'
  if (required && (!state.values.review_opinion?.trim() || !state.values.overall_judgment)) return '평가 의견과 종합 판정을 입력해 주세요.'
  return ''
}
export function evaluationWriteForm(state) {
  const approved = !!state.server?.review.approved_at, dirty = evaluationDirty(state).length > 0
  return { summary: state.values.evidence_summary ?? (evaluationCanEdit(state) ? '' : '기록 없음'), opinion: state.values.review_opinion ?? '',
    decision: Object.keys(EVALUATION_JUDGMENTS).find(key => EVALUATION_JUDGMENTS[key] === state.values.overall_judgment) ?? null,
    status: approved ? 'completed' : 'draft', statusLabel: [state.server?.evaluation.statusLabel, dirty ? '미저장 입력 있음' : ''].filter(Boolean).join(' / '),
    processing: state.processing, generating: false, error: state.error || state.cacheError, reason: evaluationApprovalReason(state) }
}
export function evaluationInputRecord(state) {
  return evaluationDirty(state).length || state.needsApprovalCheck ? copy({ identity: state.identity, baseline: state.baseline, values: state.values, needsApprovalCheck: state.needsApprovalCheck, receipt: state.receipt }) : null
}
export function restoreEvaluationInput(state, record) {
  if (!record) return
  requireEvaluationPatch(record.values); requireEvaluationPatch(record.baseline)
  if (!record.identity || EVALUATION_FIELDS.some(f => !Object.hasOwn(record.values, f) || !Object.hasOwn(record.baseline, f))) fail()
  state.identity = record.identity; state.baseline = record.baseline; state.values = record.values
  state.needsApprovalCheck = record.needsApprovalCheck === true; state.receipt = record.receipt ?? null
}
