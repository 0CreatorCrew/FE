import { computed, onBeforeUnmount, reactive, shallowRef, watch } from 'vue'
import { capaQualityWriteAllowed } from './capaProcessQuery'
import { api } from './api'
import { auth } from './auth'
import { useCapaQueryLoad } from './useCapaQuery'
import { evaluationWriteState, evaluationWriteForm, evaluationCanEdit, evaluationDirty, evaluationApprovalReason,
  evaluationInputLocked, evaluationInputRecord, restoreEvaluationInput } from './capaEvaluationWriteData'
import { createEvaluationWriteActions } from './capaEvaluationWriteActions'
import { capaIncidentTarget } from './capaFinalReportNavigation'
import { toast } from './toast'
import { reportListChanges } from './reportListChanges'

export function useCapaEvaluationWrite(route, router) {
  const state = shallowRef(reactive(evaluationWriteState()))
  const owner = computed(() => route.meta.capaQuery && capaQualityWriteAllowed(route, auth)
    ? JSON.stringify([route.params.incidentId, auth.user.personId, auth.version()]) : '')
  let actions = null, ownerTurn = 0
  watch(owner, key => {
    const mine = ++ownerTurn
    actions?.dispose(); actions = null; state.value = reactive(evaluationWriteState())
    if (!key) return
    const [id, personId, version] = JSON.parse(key), input = state.value
    const current = () => owner.value === key && ownerTurn === mine
    const keep = () => {
      try { if (!input.cacheError) api.keepCapaEvaluationInput(personId, id, evaluationInputRecord(input)) }
      catch { input.cacheError = '이 탭에 미저장 입력을 보존하지 못했습니다. 현재 입력은 유지되지만 재로딩 시 복원할 수 없습니다.' }
    }
    try { restoreEvaluationInput(input, api.capaEvaluationInput(personId, id)) }
    catch { input.cacheError = '이 사용자의 미저장 평가 입력을 복원하지 못했습니다. 기존 보관 자료는 유지했습니다.' }
    actions = createEvaluationWriteActions(input, id, { get: api.capaEffectiveness, save: api.saveCapaEffectiveness, approve: api.approveCapaEffectiveness, report: api.capaReport }, {
      isCurrent: current, onChanged: keep,
      onPersisted: () => reportListChanges.invalidate(), onConfirmed: () => reportListChanges.invalidate(),
      notify: (kind, message) => { if (current()) toast.show(kind, message) },
      context: () => ({ query: { ...route.query }, state: { ...window.history.state } }),
      onCompleted: async ({ evaluation, origin, newlyApproved }) => {
        if (!current()) return false
        reportListChanges.invalidate()
        const target = capaIncidentTarget(evaluation.incident_id, 'report', origin.query, origin.state)
        const failure = await router.push(target)
        if (failure) throw new Error('평가 승인 기록은 유지됐지만 CAPA 보고서 화면으로 이동하지 못했습니다')
        if (ownerTurn === mine && auth.user?.personId === personId && auth.version() === version && route.params.incidentId === id &&
          router.currentRoute.value.path === target.path && auth.status === 'ready' && !auth.recoverable && !auth.pending && !auth.reloading)
          toast.show('ok', newlyApproved ? '유효성 평가를 완료했습니다' : '서버의 기존 평가 승인 기록을 확인했습니다')
      },
    })
  }, { immediate: true, flush: 'sync' })
  const load = useCapaQueryLoad(computed(() => owner.value ? route.params.incidentId : null), signal => actions.read(signal))
  onBeforeUnmount(() => actions?.dispose())
  const form = computed(() => evaluationWriteForm(state.value))
  return { data: computed(() => state.value.server), form, state,
    loading: computed(() => load.loading.value && !state.value.server), error: computed(() => state.value.server ? null : load.error.value), reload: load.reload,
    readOnly: computed(() => !evaluationCanEdit(state.value)), inputLocked: computed(() => evaluationInputLocked(state.value)),
    saveDisabled: computed(() => !evaluationCanEdit(state.value) || state.value.processing || state.value.needsApprovalCheck || !evaluationDirty(state.value).length),
    approveDisabled: computed(() => state.value.processing || !owner.value || (!state.value.needsApprovalCheck && !!evaluationApprovalReason(state.value, { required: false }))),
    edit: (field, value) => actions?.edit(field, value), save: () => actions?.save(), complete: () => actions?.complete() }
}
