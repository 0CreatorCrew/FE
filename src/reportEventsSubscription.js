import { shallowRef } from 'vue'
import { ApiError } from './http'

const MIN_RETRY = 1000, MAX_RETRY = 30000, DEFAULT_RETRY = 3000
const keyOf = owner => owner ? JSON.stringify([owner.personId, owner.role, owner.version]) : null
export const reportEventsRetry = (value, failures = 0) => Math.min(MAX_RETRY, Math.max(MIN_RETRY, value) * 2 ** Math.min(failures, 5))
const retryable = error => error instanceof ApiError && (error.status === 0 || error.status === 408 || error.status === 429 || error.status >= 500)

export function createReportEventsSubscription(transport, identity, changed) {
  const error = shallowRef(null)
  let job = null, disposed = false
  const current = active => job === active && !active.controller.signal.aborted && active.owner === keyOf(identity())
  function pause() { const old = job; job = null; clearTimeout(old?.timer); old?.controller.abort(); error.value = null }
  function sync() {
    const owner = keyOf(identity())
    if (disposed || (owner && job?.owner === owner)) return
    pause()
    if (!owner) return
    job = { owner, controller: new AbortController(), timer: null, retry: DEFAULT_RETRY, failures: 0 }
    void connect(job)
  }
  async function connect(active) {
    if (!current(active)) return
    try {
      await transport.incidentEvents({
        onRetry: value => { if (current(active)) active.retry = reportEventsRetry(value) },
        onChange: () => {
          if (!current(active)) return
          active.failures = 0; error.value = null; changed()
        },
      }, { signal: active.controller.signal })
      if (current(active)) throw new ApiError(0, '보고서 목록 연결이 끊겨 다시 연결합니다', '')
    } catch (failure) {
      if (!current(active)) return
      error.value = failure
      if (retryable(failure)) active.timer = setTimeout(() => { active.timer = null; void connect(active) }, reportEventsRetry(active.retry, active.failures++))
    }
  }
  return { get error() { return error.value }, sync, dispose() { disposed = true; pause() } }
}
