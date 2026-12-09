// Agent의 진행을 한 줄씩 받는다. 백엔드는 POST로 열고 `data: {...}` 줄을 흘리다 `data: [DONE]`으로 끝낸다.
// EventSource는 GET만 되므로 fetch로 스트림을 읽는다.
import { ApiError, open } from './http'
import { createNotificationFrames, NotificationStreamError } from './notificationFrames'
import { createSseFrames } from './sseFrames'
import { ReportStreamError } from './reportEvents'

const GET_STREAM_IDLE_MS = 45000

// POST 분석 스트림과 달리 알림은 event/id/retry를 보존하며 정상 종료도 재연결 대상이다.
export function notificationStream(path, onEvent, { signal, afterId, onOpen, onRetry } = {}) {
  return getEventStream(path, onEvent, { signal, query: { after_id: afterId }, onOpen, onRetry, label: '알림',
    frames: createNotificationFrames, invalid: () => new NotificationStreamError() })
}

export function reportEventsStream(path, onEvent, { signal, onOpen, onRetry } = {}) {
  return getEventStream(path, onEvent, { signal, onOpen, onRetry, label: '보고서 목록',
    frames: () => createSseFrames(() => new ReportStreamError()), invalid: () => new ReportStreamError() })
}

async function getEventStream(path, onEvent, { signal, query, onOpen, onRetry, frames, invalid, label }) {
  const idle = new AbortController(), combined = signal ? AbortSignal.any([signal, idle.signal]) : idle.signal
  let reader, timer
  const touch = () => { clearTimeout(timer); timer = setTimeout(() => idle.abort(), GET_STREAM_IDLE_MS) }
  const cancel = () => { void reader?.cancel().catch(() => {}) }
  try {
    reader = (await openEvents(path, combined, query, invalid)).body.getReader()
    combined.addEventListener('abort', cancel, { once: true })
    if (combined.aborted) return
    onOpen?.()
    touch()
    await readFrames(reader, combined, onEvent, onRetry, touch, frames)
    if (!signal?.aborted) throw new ApiError(0, `${label} 연결이 끊겨 다시 연결합니다`, '')
  } catch (error) {
    if (signal?.aborted) return
    if (error instanceof TypeError || idle.signal.aborted) throw new ApiError(0, `${label} 연결에 응답이 없습니다`, '')
    throw error
  } finally {
    clearTimeout(timer)
    combined.removeEventListener('abort', cancel)
    if (reader) { await reader.cancel().catch(() => {}); reader.releaseLock() }
  }
}

async function openEvents(path, signal, query, invalid) {
  const res = await open(path, { signal, query, accept: 'text/event-stream' })
  if (res.status !== 200 || res.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'text/event-stream' || !res.body) {
    await res.body?.cancel()
    throw invalid()
  }
  return res
}

async function readFrames(reader, signal, onEvent, onRetry, touch, createFrames) {
  const decode = new TextDecoder(), frames = createFrames()
  for (;;) {
    const { value, done } = await reader.read()
    if (signal.aborted || done) return
    touch()
    const result = frames(decode.decode(value, { stream: true }))
    if (result.retry !== null) onRetry?.(result.retry)
    for (const event of result.events) { if (!signal.aborted) onEvent(event) }
  }
}

// 받은 글 조각에서 끝난 이벤트만 꺼낸다. 남은 반 토막은 rest로 돌려 다음 조각 앞에 붙인다.
// `:`로 시작하는 줄은 연결을 살려 두려는 빈 신호라 버린다.
export function parseEvents(buffer) {
  const blocks = buffer.split(/\r?\n\r?\n/)
  const rest = blocks.pop() ?? ''
  const events = []
  for (const block of blocks) {
    const data = block
      .split(/\r?\n/)
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trimStart())
      .join('\n')
    if (!data) continue
    if (data === '[DONE]') {
      events.push({ done: true })
      continue
    }
    try {
      events.push({ value: JSON.parse(data) })
    } catch {
      events.push({ value: { type: 'error', content: '읽을 수 없는 응답' } })
    }
  }
  return { events, rest }
}

// onEvent는 { type: 'message' | 'token' | 'error', content } 를 받는다. 끝까지 받으면 true.
// [DONE] 없이 끊기면 ApiError(0)을 던진다. 분석이 끝난 것인지 끊긴 것인지를 화면이 헷갈리지 않게 하려는 것이다.
export async function stream(path, body, onEvent, { signal } = {}) {
  const res = await open(path, { method: 'POST', body, signal, timeout: 0, accept: 'text/event-stream' })
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    const parsed = parseEvents(buffer + decoder.decode(value, { stream: true }))
    buffer = parsed.rest
    for (const event of parsed.events) {
      if (event.done) return true
      onEvent(event.value)
    }
  }
  throw new ApiError(0, '응답이 중간에 끊겼습니다', res.headers.get('X-Request-ID'))
}
