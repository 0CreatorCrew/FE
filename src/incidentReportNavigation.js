import { REAL_INCIDENT_REPORT } from './incidentReportConfig'
import { requireIncidentId } from './incidentReportData'

export function incidentRouteIdentity(route, history = {}, personId) {
  const query = route.query ?? {}, reference = history.reportQueryTarget
  if (history.incidentReportOrigin?.personId != null && history.incidentReportOrigin.personId !== personId) throw new Error('현재 계정의 보고서 복귀 정보를 확인해 주세요')
  const identity = { incidentId: route.params.incidentId ?? query.incidentId, batch: route.params.batch ?? query.batch, code: query.code, docNo: query.docNo }
  if (reference && route.params.incidentId) {
    if (reference.personId !== personId || String(reference.incidentId) !== route.params.incidentId || reference.kind !== 'incident') throw new Error('현재 계정과 사건의 보고서 진입 정보를 확인해 주세요')
    for (const [expected, actual] of [[query.code, reference.productCode], [query.batch, reference.batchNo], [query.docNo, reference.documentNo ?? reference.incidentNo]]) {
      if (expected != null && String(expected) !== String(actual)) throw new Error('보고서 진입 경로의 제품·배치·문서가 일치하지 않습니다')
    }
    Object.assign(identity, { code: reference.productCode, batch: reference.batchNo, docNo: reference.documentNo ?? reference.incidentNo })
  }
  if (identity.incidentId != null) requireIncidentId(identity.incidentId)
  return identity
}
export function serverIncidentTarget(card, route, quality = false) {
  if (!REAL_INCIDENT_REPORT || !card?.real || card.incident?.incident_id == null) return null
  let id
  try { id = requireIncidentId(card.incident.incident_id) } catch { return null }
  const docNo = card.incident.incident_no ?? card.workflow?.documents?.find(item => item.kind === 'incident')?.document_no
  return { path: `${quality ? '/qa' : ''}/reports/incidents/${id}/incident`,
    query: { code: card.code, batch: card.no, ...(docNo ? { docNo } : {}) },
    state: { incidentReportOrigin: { path: route.path, query: { ...route.query }, incidentId: id, code: card.code, batch: card.no, docNo } } }
}
const origins = ['/reports', '/qa/reports', '/monitoring', '/monitoring/history', '/qa/monitoring', '/qa/monitoring/history']
const originQuery = query => Object.fromEntries(Object.entries(query ?? {})
  .filter(([, value]) => typeof value === 'string' || (Array.isArray(value) && value.every(item => typeof item === 'string')))
  .map(([key, value]) => [key, Array.isArray(value) ? [...value] : value]))
export function serverIncidentBack(report, route, history = {}, personId) {
  const quality = route.meta?.qa === true, list = quality ? '/qa/reports' : '/reports'
  const reference = history.reportQueryTarget
  if (report && reference && reference.personId === personId && reference.kind === 'incident' && String(reference.incidentId) === String(report.incidentId) && reference.returnTo?.path === list) {
    return { label: '보고서 관리', to: { path: list, query: originQuery(reference.returnTo.query), state: { reportQueryListFocus: { personId, incidentId: report.incidentId } } } }
  }
  const origin = history.incidentReportOrigin
  if (report && (origin?.personId == null || origin.personId === personId) && origins.includes(origin?.path) && origin.path.startsWith('/qa/') === quality && origin.incidentId === report.incidentId &&
      String(origin.code) === String(report.code) && String(origin.batch) === String(report.batch) && (origin.docNo == null || origin.docNo === report.docNo)) {
    return { label: origin.path.includes('monitoring') ? '수율 대시보드' : '보고서 관리', to: { path: origin.path,
      query: { ...originQuery(origin.query), code: String(report.code), batch: String(report.batch) },
      state: quality ? {} : { processIncidentFocus: { code: String(report.code), batch: String(report.batch), docNo: report.docNo } } } }
  }
  return { label: '보고서 관리', to: { path: list } }
}
export const serverIncidentDashboard = (report, quality) => ({ path: quality ? '/qa/monitoring' : '/monitoring', query: { code: String(report.code), batch: String(report.batch) } })
