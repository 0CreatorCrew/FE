import { watch } from 'vue'
import { REAL_AUTH } from './authConfig'
import { AUTH_STATE } from './auth'

const RETRY_MS = [3000, 6000, 12000, 24000, 30000]

// 정상 상태에서는 타이머가 없다. 일시적인 GET 실패가 남아 있을 때만 복구를 예약한다.
export function useAuthRecovery(session, { real = REAL_AUTH, target = globalThis.window, page = globalThis.document } = {}) {
  if (!real) return () => {}
  let timer = null, failures = 0, disposed = false
  const cancel = () => { clearTimeout(timer); timer = null }
  const check = () => {
    if (disposed || page?.hidden || session.pending || session.reloading) return
    if (session.recoverable || session.user?.personId != null) void session.ensure(true)
  }
  const stop = watch(() => [session.recoverable, session.status, session.pending, session.reloading], () => {
    cancel()
    if (!session.recoverable && session.status !== AUTH_STATE.CHECKING) failures = 0
    if (!session.recoverable || session.status !== AUTH_STATE.ERROR || session.pending || session.reloading || page?.hidden) return
    timer = setTimeout(check, RETRY_MS[Math.min(failures++, RETRY_MS.length - 1)])
  }, { immediate: true, flush: 'sync' })
  for (const event of ['online', 'focus']) target?.addEventListener(event, check)
  page?.addEventListener('visibilitychange', check)
  return () => {
    disposed = true
    cancel(); stop()
    for (const event of ['online', 'focus']) target?.removeEventListener(event, check)
    page?.removeEventListener('visibilitychange', check)
  }
}
