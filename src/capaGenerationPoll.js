// CAPA 보고서 생성 중의 404만 대기로 본다. 화면 전체를 주기적으로 갱신하지 않는다.
export function createCapaGenerationPoll(read, { ready, failed, interval = 5000 }) {
  let timer, controller, disposed = false, running = false, complete = false
  const schedule = () => { if (!disposed && !complete) timer = setTimeout(check, interval) }
  async function check() {
    if (disposed || running || complete) return
    clearTimeout(timer)
    running = true
    controller = new AbortController()
    let pending = false
    try {
      const report = await read(controller.signal)
      if (!disposed) { complete = true; ready(report) }
    } catch (error) {
      if (!disposed && error.name !== 'AbortError') {
        if (error.status === 404) pending = true
        else failed(error)
      }
    } finally {
      running = false
      if (pending) schedule()
    }
  }
  schedule()
  return { check, dispose() { disposed = true; clearTimeout(timer); controller?.abort() } }
}
