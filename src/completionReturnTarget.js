import { qaServerWorkflowTarget } from './qaServerWorkflowNavigation'

// 목록 출발은 그대로 복귀한다. 검증된 대시보드 출발에만 완료 영역 초점을 붙인다.
export function completionReturnTarget(back, completion, user) {
  if (!['/qa/monitoring', '/qa/monitoring/history'].includes(back?.to?.path)) return back?.to
  return qaServerWorkflowTarget({ incidentId: completion?.incident_id, code: completion?.report?.code,
    batch: completion?.report?.batch }, user, back.to, 'complete') ?? back.to
}
