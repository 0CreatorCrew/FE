// 취소를 무시하는 응답도 제품·기간·인증 세대가 달라지면 버린다.
export function createYieldRequest() {
  let version = 0,
    controller = null
  function cancel() {
    version++
    controller?.abort()
  }
  async function read(task, current = () => true) {
    cancel()
    const mine = version
    controller = new AbortController()
    const value = await task(controller.signal)
    if (mine !== version || !current()) throw new DOMException('조회 조건이 변경됐습니다', 'AbortError')
    return value
  }
  return { read, cancel }
}
