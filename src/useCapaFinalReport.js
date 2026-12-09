import { computed, onBeforeUnmount, reactive, watch } from 'vue'
import { capaQualityWriteAllowed } from './capaProcessQuery'
import { api } from './api'
import { auth } from './auth'
import { useCapaQueryLoad } from './useCapaQuery'
import { finalReportState, receiveFinalReport, createFinalReportActions, finalApprovalDisabled } from './capaFinalReportActions'
import { capaIncidentTarget } from './capaFinalReportNavigation'
import { reportListChanges } from './reportListChanges'
import { toast } from './toast'

export function useCapaFinalReport(route, router) {
  const real = computed(() => !!route.meta.capaFinalReport)
  const allowed = computed(() => capaQualityWriteAllowed(route, auth))
  const selection = computed(() => real.value && allowed.value ? route.params.incidentId : null)
  const load = useCapaQueryLoad(selection, signal => api.capaReport(selection.value, { signal }))
  const state = reactive(finalReportState())
  let actions = null
  watch(load.data, data => {
    actions?.dispose(); actions = null
    Object.assign(state, finalReportState())
    if (!data) return
    receiveFinalReport(state, data)
    const id = selection.value, user = auth.user?.personId, version = auth.version()
    actions = createFinalReportActions(state, { report: api.capaReport, approve: api.approveCapaReport, completion: api.completionReport }, {
      isCurrent: () => allowed.value && real.value && selection.value === id && auth.user?.personId === user && auth.version() === version && !auth.pending && !auth.reloading,
      context: () => ({ query: { ...route.query }, state: { ...window.history.state } }),
      onConfirmed: () => reportListChanges.invalidate(),
      onCompleted: async ({ capa, origin }) => {
        const failure = await router.push(capaIncidentTarget(capa.incident_id, 'completion', origin.query, origin.state))
        if (failure) throw new Error('승인 기록은 유지됐지만 완료보고서 화면으로 이동하지 못했습니다')
        if (auth.user?.personId === user && auth.version() === version && route.params.incidentId === id && !auth.pending && !auth.reloading)
          toast.show('ok', state.receipt ? 'CAPA 보고서 작성을 완료했습니다' : '서버의 CAPA 보고서 승인 기록을 확인했습니다')
      },
    })
  }, { flush: 'sync' })
  onBeforeUnmount(() => actions?.dispose())
  return { ...load, real, state, complete: () => allowed.value ? actions?.complete() : false, disabled: computed(() => !allowed.value || finalApprovalDisabled(state)) }
}
