import { requireCapaIncident } from './capaQueryData'

export const COMPLETION_FIELDS = ['final_disposition', 'qa_review_comment']
export const COMPLETION_DISPOSITIONS = ['출하 승인', '폐기', '재가공']
export const COMPLETION_WRITING = '완료보고서 작성 중'
export const COMPLETION_CLOSED = '완료'
export const COMPLETION_ROWS = { '최종 처분 상태': 'final_disposition', 'QA 최종 검토 의견': 'qa_review_comment' }
const copy = value => JSON.parse(JSON.stringify(value))
const fail = () => { throw new Error('완료보고서의 QA 입력·권한·사건 연결을 확인해 주세요') }
const valuesOf = data => Object.fromEntries(COMPLETION_FIELDS.map(f => [f, data.sections.qa_review[f]]))
function validateValues(values) {
  if (!values || COMPLETION_FIELDS.some(f => !Object.hasOwn(values, f))) fail()
  if (values.final_disposition !== null && !COMPLETION_DISPOSITIONS.includes(values.final_disposition)) fail()
  if (values.qa_review_comment !== null && typeof values.qa_review_comment !== 'string') fail()
  return values
}
export function requireCompletionPatch(patch) {
  if (!patch || Array.isArray(patch) || Object.keys(patch).some(f => !COMPLETION_FIELDS.includes(f))) fail()
  for (const [field, value] of Object.entries(patch)) {
    if (field === 'final_disposition' && !COMPLETION_DISPOSITIONS.includes(value)) throw new Error('완료보고서 최종 처분 상태는 출하 승인, 폐기, 재가공 중 하나여야 합니다.')
    if (field === 'qa_review_comment' && typeof value !== 'string') fail()
  }
  return { ...patch }
}
export function validateCompletion(data, id) {
  if (data?.incident_id !== requireCapaIncident(id) || data.completion_no !== data.sections?.basic?.completion_no || !data.completion_no) fail()
  if (typeof data.can_edit !== 'boolean' || typeof data.can_approve !== 'boolean' || !Array.isArray(data.missing_fields)) fail()
  validateValues(valuesOf(data))
  const qa = data.sections.qa_review, stamp = qa.qa_approved_at
  if (!(stamp === null || typeof stamp === 'string' && Number.isFinite(Date.parse(stamp)))) fail()
  if (stamp && (!Number.isSafeInteger(qa.qa_approver?.person_id) || qa.qa_approver.person_id <= 0)) fail()
  return data
}
export const completionIdentity = data => ({ incident_id: data.incident_id, completion_no: data.completion_no,
  product_code: data.sections.basic.product_code, batch_no: data.sections.basic.batch_no,
  capa_no: data.sections.actions.capa_no, rca_no: data.sections.causes.rca_no,
  documents: data.sections.basic.linked_documents?.map(d => [d.kind, d.document_no]).sort() })
export function matchCompletion(identity, data) {
  if (identity && JSON.stringify(identity) !== JSON.stringify(completionIdentity(data))) fail()
}
export function completionWriteState() {
  return { server: null, identity: null, baseline: null, values: { final_disposition: null, qa_review_comment: null },
    edits: { final_disposition: 0, qa_review_comment: 0 }, generation: 0, version: 0, processing: false, approving: false,
    needsApprovalCheck: false, receipt: null, error: '', cacheError: '' }
}
export const completionSnapshot = state => copy({ values: state.values, baseline: state.baseline, edits: state.edits, version: state.version })
export const completionDirty = state => state.baseline ? COMPLETION_FIELDS.filter(f => state.values[f] !== state.baseline[f]) : []
export const completionCanEdit = state => state.server?.can_edit === true && state.server.status === COMPLETION_WRITING && !state.server.sections.qa_review.qa_approved_at
export const completionInputLocked = state => !completionCanEdit(state) || state.approving || state.needsApprovalCheck
export const completionClosed = data => data?.status === COMPLETION_CLOSED && !!data.sections.qa_review.qa_approved_at && !data.can_edit && !data.can_approve
export function completionPatch(state, snapshot = completionSnapshot(state)) {
  return requireCompletionPatch(Object.fromEntries(COMPLETION_FIELDS.filter(f => snapshot.baseline && snapshot.values[f] !== snapshot.baseline[f]).map(f => [f, snapshot.values[f]])))
}
export function acceptCompletion(state, data, snapshot, mutation = false) {
  matchCompletion(state.identity, data)
  if (!mutation && snapshot.version !== state.version) return false
  const baseline = valuesOf(data)
  for (const f of COMPLETION_FIELDS) {
    const untouched = state.edits[f] === snapshot.edits[f] && state.values[f] === snapshot.values[f]
    if (untouched && (mutation || !snapshot.baseline || snapshot.values[f] === snapshot.baseline[f])) state.values[f] = baseline[f]
  }
  state.server = data; state.identity = completionIdentity(data); state.baseline = baseline; state.version++
  if (completionDirty(state).length && !completionCanEdit(state)) state.error = '현재 저장 권한으로 저장할 수 없는 미저장 입력을 보존했습니다.'
  return true
}
export function completionApprovalReason(state, { required = true } = {}) {
  const server = state.server
  if (!server) return '완료보고서를 불러오는 중입니다.'
  if (state.needsApprovalCheck) return '이전 종결 승인 결과를 먼저 조회합니다.'
  if (server.status === COMPLETION_CLOSED || server.sections.qa_review.qa_approved_at) return '이미 종결된 완료보고서입니다.'
  if (server.status !== COMPLETION_WRITING) return '현재 사건 상태에서는 종결 승인할 수 없습니다.'
  if (!server.can_approve) return '담당 QA 권한과 선행 최종 CAPA 보고서 승인을 확인해 주세요.'
  if (completionDirty(state).length && !completionCanEdit(state)) return '저장 권한이 없어 미저장 입력을 승인에 반영할 수 없습니다.'
  if (required && (!state.values.final_disposition || !state.values.qa_review_comment?.trim())) return '최종 처분 상태와 QA 최종 검토 의견을 입력해 주세요.'
  return ''
}
export const completionRowField = (section, key) => section === 5 ? COMPLETION_ROWS[key] : undefined
export function completionDraftReport(state) {
  if (!state.server) return null
  const report = copy(state.server.report)
  // QA 입력만 얹는다. 미저장 입력이 있어도 1~4절은 매번 최신 서버 자료다.
  for (const row of report.sections.find(s => s.no === 5).rows) {
    const field = completionRowField(5, row.k)
    if (field) row.v = state.values[field] ?? (completionCanEdit(state) ? '' : '기록 없음')
  }
  return report
}
export function completionInputRecord(state) {
  return completionDirty(state).length || state.needsApprovalCheck ? copy({ identity: state.identity, baseline: state.baseline, values: state.values, needsApprovalCheck: state.needsApprovalCheck, receipt: state.receipt }) : null
}
export function restoreCompletionInput(state, record) {
  if (!record) return
  validateValues(record.values); validateValues(record.baseline)
  if (!record.identity) fail()
  state.identity = record.identity; state.values = record.values; state.baseline = record.baseline
  state.needsApprovalCheck = record.needsApprovalCheck === true; state.receipt = record.receipt ?? null
}
