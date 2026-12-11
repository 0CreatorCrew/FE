import { completionReturnTarget } from './completionReturnTarget'
import { computed, onBeforeUnmount, reactive, shallowRef, watch } from 'vue'
import { api } from './api'
import { auth } from './auth'
import { ROLE } from './role'
import { notificationCapaBack } from './notificationCapaNavigation'
import { useCapaQueryLoad } from './useCapaQuery'
import { completionWriteState, completionDraftReport, completionCanEdit, completionDirty, completionInputLocked,
  completionApprovalReason, completionRowField, completionInputRecord, restoreCompletionInput } from './completionWriteData'
import { createCompletionWriteActions } from './completionWriteActions'
import { capaIncidentBack } from './capaFinalReportNavigation'
import { reportListChanges } from './reportListChanges'
import { toast } from './toast'

export function useCompletionWrite(route, router) {
  const state = shallowRef(reactive(completionWriteState()))
  const owner = computed(() => !route.meta.processCapaQuery && route.meta.capaCompletionQuery && route.meta.qa && route.path.startsWith('/qa/') && auth.user?.role === ROLE.QUALITY && !auth.recoverable && !auth.pending && !auth.reloading && auth.status === 'ready'
    ? JSON.stringify([route.params.incidentId, auth.user.personId, auth.version()]) : '')
  let actions = null, ownerTurn = 0
  watch(owner, key => {
    const mine = ++ownerTurn
    actions?.dispose(); actions = null; state.value = reactive(completionWriteState())
    if (!key) return
    const [id, personId, version] = JSON.parse(key), input = state.value
    const current = () => owner.value === key && ownerTurn === mine
    const keep = () => {
      try { if (!input.cacheError) api.keepCompletionInput(personId, id, completionInputRecord(input)) }
      catch { input.cacheError = '이 탭에 미저장 QA 입력을 보존하지 못했습니다. 현재 입력은 유지되지만 재로딩 시 복원할 수 없습니다.' }
    }
    try { restoreCompletionInput(input, api.completionInput(personId, id)) }
    catch { input.cacheError = '미저장 QA 입력을 복원하지 못했습니다. 기존 보관 자료는 유지했습니다.' }
    actions = createCompletionWriteActions(input, id, { get: api.completionReport, save: api.saveCompletionReport, approve: api.approveCompletionReport }, {
      isCurrent: current, onChanged: keep, onPersisted: () => reportListChanges.invalidate(), onConfirmed: () => reportListChanges.invalidate(),
      notify: (kind, message) => { if (current()) toast.show(kind, message) },
      context: () => ({ query: { ...route.query }, state: { ...window.history.state } }),
      onCompleted: async ({ completion, origin, newlyApproved }) => {
        if (!current()) return false
        const back = notificationCapaBack(completion, origin.state, auth.user) ?? capaIncidentBack(completion, origin.query, origin.state, auth.user)
        const target = completionReturnTarget(back, completion, auth.user)
        const failure = await router.push(target)
        if (failure) throw new Error('사건 종결은 확인했지만 기존 화면으로 돌아가지 못했습니다')
        if (ownerTurn === mine && auth.user?.personId === personId && auth.user.role === ROLE.QUALITY && auth.version() === version &&
          auth.status === 'ready' && !auth.recoverable && !auth.pending && !auth.reloading &&
          router.currentRoute.value.path === target.path && !route.meta.capaCompletionQuery)
          toast.show('ok', newlyApproved ? '일탈이 완료되었습니다!' : '서버의 기존 사건 종결 기록을 확인했습니다')
      },
    })
  }, { immediate: true, flush: 'sync' })
  const load = useCapaQueryLoad(computed(() => owner.value ? route.params.incidentId : null), signal => actions.read(signal))
  onBeforeUnmount(() => actions?.dispose())
  const report = computed(() => completionDraftReport(state.value))
  return { state, data: computed(() => state.value.server),
    form: computed(() => ({ report: report.value, source: null, status: state.value.server?.status, processing: state.value.processing, error: state.value.error || state.value.cacheError })),
    loading: computed(() => load.loading.value && !state.value.server), error: computed(() => state.value.server ? null : load.error.value), reload: load.reload,
    readOnly: computed(() => !completionCanEdit(state.value)), inputLocked: computed(() => completionInputLocked(state.value)),
    saveDisabled: computed(() => !completionCanEdit(state.value) || state.value.processing || state.value.needsApprovalCheck || !completionDirty(state.value).length),
    completeDisabled: computed(() => state.value.processing || !owner.value || !state.value.needsApprovalCheck && !!completionApprovalReason(state.value, { required: false })),
    reason: computed(() => completionApprovalReason(state.value)), dirty: computed(() => completionDirty(state.value).length > 0),
    editRow: ({ section, key, value }) => actions?.edit(completionRowField(section, key), value),
    save: () => actions?.save(), complete: () => actions?.complete() }
}
