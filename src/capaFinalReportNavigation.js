import { requireCapaIncident } from './capaQueryData'

export function capaIncidentTarget(id, kind = 'report', query = {}, state = {}) {
  if (!['report', 'completion', 'evaluation'].includes(kind)) throw new Error('보고서 경로를 확인해 주세요')
  const context = Object.fromEntries(['qaIncidentOrigin', 'qaReportOrigin', 'qaCapaReturn', 'notificationDocumentOrigin'].filter(key => state[key]).map(key => [key, state[key]]))
  return { path: `/qa/capa/incidents/${requireCapaIncident(id)}/${kind}`, query: { ...query }, state: context }
}
export function capaIncidentBack(data, query = {}, state = {}) {
  const origin = state.qaIncidentOrigin ?? state.qaReportOrigin
  const same = !!data && !!origin && (origin.incidentId === data.incident_id || origin.identity &&
    String(origin.identity.code) === data.report.code && String(origin.identity.batch) === data.report.batch)
  return same && ['/qa/reports', '/qa/monitoring', '/qa/monitoring/history'].includes(origin.path)
    ? { label: origin.path === '/qa/reports' ? '보고서 관리' : '수율 대시보드', to: { path: origin.path, query: { ...origin.query } } }
    : { label: '보고서 관리', to: { path: '/qa/reports', query: { ...query, ...(data ? { code: data.report.code, batch: data.report.batch } : {}) } } }
}
