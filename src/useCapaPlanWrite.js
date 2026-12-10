import { computed, onBeforeUnmount, reactive, shallowRef, watch } from 'vue'
import { api } from './api'
import { auth } from './auth'
import { ROLE } from './role'
import { useCapaQueryLoad } from './useCapaQuery'
import { planWriteState, planCanEdit, planInputLocked, planDirty, planApprovalReason, planApproved, isPlanPhase, planInputRecord, restorePlanInput } from './capaPlanWriteData'
import { planDraftReport } from './capaPlanPresentation'
import { createPlanWriteActions } from './capaPlanWriteActions'
import { reportListChanges } from './reportListChanges'
import { toast } from './toast'

export function useCapaPlanWrite(route) {
  const state = shallowRef(reactive(planWriteState()))
  const owner = computed(() => !route.meta.processCapaQuery && route.meta.capaFinalReport && route.meta.qa === true && route.path.startsWith('/qa/') && auth.user?.role === ROLE.QUALITY && !auth.recoverable && !auth.pending && !auth.reloading && auth.status === 'ready'
    ? JSON.stringify([route.params.incidentId, auth.user.personId, auth.version()]) : '')
  let actions = null, ownerTurn = 0
  watch(owner, key => {
    const mine = ++ownerTurn
    actions?.dispose(); actions = null; state.value = reactive(planWriteState())
    if (!key) return
    const [id, personId] = JSON.parse(key), input = state.value, current = () => owner.value === key && ownerTurn === mine
    const keep = () => {
      try { if (!input.cacheError) api.keepCapaPlanInput(personId, id, planInputRecord(input)) }
      catch { input.cacheError = '이 탭에 미저장 계획 입력을 보존하지 못했습니다. 현재 입력은 유지되지만 재로딩 시 복원할 수 없습니다.' }
    }
    try { restorePlanInput(input, api.capaPlanInput(personId, id)) }
    catch { input.cacheError = '미저장 계획 입력을 복원하지 못했습니다. 기존 보관 자료는 유지했습니다.' }
    actions = createPlanWriteActions(input, id, { get: api.capaReport, save: api.saveCapaPlan, approve: api.approveCapaPlan }, {
      isCurrent: current, onChanged: keep, onPersisted: () => reportListChanges.invalidate(), onConfirmed: () => reportListChanges.invalidate(),
      notify: (kind, message) => { if (current()) toast.show(kind, message) },
      // 기존 계획 승인처럼 현재 화면에서 조치 수행 대기를 표시한다. 후속 업무를 시작하지 않는다.
      onCompleted: ({ newlyApproved }) => { if (current()) toast.show('ok', newlyApproved ? 'CAPA 계획을 승인했습니다' : '서버의 기존 계획 승인 기록을 확인했습니다') },
    })
  }, { immediate: true, flush: 'sync' })
  const load = useCapaQueryLoad(computed(() => owner.value ? route.params.incidentId : null), signal => actions.read(signal))
  onBeforeUnmount(() => actions?.dispose())
  const report = computed(() => planDraftReport(state.value))
  return { data: computed(() => state.value.server), loading: computed(() => load.loading.value && !state.value.server),
    error: computed(() => state.value.server ? null : load.error.value), reload: () => state.value.needsReview ? actions?.review() : load.reload(), state,
    phase: computed(() => isPlanPhase(state.value)), approved: computed(() => planApproved(state.value.server)),
    form: computed(() => ({ server: state.value.server, report: report.value, source: null, processing: state.value.processing, error: state.value.error || state.value.cacheError })),
    readOnly: computed(() => !planCanEdit(state.value)), inputLocked: computed(() => planInputLocked(state.value)),
    saveDisabled: computed(() => !owner.value || state.value.processing || state.value.needsApprovalCheck || !state.value.needsReview && (!planCanEdit(state.value) || !planDirty(state.value).length)),
    completeDisabled: computed(() => state.value.processing || !owner.value || !state.value.needsApprovalCheck && !!planApprovalReason(state.value)),
    reason: computed(() => planApprovalReason(state.value)), saveLabel: computed(() => state.value.needsReview ? '다시 불러오기' : state.value.processing ? '저장 중' : '임시저장'),
    label: computed(() => [state.value.server?.status_label, state.value.server?.status, planDirty(state.value).length ? '미저장 입력 있음' : ''].filter(Boolean).join(' / ')),
    editRow: ({ section, key, value }) => { const row = report.value?.sections.find(s => s.no === section)?.rows.find(r => r.k === key); return row?.planKey ? actions?.edit(row.planKey, value) : false },
    save: () => actions?.save(), complete: () => actions?.complete() }
}
