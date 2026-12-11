import { rcaReportIncidentId } from './rcaReportData'
import { reportQueryBack, reportQueryReference } from './reportQueryNavigation'
import { REAL_RCA_REPORT } from './rcaReportConfig'
import { capaIncidentTarget } from './capaFinalReportNavigation'
import { assertApprovalCapa } from './rcaReportApproval'
import { ROLE } from './role'

export function rcaReportRouteIdentity(route, history, personId) {
  const identity = { incidentId: rcaReportIncidentId(route.params.incidentId), code: route.query?.code, batch: route.query?.batch, docNo: route.query?.docNo, rcaId: route.query?.rcaId }
  const raw = history?.reportQueryTarget
  const reference = reportQueryReference(raw, personId, { ...route.params, kind: 'rca' })
  if (raw && !reference) throw new Error('현재 계정과 사건의 보고서 진입 정보를 확인해 주세요')
  if (reference) {
    const expected = { code: reference.productCode, batch: reference.batchNo, docNo: reference.documentNo, incidentNo: reference.incidentNo }
    for (const [key, value] of Object.entries(expected)) {
      if (identity[key] != null && value != null && String(identity[key]) !== String(value)) throw new Error('보고서 진입 경로의 식별자가 일치하지 않습니다')
      if (value != null) identity[key] = value
    }
  }
  const origin = history?.rcaReportOrigin
  if (origin) {
    const prefix = route.meta?.qa ? '/qa' : ''
    const allowed = [`${prefix}/rca/incidents/${identity.incidentId}`, `${prefix}/monitoring`, `${prefix}/monitoring/history`]
    if (origin.personId !== personId || origin.incidentId !== identity.incidentId || !allowed.includes(origin.path)) throw new Error('현재 계정과 사건의 RCA 복귀 정보를 확인해 주세요')
    for (const key of ['code', 'batch', 'docNo', 'rcaId']) if (origin[key] != null) {
      if (identity[key] != null && String(identity[key]) !== String(origin[key])) throw new Error('RCA 보고서 진입 식별자가 일치하지 않습니다')
      identity[key] = origin[key]
    }
  }
  return identity
}
export function serverRcaReportTarget(result, quality, personId, route, history = {}) {
  if (!REAL_RCA_REPORT || !result?.incident_id || !result.rca_id) return null
  const id = rcaReportIncidentId(result.incident_id)
  const analysisOrigin = history.rcaAnalysisOrigin, prefix = quality ? '/qa' : ''
  const dashboard = analysisOrigin?.incidentId === id && [prefix + '/monitoring', prefix + '/monitoring/history'].includes(analysisOrigin.path)
    && String(analysisOrigin.query?.batch) === String(result.batch)
  const originRoute = dashboard ? analysisOrigin : route
  return { path: `${quality ? '/qa' : ''}/reports/incidents/${id}/rca`,
    query: { ...(result.focus?.product_code != null ? { code: String(result.focus.product_code) } : {}), batch: String(result.batch), rcaId: String(result.rca_id), ...(result.rca_no ? { docNo: result.rca_no } : {}) },
    state: { rcaReportOrigin: { personId, incidentId: id, batch: result.batch, rcaId: result.rca_id, docNo: result.rca_no, path: originRoute.path, query: { ...originRoute.query } } } }
}
export function serverRcaReportBack(report, route, history, personId) {
  const quality = route.meta.qa === true, origin = history?.rcaReportOrigin
  const prefix = quality ? '/qa' : '', expected = [`${prefix}/rca/incidents/${report?.incidentId}`, `${prefix}/monitoring`, `${prefix}/monitoring/history`]
  const matches = report && ['batch', 'rcaId', 'docNo', 'code'].every(key => origin?.[key] == null || String(origin[key]) === String(report[key]))
  if (matches && origin?.personId === personId && origin.incidentId === report.incidentId && expected.includes(origin.path)) {
    const dashboard = origin.path.includes('/monitoring')
    return { label: dashboard ? '수율 대시보드' : 'RCA 분석', to: { path: origin.path, query: { ...origin.query },
      ...(dashboard && !quality ? { state: { processApprovalRcaFocus: { incidentId: report.incidentId, code: String(report.code), batch: String(report.batch) } } } : {}) } }
  }
  const reference = reportQueryReference(history?.reportQueryTarget, personId, { ...route.params, kind: 'rca' })
  return { label: '보고서 관리', to: reportQueryBack(reference, quality) }
}
export function approvedRcaCapaTarget(report, capa, session, back) {
  if (!session?.ready || session.actor !== ROLE.QUALITY || !Number.isSafeInteger(session.personId) || session.personId <= 0) return null
  assertApprovalCapa(report, capa)
  const origin = ['/qa/reports', '/qa/monitoring', '/qa/monitoring/history'].includes(back?.to?.path) ? back.to : { path: '/qa/reports', query: {} }
  return capaIncidentTarget(report.incidentId, 'report', { code: report.code, batch: report.batch }, {
    qaReportOrigin: { personId: session.personId, incidentId: report.incidentId, path: origin.path, query: { ...origin.query } },
  })
}
