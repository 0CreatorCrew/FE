import { ROLE } from './role'

const positive = value => Number.isSafeInteger(value) && value > 0
const queryCopy = query => Object.fromEntries(Object.entries(query ?? {}).filter(([, value]) => typeof value === 'string' || Array.isArray(value) && value.every(item => typeof item === 'string')).map(([key, value]) => [key, Array.isArray(value) ? [...value] : value]))
const fail = () => { throw new Error('알림의 실제 RCA 보고서·제품·배치·사건 식별자를 확인하지 못했습니다') }
export const notificationRcaEnabled = api => import.meta.env.VITE_RCA_REPORT_API === 'real' && typeof api.serverRcaReport === 'function'
function supportedRoute(router, destination, quality, id) {
  const resolved = router.resolve(destination), prefix = quality ? '/qa' : ''
  // C의 generic report route·전용 API·real 모드를 함께 확인한다. resolve 성공만으로 활성화하지 않는다.
  return resolved?.path === destination.path && resolved.params?.kind === 'rca' && String(resolved.params.incidentId) === String(id) &&
    resolved.matched?.some(record => record.meta?.serverReport === true && Boolean(record.meta.qa) === quality && !record.redirect &&
      record.path === `${prefix}/reports/incidents/:incidentId(\\d+)/:kind(rca|capa|completion)` && !!record.components?.default)
}
function documentAvailable(report, incident, batch) {
  const body = report?.serverRcaReport
  if (report?.realRcaReport !== true || report.incidentId !== incident.incidentId || report.incidentNo !== incident.incidentNo ||
      report.code !== batch.productCode || report.batch !== batch.batchNo || !positive(report.rcaId) || typeof report.docNo !== 'string' || !report.docNo ||
      body?.incident_id !== report.incidentId || body.incident_no !== report.incidentNo || body.rca_id !== report.rcaId || body.rca_no !== report.docNo ||
      body.product_code !== report.code || body.batch_no !== report.batch || ['can_edit', 'can_submit', 'can_approve'].some(key => typeof body[key] !== 'boolean')) fail()
  if (!Array.isArray(body.documents)) fail()
  const documents = body.documents.filter(item => item.kind === 'rca')
  if (!documents || documents.length !== 1) fail()
  if (documents[0].available !== true) return false
  if (documents[0].document_no !== report.docNo) fail()
  return true
}
function listOrigin(owner, origin, incident, report, quality) {
  const path = quality ? '/qa/reports' : '/reports'
  if (origin.path !== path) return {}
  // C가 소비하는 목록 state만 사용한다. 일반 알림 출발을 RCA 결과 출발로 꾸미지 않는다.
  return { reportQueryTarget: { personId: owner.personId, incidentId: incident.incidentId, kind: 'rca', incidentNo: incident.incidentNo,
    productCode: report.code, batchNo: report.batch, documentNo: report.docNo, returnTo: { path, query: queryCopy(origin.query) } } }
}
export async function notificationRcaTarget(api, router, target, owner, origin, incident, batch, options) {
  if (target.report !== 'rca' || !notificationRcaEnabled(api) || ![ROLE.PROCESS, ROLE.QUALITY].includes(owner.role)) return null
  const quality = owner.role === ROLE.QUALITY, id = incident.incidentId
  const destination = { path: `${quality ? '/qa' : ''}/reports/incidents/${id}/rca` }
  options.signal.throwIfAborted()
  if (!supportedRoute(router, destination, quality, id)) return null
  let report
  try { report = await api.serverRcaReport({ incidentId: id, incidentNo: incident.incidentNo, code: batch.productCode, batch: batch.batchNo }, options) }
  catch (error) { if ([403, 404].includes(error.status)) return null; throw error }
  options.signal.throwIfAborted()
  if (!documentAvailable(report, incident, batch)) return null
  destination.query = { code: report.code, batch: report.batch, docNo: report.docNo, rcaId: String(report.rcaId) }
  destination.state = listOrigin(owner, origin, incident, report, quality)
  return supportedRoute(router, destination, quality, id) ? destination : null
}
