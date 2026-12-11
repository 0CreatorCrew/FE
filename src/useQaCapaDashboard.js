import { useSidebarCaseDisplayed } from './useSidebarHistory'
import { computed, onBeforeUnmount, reactive, watch } from 'vue'
import { api } from './api'
import { auth } from './auth'
import { REAL_AUTH } from './authConfig'
import { createCapaQueryRequest } from './capaQueryRequest'
import { qaCapaDashboardIdentity, qaCapaDashboardPhase, capaDashboardDocument, readQaCapaDashboard, qaCapaDashboardTargets } from './qaCapaDashboard'
import { reportListChanges } from './reportListChanges'
import { createReportQueryRefresh } from './reportQueryRefresh'
import { useReportEvents } from './useReportEvents'

export function useQaCapaDashboard(recordState, route) {
  const state = reactive({ real: true, data: null, loading: false, error: null, phase: 'waiting' })
  const session = computed(() => REAL_AUTH && auth.status === 'ready' && !auth.pending && !auth.reloading && !auth.recoverable && auth.user
    ? { ...auth.user, version: auth.version() } : null)
  const identity = computed(() => session.value ? qaCapaDashboardIdentity(recordState(), route.query, session.value) : null)
  const request = createCapaQueryRequest()
  let turn = 0
  async function load() {
    const owner = JSON.stringify([session.value, identity.value]), selected = recordState()?.data, target = identity.value, mine = ++turn
    request.cancel(); Object.assign(state, { data: null, loading: false, error: null, phase: qaCapaDashboardPhase(selected) })
    if (!target) return null
    // A의 배치 데이터 계층이 같은 사건 CAPA를 이미 받았으면 재요청하지 않는다.
    if ('capaExpected' in selected) {
      try {
        if (selected.capaError) {
          if (state.phase !== 'writing' || selected.capaError.status !== 404) throw selected.capaError
        } else if (selected.capa) { state.data = readQaCapaDashboard(selected.capa, target); state.phase = 'ready' }
      } catch (error) { state.error = error; state.phase = 'error' }
      return state.data
    }
    if (!capaDashboardDocument(selected, 'capa')) return null
    state.loading = true
    const current = () => mine === turn && owner === JSON.stringify([session.value, identity.value])
    try {
      const report = await request.read(signal => api.capaReport(target.incidentId, { signal }), current)
      if (current()) { state.data = readQaCapaDashboard(report, target); state.phase = 'ready' }
    } catch (error) { if (current() && error.name !== 'AbortError') { state.error = error; state.phase = 'error' } }
    finally { if (current()) state.loading = false }
    return state.data
  }
  useSidebarCaseDisplayed(() => state.data, () => state.loading, () => state.error, () => true)
  const refresh = createReportQueryRefresh(async () => {
    const before = recordState()?.data
    await recordState()?.reload?.()
    return before === recordState()?.data ? load() : state.data
  }, () => identity.value ? session.value : null, () => identity.value)
  useReportEvents(() => recordState()?.data?.incident?.incident_id ? session.value : null, refresh.refresh)
  watch([identity, () => recordState()?.data], () => { refresh.reset(); void load() }, { immediate: true, flush: 'sync' })
  watch(() => reportListChanges.version.value, refresh.refresh)
  onBeforeUnmount(() => { turn++; request.cancel(); refresh.dispose() })
  return { state, reload: () => refresh.load(), identity,
    targets: computed(() => qaCapaDashboardTargets(state.data?.report, identity.value, session.value, route)) }
}
