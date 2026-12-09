import { ApiError, open } from './http'
import { parseEvents } from './sse'
import { rcaIncidentId } from './rcaReadContract'
import { RCA_PROGRESS_IDLE_MS, rcaProgressInvalid } from './rcaProgressContract'

// 인증 쿠키·HTTP 오류 처리는 기존 HTTP 계층을 사용한다. POST 스트림 도우미는 변경하지 않는다.
export async function streamRcaProgress(id, onEvent, { signal } = {}) {
  const idle = new AbortController(), combined = signal ? AbortSignal.any([signal, idle.signal]) : idle.signal
  const res = await open(`/rca/${rcaIncidentId(id)}/events`, { method: 'GET', signal: combined, accept: 'text/event-stream' })
  if (res.status !== 200 || !res.headers.get('Content-Type')?.toLowerCase().startsWith('text/event-stream') || !res.body) {
    await res.body?.cancel()
    throw rcaProgressInvalid()
  }
  const reader = res.body.getReader(), decoder = new TextDecoder()
  const stop = () => { void reader.cancel().catch(() => {}) }
  combined.addEventListener('abort', stop, { once: true })
  let timer, buffer = ''
  try {
    for (;;) {
      combined.throwIfAborted()
      timer = setTimeout(() => idle.abort(), RCA_PROGRESS_IDLE_MS)
      const { value, done } = await reader.read()
      clearTimeout(timer)
      combined.throwIfAborted()
      if (done) return
      const parsed = parseEvents(buffer + decoder.decode(value, { stream: true }))
      buffer = parsed.rest
      for (const event of parsed.events) {
        combined.throwIfAborted()
        if (event.done || onEvent(event.value) === false) return
      }
    }
  } catch (error) {
    if (signal?.aborted) throw signal.reason
    if (idle.signal.aborted) throw new ApiError(0, 'RCA 진행 연결이 제때 응답하지 않았습니다.')
    if (error.protocol || error instanceof ApiError) throw error
    throw new ApiError(0, 'RCA 진행 연결이 끊겼습니다.')
  } finally {
    clearTimeout(timer)
    combined.removeEventListener('abort', stop)
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}
