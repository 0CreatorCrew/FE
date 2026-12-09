import { onBeforeUnmount, reactive, watch } from 'vue'
import { auth, AUTH_STATE } from './auth'
import { api } from './api'
import { role } from './role'
import { createServerIncidentState, emptyIncidentState } from './incidentReportState'
import { incidentRouteIdentity } from './incidentReportNavigation'
import { REAL_INCIDENT_REPORT } from './incidentReportConfig'

export function useServerIncidentReport(route) {
  const state = reactive(emptyIncidentState())
  const session = () => ({ key: JSON.stringify([auth.user?.personId, auth.version(), auth.status, auth.pending, auth.reloading, role.value]),
    actor: role.value, ready: !!auth.user?.personId && auth.status === AUTH_STATE.READY && !auth.pending && !auth.reloading })
  const actions = createServerIncidentState(state, api, session)
  watch(() => [route.fullPath, session().key], () => {
    if (!REAL_INCIDENT_REPORT) { actions.dispose(); state.loadError = new Error('발생보고서 실제 조회 연결을 확인해 주세요'); return }
    let identity
    try { identity = incidentRouteIdentity(route, window.history.state, auth.user?.personId) }
    catch (error) { actions.dispose(); state.loadError = error; return }
    void actions.open(identity)
  }, { immediate: true, flush: 'sync' })
  onBeforeUnmount(actions.dispose)
  return { state, actions }
}
