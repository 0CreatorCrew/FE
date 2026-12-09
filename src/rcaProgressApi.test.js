import { afterEach, expect, it, vi } from 'vitest'
import { streamRcaProgress } from './rcaProgressApi'
import { observeAuthentication } from './http'
import { RCA_PROGRESS_IDLE_MS } from './rcaProgressContract'

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules(); vi.useRealTimers(); observeAuthentication(null) })
function response(text, cancel = vi.fn()) {
  const bytes = new TextEncoder().encode(text)
  return new Response(new ReadableStream({ start(controller) {
    for (let i = 0; i < bytes.length; i += 5) controller.enqueue(bytes.slice(i, i + 5))
    controller.close()
  }, cancel }), { headers: { 'Content-Type': 'text/event-stream; charset=utf-8' } })
}
it('실제 GET 경로·쿠키·Accept를 사용하고 heartbeat·retry를 무시하며 분할 UTF-8을 읽는다', async () => {
  const receive = vi.fn(), fetch = vi.fn().mockResolvedValue(response('retry: 3000\n\n: ping\n\ndata: {"type":"progress","content":{"text":"진행"}}\r\n\r\ndata: [DONE]\n\n'))
  vi.stubGlobal('fetch', fetch)
  await streamRcaProgress(1, receive)
  expect(fetch).toHaveBeenCalledWith('/api/v1/rca/1/events', expect.objectContaining({ method: 'GET', credentials: 'include', body: undefined, headers: expect.objectContaining({ Accept: 'text/event-stream' }) }))
  expect(receive.mock.calls).toEqual([[{ type: 'progress', content: { text: '진행' } }]])
})
it.each([401, 403, 404, 503])('HTTP %s를 파싱 성공·완료로 바꾸지 않는다', async status => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: '서버 응답' }), { status })))
  const receive = vi.fn()
  await expect(streamRcaProgress(1, receive)).rejects.toMatchObject({ status })
  expect(receive).not.toHaveBeenCalled()
})
it('HTTP 401은 기존 인증 만료 관찰자에 해당 인증 세대를 전달한다', async () => {
  const expired = vi.fn(); observeAuthentication({ version: () => 7, expired })
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"detail":"만료"}', { status: 401 })))
  await expect(streamRcaProgress(1, vi.fn())).rejects.toMatchObject({ status: 401 })
  expect(expired).toHaveBeenCalledWith(7)
})
it.each([['application/json', 200], ['text/event-stream', 202]])('HTTP·Content-Type 계약이 다르면 거부한다 (%s, %s)', async (type, status) => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status, headers: { 'Content-Type': type } })))
  await expect(streamRcaProgress(1, vi.fn())).rejects.toMatchObject({ protocol: true })
})
it('terminal 수락 시 reader를 닫고 뒤의 이벤트를 소비하지 않는다', async () => {
  const cancel = vi.fn(), receive = vi.fn(() => false)
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response('data: {"type":"progress","content":{"run":{"status":"done"}}}\n\ndata: {"type":"progress"}\n\n', cancel)))
  await streamRcaProgress(1, receive)
  expect(receive).toHaveBeenCalledTimes(1); expect(cancel).toHaveBeenCalled()
})
it('유휴 연결은 45초 뒤 닫고 통신 오류로 분리한다', async () => {
  vi.useFakeTimers()
  const cancel = vi.fn()
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(new ReadableStream({ cancel }), { headers: { 'Content-Type': 'text/event-stream' } })))
  const read = streamRcaProgress(1, vi.fn()), check = expect(read).rejects.toMatchObject({ status: 0, message: 'RCA 진행 연결이 제때 응답하지 않았습니다.' })
  await vi.advanceTimersByTimeAsync(RCA_PROGRESS_IDLE_MS)
  await check; expect(cancel).toHaveBeenCalled(); expect(vi.getTimerCount()).toBe(0)
})
it('구독 취소는 reader와 유휴 타이머를 정리한다', async () => {
  vi.useFakeTimers()
  const cancel = vi.fn(), controller = new AbortController()
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(new ReadableStream({ cancel }), { headers: { 'Content-Type': 'text/event-stream' } })))
  const read = streamRcaProgress(1, vi.fn(), { signal: controller.signal })
  const check = expect(read).rejects.toMatchObject({ name: 'AbortError' })
  await vi.advanceTimersByTimeAsync(1); controller.abort(); await check
  expect(cancel).toHaveBeenCalled(); expect(vi.getTimerCount()).toBe(0)
})
it('RCA 읽기 플래그가 없으면 events를 호출하지 않는다', async () => {
  vi.stubEnv('VITE_RCA_READ_API', '')
  const fetch = vi.fn(); vi.stubGlobal('fetch', fetch)
  const { api } = await import('./api')
  await expect(api.rcaEvents(1, vi.fn())).rejects.toThrow('준비되지')
  expect(fetch).not.toHaveBeenCalled()
})
it('잘못된 JSON은 진행 완료 이벤트로 바꾸지 않는다', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(response('data: {invalid}\n\ndata: [DONE]\n\n')))
  const receive = vi.fn()
  await streamRcaProgress(1, receive)
  expect(receive).toHaveBeenCalledWith({ type: 'error', content: '읽을 수 없는 응답' })
})
