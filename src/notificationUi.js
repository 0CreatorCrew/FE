import { watch } from 'vue'
import { api } from './api'
import { createNotificationCenter } from './notificationCenter'

export const serverNotifications = createNotificationCenter(api)

export function useNotificationSession(session, center, readyStatus) {
  const stop = watch(() => [session.user?.personId, session.status, session.pending, session.reloading], () => {
    const ready = session.status === readyStatus && !session.pending && !session.reloading
    center.setUser(ready ? session.user?.personId ?? null : null, session.version())
  }, { immediate: true, flush: 'sync' })
  return () => { stop(); center.dispose() }
}
