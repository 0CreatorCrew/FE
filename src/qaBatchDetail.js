// 사건 없음은 조회 성공으로 확인한다. 수율과 사건 업무 단계는 별개다.
export function qaBatchDetailMode(recordState, request, lookup) {
  if (recordState) {
    if (recordState.error || recordState.data?.workflowError) return 'error'
    if (recordState.loading || recordState.current === false) return 'loading'
    if (!recordState.data) return 'missing'
    return recordState.data.incident === null ? 'plain' : 'incident'
  }
  if (lookup.loading) return 'loading'
  if (lookup.error) return 'error'
  if (!lookup.current) return 'loading'
  return !request && lookup.incident === null ? 'plain' : 'incident'
}
