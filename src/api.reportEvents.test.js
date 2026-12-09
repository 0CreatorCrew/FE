import { afterEach, expect, it, vi } from 'vitest'

const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve() }
async function setup(auth = 'real', query = 'real') {
  vi.resetModules(); vi.stubEnv('VITE_AUTH_MODE', auth); vi.stubEnv('VITE_REPORT_QUERY_MODE', query)
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() })
  let feed
  const cancelled = vi.fn(), body = new ReadableStream({ start(controller) { feed = controller }, cancel: cancelled })
  const fetch = vi.fn(async () => new Response(body, { status: 200, headers: { 'Content-Type': 'text/event-stream; charset=utf-8' } }))
  vi.stubGlobal('fetch', fetch)
  const { api } = await import('./api')
  return { api, fetch, feed, cancelled, send: value => feed.enqueue(new TextEncoder().encode(value)) }
}
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.useRealTimers(); vi.resetModules() })
it('쿠키·요청 번호를 포함한 목록 GET만 열며 after_id·Last-Event-ID를 보내지 않는다', async () => {
  const { api, fetch, send, cancelled } = await setup(), controller = new AbortController(), onChange = vi.fn(), onOpen = vi.fn(), onRetry = vi.fn()
  const task = api.incidentEvents({ onChange, onOpen, onRetry }, { signal: controller.signal, afterId: 999 })
  await flush(); send('retry: 3000\n\nevent: incidents\ndata: {"type":"incidents","count":99}\n\n: ping\n\n')
  await flush()
  expect(onOpen).toHaveBeenCalledOnce(); expect(onRetry).toHaveBeenCalledWith(3000)
  expect(onChange).toHaveBeenCalledExactlyOnceWith()
  expect(fetch).toHaveBeenCalledExactlyOnceWith('/api/v1/incidents/events', expect.objectContaining({ method: 'GET', credentials: 'include', body: undefined }))
  const headers = fetch.mock.calls[0][1].headers
  expect(headers.Accept).toBe('text/event-stream'); expect(headers['X-Request-ID']).toBeTruthy()
  expect(headers['Last-Event-ID']).toBeUndefined()
  controller.abort(); await task; expect(cancelled).toHaveBeenCalled()
})
it.each([['mock', 'real'], ['real', 'mock']])('auth=%s query=%s에서 보호 목록 스트림을 열지 않는다', async (auth, query) => {
  const { api, fetch } = await setup(auth, query)
  await expect(api.incidentEvents({ onChange: vi.fn() })).rejects.toThrow('준비되지')
  expect(fetch).not.toHaveBeenCalled()
})
it.each([401, 403, 503])('목록 SSE HTTP %s를 GET 성공으로 바꾸지 않는다', async status => {
  const { api, fetch } = await setup()
  fetch.mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'failure' }), { status }))
  await expect(api.incidentEvents({ onChange: vi.fn() })).rejects.toMatchObject({ status })
})
it.each(['application/json', 'text/html'])('Content-Type %s를 프로토콜 오류로 종료한다', async type => {
  const { api, fetch } = await setup(), cancel = vi.fn()
  fetch.mockResolvedValueOnce(new Response(new ReadableStream({ cancel }), { headers: { 'Content-Type': type } }))
  await expect(api.incidentEvents({ onChange: vi.fn() })).rejects.toMatchObject({ name: 'ReportStreamError' })
  expect(cancel).toHaveBeenCalledOnce()
})
it('잘못된 프레임은 콜백 없이 스트림을 정리하며 새 API 요청을 만들지 않는다', async () => {
  const { api, fetch, send, cancelled } = await setup(), onChange = vi.fn()
  const task = api.incidentEvents({ onChange }), check = expect(task).rejects.toMatchObject({ name: 'ReportStreamError' })
  await flush(); send('event: notification\ndata: {"type":"incidents"}\n\n'); await check
  expect(onChange).not.toHaveBeenCalled(); expect(fetch).toHaveBeenCalledOnce(); expect(cancelled).toHaveBeenCalled()
})
it('정상 EOF도 재연결 가능한 통신 오류로 구분한다', async () => {
  const { api, feed } = await setup()
  const task = api.incidentEvents({ onChange: vi.fn() }), check = expect(task).rejects.toMatchObject({ status: 0 })
  await flush(); feed.close(); await check
})
it('heartbeat는 idle을 연장하고 45초 무응답은 연결을 취소한다', async () => {
  vi.useFakeTimers()
  const { api, send, cancelled } = await setup()
  const task = api.incidentEvents({ onChange: vi.fn() }), check = expect(task).rejects.toMatchObject({ status: 0 })
  await flush(); await vi.advanceTimersByTimeAsync(30000); send(': ping\n\n'); await flush()
  await vi.advanceTimersByTimeAsync(44999); expect(cancelled).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1); await check; expect(cancelled).toHaveBeenCalled()
})
