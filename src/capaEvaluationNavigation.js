import { ROLE } from './role'
import { qaServerWorkflowTarget } from './qaServerWorkflowNavigation'
import { capaIncidentBack, capaIncidentTarget } from './capaFinalReportNavigation'
import { notificationCapaBack } from './notificationCapaNavigation'

// 평가 DTO는 제품·배치를 최상위에 둔다. 식별자와 복귀 검증은 공통 helper에 맡긴다.
export function capaEvaluationBack(evaluation, query = {}, state = {}, user) {
  const notification = notificationCapaBack(evaluation, state, user)
  if (notification && notification.label !== '수율 대시보드') return notification
  const data = { incident_id: evaluation?.incident_id,
    report: { code: evaluation?.product_code, batch: evaluation?.batch_no } }
  const back = notification ?? capaIncidentBack(data, query, state, user)
  if (back.label === '수율 대시보드') {
    const target = qaServerWorkflowTarget({ incidentId: evaluation?.incident_id, code: evaluation?.product_code, batch: evaluation?.batch_no }, user, back.to, 'capa')
    if (target) return { ...back, to: target }
  }
  return back.to.query !== undefined ? back : { label: 'CAPA', to: '/qa/capa' }
}

// 조회 대상은 실제 CAPA 응답에서만 얻고, 출발 문맥은 공통 검증에 통과한 것만 전달한다.
export function capaEvaluationTarget(capa, query = {}, state = {}, user) {
  if (capa?.real !== true || user?.role !== ROLE.QUALITY || !Number.isSafeInteger(user.personId) || user.personId <= 0) return null
  if (!Number.isSafeInteger(capa.incident_id) || capa.incident_id <= 0 ||
    [capa.report?.code, capa.report?.batch, capa.capa_no].some(value => typeof value !== 'string' || !value.length)) return null
  const notification = notificationCapaBack(capa, state, user)
  const back = notification ?? capaIncidentBack(capa, query, state, user)
  let context = {}
  if (back.to.query !== undefined) {
    const key = notification ? 'notificationDocumentOrigin' : state?.qaIncidentOrigin ? 'qaIncidentOrigin' : 'qaReportOrigin'
    context = { [key]: state[key] }
  }
  return capaIncidentTarget(capa.incident_id, 'evaluation', {
    code: capa.report.code, batch: capa.report.batch, docNo: capa.capa_no,
  }, context)
}
