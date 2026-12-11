import { computed, onBeforeUnmount, onMounted, watch } from 'vue'
import { api } from './api'
import { auth, AUTH_STATE } from './auth'
import { role, ROLE } from './role'
import { REAL_AUTH } from './authConfig'
import { reportListChanges } from './reportListChanges'
import { qaNotify } from './qaNotify'
import { serverNotifications } from './notificationUi'
import { createReportQueryRefresh } from './reportQueryRefresh'
import { capaListTarget } from './qaCapaList'
import { createQaCapaList } from './qaCapaListState'

const owner = () => role.value === ROLE.QUALITY && auth.status === AUTH_STATE.READY && !auth.pending && !auth.reloading && !auth.recoverable && (!REAL_AUTH || auth.user?.role === ROLE.QUALITY)
  ? JSON.stringify([auth.user?.personId, auth.version(), role.version]) : null
export const qaCapaList = createQaCapaList(async options => (await api.qaCapaList(options)).map(row => capaListTarget(row, auth.user)), owner)
export function useQaCapaList(route) {
  const identity = computed(owner)
  const updates = createReportQueryRefresh(() => qaCapaList.load(), () => identity.value ? { personId: identity.value } : null, () => null)
  const refresh = updates.refresh
  watch(identity, () => { updates.reset(); qaCapaList.reset(); void updates.load() }, { immediate: true, flush: 'sync' })
  watch(() => route.path, refresh)
  watch(() => reportListChanges.version.value, refresh)
  // 이미 수신하는 알림과 mock 업무 상태의 변경을 공유한다. 새 스트림/주기는 만들지 않는다.
  watch(() => [serverNotifications.items, qaNotify.items], refresh)
  onMounted(() => window.addEventListener('focus', refresh))
  onBeforeUnmount(() => { window.removeEventListener('focus', refresh); updates.dispose(); qaCapaList.reset() })
}
