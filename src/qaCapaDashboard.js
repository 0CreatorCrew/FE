import { INCIDENT_STATUS } from './incidentQuery'
import { ROLE } from './role'
import { capaIncidentTarget } from './capaFinalReportNavigation'

const capaStatuses = [INCIDENT_STATUS.CAPA_WRITING, INCIDENT_STATUS.CAPA_RUNNING, INCIDENT_STATUS.COMPLETION, INCIDENT_STATUS.CLOSED]
export function qaCapaDashboardIdentity(recordState, query, user) {
  const card = recordState?.data, incident = card?.incident
  if (!card?.real || recordState.loading || recordState.error || recordState.current === false || user?.role !== ROLE.QUALITY ||
    !Number.isSafeInteger(user.personId) || user.personId <= 0 || !Number.isSafeInteger(incident?.incident_id) || incident.incident_id <= 0 ||
    typeof card.code !== 'string' || !card.code || typeof card.no !== 'string' || !card.no ||
    query.code != null && query.code !== card.code || query.batch != null && query.batch !== card.no) return null
  if (card.workflow && (card.workflow.incident_id !== incident.incident_id || card.workflow.batch_no !== card.no)) return null
  return { incidentId: incident.incident_id, code: card.code, batch: card.no, status: card.workflow?.status ?? incident.status }
}
export function capaDashboardDocument(card, kind) {
  const docs = card?.workflow?.documents?.filter(doc => doc.kind === kind)
  return docs?.length === 1 && docs[0].available === true && typeof docs[0].document_no === 'string' && docs[0].document_no ? docs[0] : null
}
export function qaCapaDashboardPhase(card, report = null) {
  const status = card?.workflow?.status ?? card?.incident?.status
  if (!capaStatuses.includes(status)) return 'waiting'
  return report ? 'ready' : status === INCIDENT_STATUS.CAPA_WRITING && !capaDashboardDocument(card, 'capa') ? 'writing' : 'missing'
}
export function readQaCapaDashboard(report, identity) {
  const plan = report?.sections?.plan
  if (report?.real !== true || report.incident_id !== identity.incidentId || report.report?.code !== identity.code || report.report?.batch !== identity.batch ||
    identity.status != null && report.status !== identity.status || plan?.product_code !== identity.code || plan.batch_no !== identity.batch) throw new Error('선택한 사건·제품·배치와 CAPA 보고서가 일치하지 않습니다.')
  const causes = plan.root_causes.map(cause => ({ id: cause.label, title: cause.cause_desc,
    groups: [...new Set(plan.actions.filter(action => action.cause_label === cause.label).map(action => action.action_type))].map(type => ({ type,
      actions: plan.actions.filter(action => action.cause_label === cause.label && action.action_type === type).map(action => ({ id: action.action_id, content: action.action_desc })) })) }))
  return { report, causes }
}
export function qaCapaDashboardTargets(report, identity, user, route) {
  if (!report || !identity || !user || user.role !== ROLE.QUALITY || !['/qa/monitoring', '/qa/monitoring/history'].includes(route.path)) return {}
  const state = { qaReportOrigin: { personId: user.personId, role: user.role, incidentId: identity.incidentId, code: identity.code, batch: identity.batch, path: route.path, query: { ...route.query } } }
  const target = (kind, docNo) => capaIncidentTarget(identity.incidentId, kind, { code: identity.code, batch: identity.batch, docNo }, state)
  const completion = report.documents.find(doc => doc.kind === 'completion' && doc.available === true && doc.document_no)
  return { report: target('report', report.capa_no),
    evaluation: [INCIDENT_STATUS.CAPA_RUNNING, INCIDENT_STATUS.COMPLETION, INCIDENT_STATUS.CLOSED].includes(report.status) ? target('evaluation', report.capa_no) : null,
    completion: completion ? target('completion', completion.document_no) : null }
}

// 서버의 평가 승인과 최종 보고서 승인 기록을 구분한다. 화면 진입만으로 완료를 추정하지 않는다.
export function pendingCapaReportPrimary(report) {
  return !!report?.sections?.effectiveness?.approved_at && report.report_approved_at === null
}

export function pendingCapaEvaluationPrimary(report) {
  const actions = report?.sections?.tracking?.actions
  return !!actions?.length && actions.every(action => action.actual_done_date || action.status === '완료') &&
    !!report.sections.effectiveness?.overall_judgment && !report.sections.effectiveness.approved_at && !report.report_approved_at
}
