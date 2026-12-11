export const PROCESS_CAPA_FOCUS_EVENT = 'process-capa-focus'
export function processCapaFocus(state, user, selection, incidentId) {
  const focus = state?.processCapaFocus
  if (user?.role !== 'process' || !Number.isSafeInteger(user.personId) || user.personId <= 0 || focus?.personId !== user.personId || focus.role !== user.role ||
    !Number.isSafeInteger(focus.incidentId) || focus.incidentId <= 0 || !['capa', 'complete'].includes(focus.stage) ||
    focus.code !== selection?.code || focus.batch !== selection?.batch || (incidentId != null && focus.incidentId !== incidentId)) return null
  return focus
}
export function consumeProcessCapaFocus(history, user, selection, incidentId, element, stage = 'capa') {
  const focus = processCapaFocus(history.state, user, selection, incidentId)
  if (!focus || focus.stage !== stage || incidentId == null || !element?.isConnected) return false
  element.scrollIntoView({ behavior: 'smooth', block: 'start' }); element.focus({ preventScroll: true })
  const state = { ...history.state }; delete state.processCapaFocus
  history.replaceState(state, '')
  return true
}
// 같은 대시보드 주소로 들어온 알림도 새 업무 요청 없이 단계 초점만 전달한다.
export function repeatProcessCapaFocus(target, owner, history, surface) {
  if (!['/monitoring', '/monitoring/history'].includes(target?.path) || !processCapaFocus(target.state, owner, target.query)) return false
  history.replaceState({ ...history.state, ...target.state }, '')
  surface.dispatchEvent(new Event(PROCESS_CAPA_FOCUS_EVENT))
  return true
}
