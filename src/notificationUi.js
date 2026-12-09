import { watch } from 'vue'
import { api } from './api'
import { createNotificationCenter } from './notificationCenter'
import { REAL_NOTIFICATIONS } from './notificationConfig'

export const serverNotifications = createNotificationCenter(api, { live: REAL_NOTIFICATIONS })

export function useNotificationSession(session, center, readyStatus) {
  const stop = watch(() => [session.user?.personId, session.user?.role, session.status, session.pending, session.reloading, session.recoverable], () => {
    const ready = session.status === readyStatus && !session.pending && !session.reloading && !session.recoverable
    const recovery = session.recoveryIdentity
    if (!ready && recovery && !session.pending && !session.reloading) { center.suspend(recovery.personId, recovery.version, recovery.role ?? null); return }
    center.setUser(ready ? session.user?.personId ?? null : null, session.version(), ready ? session.user?.role ?? null : null)
  }, { immediate: true, flush: 'sync' })
  return () => { stop(); center.dispose() }
}
