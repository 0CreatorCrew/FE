import { capaIncidentBack } from './capaFinalReportNavigation'
import { notificationCapaBack } from './notificationCapaNavigation'

// 평가 DTO는 제품·배치를 최상위에 둔다. 식별자와 복귀 검증은 공통 helper에 맡긴다.
export function capaEvaluationBack(evaluation, query = {}, state = {}, user) {
  const notification = notificationCapaBack(evaluation, state, user)
  if (notification) return notification
  const data = { incident_id: evaluation?.incident_id,
    report: { code: evaluation?.product_code, batch: evaluation?.batch_no } }
  const back = capaIncidentBack(data, query, state, user)
  return back.to.query !== undefined ? back : { label: 'CAPA', to: '/qa/capa' }
}
