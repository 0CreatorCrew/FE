import { computed, onBeforeUnmount, reactive, watch } from 'vue'
import { api } from './api'
import { auth } from './auth'
import { ROLE } from './role'
import { useCapaQueryLoad } from './useCapaQuery'
import { finalReportState, receiveFinalReport, createFinalReportActions, finalApprovalDisabled } from './capaFinalReportActions'
import { capaIncidentTarget } from './capaFinalReportNavigation'
import { reportListChanges } from './reportListChanges'
import { toast } from './toast'

export function useCapaFinalReport(route, router, suppliedLoad) {
  const real = computed(() => !!route.meta.capaFinalReport)
  const allowed = computed(() => real.value && route.meta.qa === true && route.path.startsWith('/qa/') && auth.user?.role === ROLE.QUALITY &&
    auth.status === 'ready' && !auth.recoverable && !auth.pending && !auth.reloading)
  const selection = computed(() => real.value ? route.params.incidentId : null)
  const load = suppliedLoad ?? useCapaQueryLoad(selection, signal => api.capaReport(selection.value, { signal }))
  const state = reactive(finalReportState())
  let actions = null, generation = 0, active = true
  watch([load.data, allowed], ([data, permitted]) => {
    const mine = ++generation
    actions?.dispose(); actions = null
    Object.assign(state, finalReportState())
    if (!data || !permitted) return
    receiveFinalReport(state, data)
    const id = selection.value, user = auth.user?.personId, version = auth.version()
    actions = createFinalReportActions(state, { report: api.capaReport, approve: api.approveCapaReport, completion: api.completionReport }, {
      isCurrent: () => active && generation === mine && allowed.value && selection.value === id && auth.user?.personId === user && auth.version() === version,
      context: () => ({ query: { ...route.query }, state: { ...window.history.state } }),
      onConfirmed: () => reportListChanges.invalidate(),
      onCompleted: async ({ capa, origin }) => {
        const target = capaIncidentTarget(capa.incident_id, 'completion', origin.query, origin.state)
        const failure = await router.push(target)
        if (failure) throw new Error('승인 기록은 유지됐지만 완료보고서 화면으로 이동하지 못했습니다')
        if (auth.user?.personId === user && auth.user.role === ROLE.QUALITY && auth.version() === version && route.params.incidentId === id &&
          auth.status === 'ready' && !auth.recoverable && !auth.pending && !auth.reloading && router.currentRoute.value.path === target.path)
          toast.show('ok', state.receipt ? 'CAPA 보고서 작성을 완료했습니다' : '서버의 CAPA 보고서 승인 기록을 확인했습니다')
      },
    })
  }, { flush: 'sync' })
  onBeforeUnmount(() => { active = false; generation++; actions?.dispose() })
  return { ...load, real, state, complete: () => actions?.complete(), disabled: computed(() => !allowed.value || finalApprovalDisabled(state)) }
}
