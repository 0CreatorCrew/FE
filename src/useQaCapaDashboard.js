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
  let turn = 0, displayKey = null
  async function load() {
    const owner = JSON.stringify([session.value, identity.value]), selected = recordState()?.data, target = identity.value, mine = ++turn
    const key = JSON.stringify([session.value, selected?.incident?.incident_id, selected?.code, selected?.no])
    request.cancel()
    // 같은 사건의 배경 갱신 동안 본문은 보존하되 업무 동작은 잠근다.
    if (!target && session.value && selected && key === displayKey && state.data && !recordState()?.error && !recordState()?.loading) {
      state.loading = true
      return state.data
    }
    const keep = !!target && key === displayKey
    Object.assign(state, { data: keep ? state.data : null, loading: false, error: null, phase: qaCapaDashboardPhase(selected) })
    displayKey = key
    if (!target) return null
    // A의 배치 데이터 계층이 같은 사건 CAPA를 이미 받았으면 재요청하지 않는다.
    if ('capaExpected' in selected) {
      if (!selected.capa) state.data = null
      try {
        if (selected.capaError) {
          if (state.phase !== 'writing' || selected.capaError.status !== 404) throw selected.capaError
        } else if (selected.capa) { state.data = readQaCapaDashboard(selected.capa, target); state.phase = 'ready' }
      } catch (error) { state.error = error; state.phase = 'error' }
      return state.data
    }
    if (!capaDashboardDocument(selected, 'capa')) { state.data = null; return null }
    state.loading = true
    const current = () => mine === turn && owner === JSON.stringify([session.value, identity.value])
    try {
      const report = await request.read(signal => api.capaReport(target.incidentId, { signal }), current)
      if (current()) { state.data = readQaCapaDashboard(report, target); state.phase = 'ready' }
    } catch (error) { if (current() && error.name !== 'AbortError') { state.data = null; state.error = error; state.phase = 'error' } }
    finally { if (current()) state.loading = false }
    return state.data
  }
  const refresh = createReportQueryRefresh(async () => {
    const before = recordState()?.data
    await recordState()?.reload?.()
    return before === recordState()?.data ? load() : state.data
  }, () => identity.value ? session.value : null, () => identity.value)
  useReportEvents(() => recordState()?.data?.incident?.incident_id ? session.value : null, refresh.refresh)
  watch([() => JSON.stringify(identity.value), () => recordState()?.data], () => { refresh.reset(); void load() }, { immediate: true, flush: 'sync' })
  watch(() => reportListChanges.version.value, refresh.refresh)
  onBeforeUnmount(() => { turn++; request.cancel(); refresh.dispose() })
  return { state, reload: () => refresh.load(), identity,
    targets: computed(() => {
      const report = state.data?.report
      const target = identity.value ?? (state.loading && report ? { incidentId: report.incident_id, code: report.report.code, batch: report.report.batch } : null)
      return qaCapaDashboardTargets(report, target, session.value, route)
    }) }
}
