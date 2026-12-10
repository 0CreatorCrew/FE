import { useNotificationReentry } from './notificationReentry'
import { onBeforeUnmount, reactive, watch } from 'vue'
import { auth, AUTH_STATE } from './auth'
import { api } from './api'
import { role } from './role'
import { createRcaReportState, emptyRcaReportState } from './rcaReportState'
import { rcaReportRouteIdentity } from './rcaReportNavigation'
import { createRcaReportWorkflow } from './rcaReportWorkflow'

export function useServerRcaReport(route, router) {
  const state = reactive(emptyRcaReportState())
  const session = () => ({ key: JSON.stringify([auth.user?.personId, auth.user?.role, auth.version(), auth.status, auth.pending, auth.reloading, auth.recoverable, role.value]),
    actor: role.value, personId: auth.user?.personId, recoveryPersonId: auth.recoveryIdentity?.personId,
    ready: !!auth.user?.personId && auth.user.role === role.value && auth.status === AUTH_STATE.READY && !auth.pending && !auth.reloading && !auth.recoverable })
  const actions = createRcaReportState(state, api, session)
  watch(() => [route.fullPath, session().key], () => {
    if (!session().ready) { void actions.open({ incidentId: route.params.incidentId }); return }
    let identity
    try { identity = rcaReportRouteIdentity(route, window.history.state, auth.user.personId) }
    catch (error) { actions.dispose(); state.loadError = error; return }
    void actions.open(identity)
  }, { immediate: true, flush: 'sync' })
  useNotificationReentry(() => session().ready && ({ personId: session().personId, role: session().actor, version: auth.version(),
    path: route.path, incidentId: state.report?.incidentId }), () => actions.reload())
  const refresh = () => { if (session().ready && globalThis.document?.visibilityState !== 'hidden') void actions.reload() }
  globalThis.window?.addEventListener?.('focus', refresh)
  globalThis.document?.addEventListener?.('visibilitychange', refresh)
  onBeforeUnmount(() => {
    globalThis.window?.removeEventListener?.('focus', refresh)
    globalThis.document?.removeEventListener?.('visibilitychange', refresh)
    actions.dispose()
  })
  const workflow = createRcaReportWorkflow({ state, actions, session, route, history: () => window.history.state,
    context: () => JSON.stringify([session().key, route.fullPath]), navigate: target => router?.push(target) })
  return { state, actions: { ...actions, ...workflow }, session }
}
