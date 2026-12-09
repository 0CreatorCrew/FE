// 실제 사건 조회는 mock 제출·실행·승인 조건을 만들지 않는다.
export const CAPA_QUERY_REASON = '이번 연결은 조회 전용입니다. 저장·승인·재생성은 지원하지 않습니다.'
const fail = () => { throw new Error('CAPA 조회 응답의 식별자 또는 자료 형식을 확인해 주세요') }
const text = value => typeof value === 'string' && value.length ? value : fail()
const list = value => Array.isArray(value) ? value : fail()
export function requireCapaIncident(value) {
  const id = String(value ?? '')
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) fail()
  return Number(id)
}
export function requireCapaAction(value) {
  return typeof value === 'string' && /^(CA|PA)-R\d+-\d+$/.test(value) ? value : fail()
}
export function capaQueryNumber(value) {
  if (value === null) return null
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^-?\d+(\.\d+)?$/.test(value))) fail()
  return Number.isFinite(Number(value)) ? Number(value) : fail()
}
function readBatch(point) {
  requireCapaIncident(point.order_id)
  return { ...point, batch_no: text(point.batch_no), yield_pct: capaQueryNumber(point.yield_pct), yield_lower_limit: capaQueryNumber(point.yield_lower_limit) }
}
function readMetric(metric) {
  if (![true, false, null].includes(metric.met)) fail()
  return { ...metric, id: text(metric.variable), causeId: list(metric.cause_labels).join(', '), unit: metric.unit ?? '',
    before: capaQueryNumber(metric.before), after: capaQueryNumber(metric.after),
    after_batches: list(metric.after_batches).map(point => ({ ...point, batch_no: text(point.batch_no), value: capaQueryNumber(point.value) })) }
}
export function readCapaEffectiveness(value, incidentId) {
  if (value?.incident_id !== requireCapaIncident(incidentId)) fail()
  requireCapaIncident(value.capa_id)
  text(value.capa_no); text(value.product_code); text(value.batch_no)
  const points = list(value.yield_chart).map(readBatch)
  if (points.some(point => !['조치 전', '일탈', '조치 후'].includes(point.phase) || (point.phase === '일탈' && point.batch_no !== value.batch_no))) fail()
  if (new Set(points.map(point => point.order_id)).size !== points.length) fail()
  const metrics = list(value.metrics).map(readMetric)
  const evaluation = readReview(value)
  return { ...value, real: true, yield_chart: points, metrics, evaluation,
    correctivePoints: list(value.applied_actions).map(action => ({ key: requireCapaAction(action.action_id), text: `${action.cause_label} ${action.action_desc} (${action.status})` })),
    comparison: { points, incidentBatch: value.batch_no, yield: { label: '조치 전후 타정 수율', unit: '%' }, metrics, evidence: list(value.evidence) } }
}
function readReview(value) {
  const review = value.review
  if (!review || ![null, '효과적', '미흡', '추가 관찰'].includes(review.overall_judgment)) fail()
  const decisions = { '효과적': 'effective', '미흡': 'insufficient', '추가 관찰': 'observe' }
  const pending = list(value.pending_actions)
  const status = [text(value.status_label), value.capa_running ? '평가 작성 중' : '', !value.actions_done ? `미완료 조치: ${pending.join(', ') || '등록된 조치 없음'}` : ''].filter(Boolean).join(' / ')
  return { summary: review.evidence_summary ?? '기록 없음', opinion: review.review_opinion ?? '', decision: decisions[review.overall_judgment] ?? null,
    status: review.approved_at ? 'completed' : 'draft', statusLabel: status, processing: false, generating: false, error: '', reason: CAPA_QUERY_REASON }
}
export function readCapaAction(value, actionId) {
  if (value?.action_id !== requireCapaAction(actionId)) fail()
  return { ...value, action_desc: text(value.action_desc), eval_batches: list(value.eval_batches).map(readBatch), execution_evidence: list(value.execution_evidence).map(text) }
}
export function readCapaActions(value, incidentId) {
  if (value?.incident_id !== requireCapaIncident(incidentId)) fail()
  text(value.capa_no)
  const items = list(value.items).map(item => readCapaAction(item, item.action_id))
  if (!Number.isInteger(value.done_count) || value.done_count < 0 || value.done_count > value.total || value.total !== items.length || new Set(items.map(item => item.action_id)).size !== items.length) fail()
  return { ...value, items }
}
export function matchCapaActions(result, actions) {
  if (result.incident_id !== actions.incident_id || result.capa_no !== actions.capa_no) fail()
  if (result.applied_actions.some(action => !actions.items.some(item => item.action_id === action.action_id && item.cause_label === action.cause_label))) fail()
  return actions
}
