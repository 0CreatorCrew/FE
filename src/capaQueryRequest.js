// 실패도 세대 확인 후 전달해 이전 사건·계정의 오류가 새 화면에 남지 않게 한다.
export function createCapaQueryRequest() {
  let generation = 0, controller = null
  function cancel() { generation++; controller?.abort() }
  async function read(task, current = () => true) {
    cancel()
    const mine = generation
    controller = new AbortController()
    try {
      const value = await task(controller.signal)
      if (mine !== generation || !current()) throw new DOMException('조회 조건이 변경됐습니다', 'AbortError')
      return value
    } catch (error) {
      if (mine !== generation || !current()) throw new DOMException('조회 조건이 변경됐습니다', 'AbortError')
      throw error
    }
  }
  return { cancel, read }
}
