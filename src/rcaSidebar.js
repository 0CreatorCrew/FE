import { inject, onScopeDispose, watch } from 'vue'
import { auth, AUTH_STATE } from './auth'
import { rcaResultPath } from './rcaReadContract'

export const RCA_SIDEBAR = Symbol('current RCA incident')
export function rcaSidebarOwner(session) {
  return session.status === AUTH_STATE.READY && session.user && !session.pending && !session.reloading && !session.recoverable
    ? JSON.stringify([session.user.personId, session.user.role, session.version()]) : null
}
export function rcaSidebarItem(incidentId, context, owner) {
  const id = String(incidentId)
  const current = owner && context?.owner === owner && context.incidentId === id
  return { incidentId: id, batch: current ? context.batch : null, to: rcaResultPath(id) }
}
// 현재 화면의 기존 응답만 공유한다. 이력 API나 추가 조회는 만들지 않는다.
export function useRcaSidebar(incidentId, result) {
  const context = inject(RCA_SIDEBAR, null), token = Symbol()
  if (!context) return
  const clear = () => { if (context.value?.token === token) context.value = null }
  watch([incidentId, result, () => rcaSidebarOwner(auth)], ([id, value, owner]) => {
    if (!id || !owner) { clear(); return }
    if (String(value?.incident_id) !== String(id) || !value?.batch) return
    context.value = { token, owner, incidentId: String(id), batch: value.batch }
  }, { immediate: true, flush: 'sync' })
  onScopeDispose(clear)
}
