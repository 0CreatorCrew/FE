import { afterEach, expect, it, vi } from 'vitest'
import { notificationStream, reportEventsStream, stream } from './sse'
import { observeAuthentication } from './http'
import { streamRcaProgress } from './rcaProgressApi'
import { readReportSignal } from './reportEvents'

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); observeAuthentication(null) })
const encode = text => new TextEncoder().encode(text)

it('알림·목록·RCA·Agent 청크와 취소를 격리하고 알림 cursor를 다른 스트림에 보내지 않는다', async () => {
  const feeds = new Map(), cancelled = new Map()
  const fetch = vi.fn(async url => {
    const cancel = vi.fn(); cancelled.set(url, cancel)
    return new Response(new ReadableStream({ start(controller) { feeds.set(url, controller) }, cancel }), { headers: { 'Content-Type': 'text/event-stream' } })
  })
  vi.stubGlobal('fetch', fetch)
  const notices = new AbortController(), reports = new AbortController(), progress = new AbortController()
  const notice = vi.fn(), change = vi.fn(), event = vi.fn(), token = vi.fn()
  const noticeTask = notificationStream('/notifications/events', notice, { signal: notices.signal, afterId: 99 })
  const reportTask = reportEventsStream('/incidents/events', frame => { readReportSignal(frame); change() }, { signal: reports.signal, afterId: 99 })
  const progressTask = streamRcaProgress(1, event, { signal: progress.signal })
  const agentTask = stream('/agents/fixture', { question: 'fixture' }, token)
  const send = (url, text) => feeds.get('/api/v1' + url).enqueue(encode(text))
  try {
    await vi.waitFor(() => expect(feeds.size).toBe(4))
    send('/notifications/events?after_id=99', 'id: 100\nevent: noti')
    send('/incidents/events', 'event: incidents\ndata: {"type":"incidents","rows":["ignored"]}\n\n')
    send('/rca/1/events', 'data: {"type":"progress","content":')
    send('/agents/fixture', 'data: {"type":"token","content":"POST"}\n\n')
    send('/notifications/events?after_id=99', 'fication\ndata: notice\n\n')
    send('/rca/1/events', '{"run":{"status":"running"}}}\n\n')
    await vi.waitFor(() => expect(event).toHaveBeenCalledOnce())
    expect(notice).toHaveBeenCalledExactlyOnceWith({ id: '100', event: 'notification', data: 'notice' })
    expect(change).toHaveBeenCalledExactlyOnceWith()
    expect(event).toHaveBeenCalledExactlyOnceWith({ type: 'progress', content: { run: { status: 'running' } } })
    expect(token).toHaveBeenCalledExactlyOnceWith({ type: 'token', content: 'POST' })
    notices.abort(); await noticeTask
    expect(cancelled.get('/api/v1/notifications/events?after_id=99')).toHaveBeenCalledOnce()
    expect(cancelled.get('/api/v1/incidents/events')).not.toHaveBeenCalled()
    expect(cancelled.get('/api/v1/rca/1/events')).not.toHaveBeenCalled()
    send('/incidents/events', 'event: incidents\ndata: {"type":"incidents"}\n\n')
    await vi.waitFor(() => expect(change).toHaveBeenCalledTimes(2))
    reports.abort(); await reportTask
    expect(cancelled.get('/api/v1/rca/1/events')).not.toHaveBeenCalled()
    send('/rca/1/events', 'data: [DONE]\n\n'); await progressTask
    send('/agents/fixture', 'data: [DONE]\n\n'); feeds.get('/api/v1/agents/fixture').close()
    expect(await agentTask).toBe(true)
    expect(fetch.mock.calls.map(([url, init]) => [init.method, url])).toEqual([
      ['GET', '/api/v1/notifications/events?after_id=99'], ['GET', '/api/v1/incidents/events'],
      ['GET', '/api/v1/rca/1/events'], ['POST', '/api/v1/agents/fixture'],
    ])
    for (const [, init] of fetch.mock.calls) expect(init.headers['Last-Event-ID']).toBeUndefined()
  } finally { notices.abort(); reports.abort(); progress.abort() }
})

it('쿠키 GET·after_id·retry·UTF8 청크를 보존하고 연결 종료를 재연결 대상으로 알린다', async () => {
  const text = 'retry: 2000\n\n: ping\n\nid: 31\nevent: notification\ndata: 한글\n\n'
  const bytes = encode(text), onEvent = vi.fn(), onOpen = vi.fn(), onRetry = vi.fn()
  const body = new ReadableStream({ start(controller) { for (const byte of bytes) controller.enqueue(new Uint8Array([byte])); controller.close() } })
  const fetch = vi.fn(async () => new Response(body, { headers: { 'Content-Type': 'text/event-stream; charset=utf-8' } }))
  vi.stubGlobal('fetch', fetch)
  await expect(notificationStream('/notifications/events', onEvent, { afterId: 0, onOpen, onRetry })).rejects.toMatchObject({ status: 0 })
  expect(fetch.mock.calls[0][0]).toBe('/api/v1/notifications/events?after_id=0')
  expect(fetch.mock.calls[0][1]).toMatchObject({ method: 'GET', credentials: 'include', headers: { Accept: 'text/event-stream' } })
  expect(onOpen).toHaveBeenCalledTimes(1)
  expect(onRetry).toHaveBeenCalledWith(2000)
  expect(onEvent).toHaveBeenCalledExactlyOnceWith({ id: '31', event: 'notification', data: '한글' })
  expect(body.locked).toBe(false)
})

it('알림 401은 요청 당시 인증 세대의 만료를 알린다', async () => {
  const expired = vi.fn()
  observeAuthentication({ version: () => 8, expired })
  vi.stubGlobal('fetch', async () => new Response('{"detail":"로그인 필요"}', { status: 401 }))
  await expect(notificationStream('/notifications/events', vi.fn())).rejects.toMatchObject({ status: 401 })
  expect(expired).toHaveBeenCalledExactlyOnceWith(8)
})

it('HTML을 SSE 성공으로 취급하지 않는다', async () => {
  vi.stubGlobal('fetch', async () => new Response('<html>', { headers: { 'Content-Type': 'text/html' } }))
  await expect(notificationStream('/notifications/events', vi.fn())).rejects.toMatchObject({ name: 'NotificationStreamError' })
})

it('외부 취소는 오류·추가 이벤트를 만들지 않고 reader를 정리한다', async () => {
  const control = new AbortController(), cancel = vi.fn(), onEvent = vi.fn()
  let source
  const body = new ReadableStream({ start(controller) { source = controller }, cancel })
  vi.stubGlobal('fetch', async () => new Response(body, { headers: { 'Content-Type': 'text/event-stream' } }))
  const pending = notificationStream('/notifications/events', onEvent, { signal: control.signal, onOpen: () => {
    source.enqueue(encode('id: 9\nevent: notification\ndata: late\n\n')); control.abort()
  } })
  await pending
  expect(onEvent).not.toHaveBeenCalled()
  expect(cancel).toHaveBeenCalledTimes(1)
  expect(body.locked).toBe(false)
})

it('기존 POST 분석 스트림과 [DONE] 계약은 그대로다', async () => {
  const fetch = vi.fn(async () => new Response('data: {"type":"token","content":"기존"}\n\ndata: [DONE]\n\n'))
  vi.stubGlobal('fetch', fetch)
  const onEvent = vi.fn()
  expect(await stream('/agents/ask', { question: '질문' }, onEvent)).toBe(true)
  expect(fetch.mock.calls[0][1].method).toBe('POST')
  expect(onEvent).toHaveBeenCalledExactlyOnceWith({ type: 'token', content: '기존' })
})

it('heartbeat가 끊긴 스트림은 제한 시간에 취소하고 일시 장애로 분류한다', async () => {
  vi.useFakeTimers()
  const cancel = vi.fn(), body = new ReadableStream({ cancel })
  vi.stubGlobal('fetch', async () => new Response(body, { headers: { 'Content-Type': 'text/event-stream' } }))
  const pending = notificationStream('/notifications/events', vi.fn()).catch(error => error)
  await vi.advanceTimersByTimeAsync(45000)
  expect(await pending).toMatchObject({ status: 0 })
  expect(cancel).toHaveBeenCalledTimes(1)
  expect(body.locked).toBe(false)
})
