import { onBeforeUnmount, reactive, watch } from 'vue'
import { auth, AUTH_STATE } from './auth'
import { api } from './api'
import { role } from './role'
import { createRcaReportState, emptyRcaReportState } from './rcaReportState'
import { rcaReportRouteIdentity } from './rcaReportNavigation'

export function useServerRcaReport(route) {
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
  onBeforeUnmount(actions.dispose)
  return { state, actions, session }
}
