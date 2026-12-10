import { INCIDENT_STATUS } from './incidentQuery'
export function processCapaDashboardTargets(report, documentTo, user, route) {
  if (!documentTo || user?.role !== 'process' || !Number.isSafeInteger(user.personId) || user.personId <= 0 ||
    !Number.isSafeInteger(report?.incident_id) || report.incident_id <= 0 || !['/monitoring', '/monitoring/history'].includes(route.path)) return {}
  const origin = documentTo.state?.processCapaOrigin
  if (!origin || origin.personId !== user.personId || origin.incidentId !== report.incident_id || origin.code !== report.report?.code || origin.batch !== report.report?.batch) return {}
  const target = (kind, docNo) => ({ path: `/reports/incidents/${report.incident_id}/${kind}`, query: { code: origin.code, batch: origin.batch, docNo },
    state: { processCapaOrigin: { ...origin, kind: kind === 'evaluation' ? 'effectiveness' : kind, docNo } } })
  const completion = report.documents?.find(doc => doc.kind === 'completion' && doc.available === true && doc.document_no)
  return { report: documentTo,
    evaluation: [INCIDENT_STATUS.CAPA_RUNNING, INCIDENT_STATUS.COMPLETION, INCIDENT_STATUS.CLOSED].includes(report.status) ? target('evaluation', report.capa_no) : null,
    completion: completion ? target('completion', completion.document_no) : null }
}
