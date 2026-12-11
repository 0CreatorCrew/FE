// 사건 없음은 조회 성공으로 확인한다. 수율과 사건 업무 단계는 별개다.
export function qaBatchDetailMode(recordState, request, lookup) {
  if (recordState) {
    if (recordState.error || recordState.data?.workflowError) return 'error'
    // current는 업무 권한의 최신 여부다. 같은 배치의 재조회는 기존 상세를 유지한다.
    if (recordState.loading || recordState.current === false && !recordState.data) return 'loading'
    if (!recordState.data) return 'missing'
    return recordState.data.incident === null ? 'plain' : 'incident'
  }
  if (lookup.loading) return 'loading'
  if (lookup.error) return 'error'
  if (!lookup.current) return 'loading'
  return !request && lookup.incident === null ? 'plain' : 'incident'
}
