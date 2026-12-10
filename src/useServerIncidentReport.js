import { onActivated, onBeforeUnmount, onDeactivated, reactive, ref, watch } from 'vue'
import { auth, AUTH_STATE } from './auth'
import { api } from './api'
import { role } from './role'
import { createServerIncidentState, emptyIncidentState } from './incidentReportState'
import { incidentRouteIdentity } from './incidentReportNavigation'
import { REAL_INCIDENT_REPORT } from './incidentReportConfig'
import { createReportQueryRefresh } from './reportQueryRefresh'
import { useReportEvents } from './useReportEvents'
import { useNotificationReentry } from './notificationReentry'

export function useServerIncidentReport(route) {
  const state = reactive(emptyIncidentState())
  const active = ref(true)
  const session = () => ({ key: JSON.stringify([auth.user?.personId, auth.user?.role, auth.version(), auth.status, auth.pending, auth.reloading, auth.recoverable, role.value]),
    actor: role.value, ready: !!auth.user?.personId && auth.user.role === role.value && auth.status === AUTH_STATE.READY && !auth.pending && !auth.reloading && !auth.recoverable })
  const actions = createServerIncidentState(state, api, session)
  const owner = () => active.value && REAL_INCIDENT_REPORT && session().ready && state.report && !state.loading
    ? { personId: auth.user.personId, role: role.value, version: auth.version() } : null
  const refresh = createReportQueryRefresh(() => actions.reload({ quiet: true }), owner, () => [route.fullPath, state.report?.incidentId])
  watch(() => [route.fullPath, session().key], () => {
    refresh.reset()
    if (!REAL_INCIDENT_REPORT) { actions.dispose(); state.loadError = new Error('발생보고서 실제 조회 연결을 확인해 주세요'); return }
    let identity
    try { identity = incidentRouteIdentity(route, window.history.state, auth.user?.personId) }
    catch (error) { actions.dispose(); state.loadError = error; return }
    void actions.open(identity)
  }, { immediate: true, flush: 'sync' })
  useReportEvents(owner, refresh.refresh)
  useNotificationReentry(() => owner() && ({ ...owner(), path: route.path, incidentId: state.report.incidentId }), () => actions.reload({ quiet: true }))
  onActivated(() => { active.value = true })
  onDeactivated(() => { active.value = false; refresh.reset() })
  onBeforeUnmount(() => { refresh.dispose(); actions.dispose() })
  return { state, actions }
}
