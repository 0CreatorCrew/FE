import { rcaDashboardIdentity, rcaDashboardResult } from './rcaDashboard'
import { RCA_CONNECTION } from './rcaProgressContract'

// A가 소유한 단일 구독의 실제 자료를 C 표현 컴포넌트에 전달한다. 새 구독은 만들지 않는다.
export function qaTimelineRca(recordState, query) {
  const identity = rcaDashboardIdentity(recordState, query), card = recordState?.data
  if (!identity || !card.rca) return null
  const source = card.rca, snapshot = source.snapshot
  const matched = !snapshot || snapshot.incident_id === identity.incidentId
  const result = rcaDashboardResult(card.result, identity)
  const sameRun = !snapshot || result?.run?.run_id === snapshot.run.run_id && result.run.run_no === snapshot.run.run_no && result.run.status === snapshot.run.status
  const error = !matched || card.result && (!result || !sameRun) ? new Error('선택한 사건과 RCA 실행 결과가 일치하지 않습니다.') : source.error
  return { identity, result: error ? null : result,
    remote: { awaitingRun: card.incident.status === 'RCA 진행 중' && !snapshot, data: !error && result && sameRun ? { result } : null, loading: !!source.loading, error,
      reload: () => recordState.reload?.(), progress: { snapshot: matched ? snapshot : null,
        connection: source.connection ?? RCA_CONNECTION.IDLE, error, reconnects: source.reconnects ?? 0,
        reconnect: () => recordState.reload?.() } } }
}
