// 제품 변경·화면 이탈 뒤에는 앞 요청의 값과 실패를 모두 버린다.
export function createYieldActiveRequest() {
  let turn = 0, controller
  function cancel() { ++turn; controller?.abort() }
  async function read(load, current = () => true) {
    cancel()
    const mine = turn
    const pending = new AbortController()
    controller = pending
    try {
      const result = await load(pending.signal)
      return mine === turn && current() ? result : null
    } catch (error) {
      if (mine !== turn || pending.signal.aborted || !current()) return null
      throw error
    }
  }
  return { read, cancel }
}
