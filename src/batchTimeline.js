import { QA_STAGE } from './qaDashboard'
import { unknownQaStages } from './yieldBatchCard'

const statusLabels = { [QA_STAGE.CURRENT]: '진행 중', [QA_STAGE.DONE]: '완료', [QA_STAGE.WAIT]: '예정' }

// 업무 상태를 추론하지 않고 호출부가 확정한 표시 상태만 사용한다.
export function timelineStageView(stage) {
  const state = Object.hasOwn(statusLabels, stage.state) ? stage.state : null
  return { ...stage, state, status: statusLabels[state] ?? '기록 없음' }
}

// 현재 작업본이 이미 받은 사건 단계만 소비한다. 공정 mock에는 단계 계약이 없다.
export function processTimelineStages(batch, recordState, localRecord) {
  if (!batch) return []
  if (batch.real) {
    const card = recordState?.data
    if (card?.incident?.incident_id == null || String(card.no) !== String(batch.no)) return []
    return recordState.error || card.workflowError ? unknownQaStages() : card.workflow?.stages ?? unknownQaStages()
  }
  return batch.kind === 'active' && localRecord?.incidentIdentity ? unknownQaStages() : []
}
