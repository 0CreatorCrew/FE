import { YIELD_STATE } from './yieldDashboardApi'
import { yieldProcessSteps } from './yieldBatchCard'

export const isCurrentBatch = batch => !!batch && ((batch.displayState ?? batch.serverState) != null
  ? (batch.displayState ?? batch.serverState) === YIELD_STATE.CURRENT
  : batch.state === 'running')

// 현재 공정의 결과는 아직 확정되지 않았다. 원본 수율과 상태는 변경하지 않는다.
export function currentBatchSteps(card, batch) {
  const steps = card ? yieldProcessSteps(card) : []
  // 기존 시연·mock의 현재 공정은 타정 전 단계까지 완료한 표시 시나리오다.
  // 실제 배치에서는 카드에 없는 공정 상태를 추정하지 않는다.
  const demo = batch && (batch.filler || batch.demoCurrent || !batch.real)
  const names = ['칭량', '혼합', '타정', '코팅', '포장']
  const pending = yieldProcessSteps({ steps: names.map(name => ({ name, state: '수행 전', yield: null })) })
  return names.map((name, index) => index < 2
    ? steps.find(step => step.name === name) ?? (demo ? { name, tone: 'done', note: '완료' } : { name, tone: 'wait' })
    : pending[index])
}
