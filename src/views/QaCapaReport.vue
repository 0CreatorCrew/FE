<script setup>
import { useSidebarDocumentDisplayed } from '../useSidebarHistory'
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { beginReportVisit } from '../reportStarts'
import { api, useLoad } from '../api'
import { useProcessCapaQuery } from '../useProcessCapaQuery'
import { auth } from '../auth'
import { notificationCapaBack } from '../notificationCapaNavigation'
import { useCapaFinalReport } from '../useCapaFinalReport'
import { useCapaPlanWrite } from '../useCapaPlanWrite'
import { canApproveFinalReport } from '../capaFinalReportActions'
import { capaAnalysisReportBack } from '../qaCapaList'
import { capaIncidentBack } from '../capaFinalReportNavigation'
import { capaEvaluationTarget } from '../capaEvaluationNavigation'
import { capaEvaluationBackLink } from '../qaDashboard'
import { CAPA_REPORT_STATE, createCapaReportActions, reportLabel, restoreCapaReport } from '../qaCapaReport'
import { capaResultDocuments } from '../qaCapaResult'
import { toast } from '../toast'
import TopBar from '../components/TopBar.vue'
import { ROLE, role } from '../role'
import { fieldReviewScope, reportFieldPolicy, policyRowReview, policyCellReview, canEditReportField, editTableField } from '../reportFieldPolicy'
import { editReportRow } from '../reportReview'
import ReportEditor from '../components/ReportEditor.vue'
import QaCapaPreview from '../components/QaCapaPreview.vue'
import LoadFail from '../components/LoadFail.vue'
import { completionReportTarget } from '../qaCompletionReport'
import { qaViewKey, reportBackLink, reportFromDashboard, reportDashboardTarget } from '../qaReportNavigation'
import { QA_FOCUS_STAGE } from '../qaCapa'

const route = useRoute(), router = useRouter(), viewKey = qaViewKey(route)
const identity = { ...route.params }
const scope = [identity, identity.runId, identity.resultId, identity.evaluationRevision]
const process = useProcessCapaQuery(route, 'capa'), processMode = process.process
const canWrite = computed(() => !processMode.value && role.value === ROLE.QUALITY)
const planActual = useCapaPlanWrite(route)
const actual = useCapaFinalReport(route, router, planActual)
const realQuery = actual.real
const planStage = computed(() => !processMode.value && realQuery.value && planActual.phase.value)
const mockLoad = useLoad(() => realQuery.value ? null : api.qaCapaReport(...scope))
const load = computed(() => realQuery.value ? processMode.value ? process : actual : mockLoad)
const data = computed(() => load.value.data.value), loading = computed(() => load.value.loading.value), error = computed(() => load.value.error.value)
const reload = () => load.value.reload()
useSidebarDocumentDisplayed(() => data.value, () => loading.value, () => error.value, () => realQuery.value)
const mockState = reactive({ report: null, source: null, status: CAPA_REPORT_STATE.DRAFT, revision: 0, processing: false, error: '' })
const state = computed(() => realQuery.value ? processMode.value ? { report: data.value?.report, server: data.value, processing: false, error: '' } : planStage.value ? planActual.form.value : actual.state : mockState)
const editor = ref(null), validation = ref(null)
function showError(error) {
  validation.value = error.section ? { section: error.section, key: error.key, message: error.message } : null
  if (validation.value) void editor.value?.focusRow(error.section, error.key)
}
let actions = null, active = true
const isCurrent = () => active && qaViewKey(route) === viewKey
watch(data, draft => {
  if (!canWrite.value || realQuery.value || !draft || actions || !isCurrent()) return
  Object.assign(mockState, restoreCapaReport(draft))
  actions = createCapaReportActions(mockState, (form, complete) => (complete ? api.completeQaCapaReport : api.saveQaCapaReport)(...scope, form),
    (kind, message) => toast.show(kind, message), { isCurrent, onError: showError,
      onCompleted: saved => router.push(completionReportTarget(saved, route.query, window.history.state)),
    })
  void beginReportVisit(draft, () => api.beginQaCapaReport(...scope), isCurrent).catch(error => { if (isCurrent()) mockState.error = error.message })
})
onBeforeUnmount(() => { active = false; actions?.dispose() })
const completed = computed(() => realQuery.value ? planStage.value ? planActual.approved.value : !!state.value.server?.report_approved_at : state.value.status === CAPA_REPORT_STATE.COMPLETED)
const readOnly = computed(() => processMode.value || (realQuery.value ? planStage.value ? planActual.readOnly.value : true : !!data.value?.readOnly || completed.value))
const realApprovalEnabled = new Set((import.meta.env.VITE_API_REAL ?? '').split(',').map(value => value.trim())).has('approveCapaReport')
const planWriteModes = new Set((import.meta.env.VITE_API_REAL ?? '').split(',').map(value => value.trim()))
const showSave = computed(() => !processMode.value && (planStage.value
  ? !!state.value.server && (planActual.state.value.needsReview || planWriteModes.has('saveCapaPlan') && !readOnly.value)
  : !readOnly.value))
const showComplete = computed(() => !processMode.value && (realQuery.value
  ? planStage.value
    ? planWriteModes.has('approveCapaPlan') && !!state.value.server && (planActual.state.value.needsApprovalCheck || !planActual.approved.value && state.value.server.can_approve === true)
    : realApprovalEnabled && !!state.value.server && (canApproveFinalReport(state.value.server) || state.value.needsCheck)
  : !readOnly.value))
const editorBusy = computed(() => planStage.value ? planActual.inputLocked.value : state.value.processing)
const saveDisabled = computed(() => planStage.value ? planActual.saveDisabled.value : loading.value || state.value.processing)
const completeDisabled = computed(() => processMode.value || (realQuery.value ? (planStage.value ? planActual.completeDisabled.value : actual.disabled.value) || loading.value || !!error.value : loading.value || state.value.processing || readOnly.value))
const complete = () => !canWrite.value ? false : realQuery.value ? planStage.value ? planActual.complete() : actual.complete() : actions?.complete()
const save = () => !canWrite.value ? false : planStage.value ? planActual.save() : actions?.save()
const label = computed(() => {
  if (!realQuery.value) return reportLabel(state.value)
  if (planStage.value) return planActual.label.value
  const report = state.value.server
  if (report?.sections?.effectiveness?.approved_at && !report.report_approved_at) return '품질 담당자 검토 중'
  return report?.status_label
})
const back = computed(() => processMode.value ? process.back.value : capaEvaluationBackLink(state.value.source?.identity ?? route.params, route.query, window.history.state))
const list = computed(() => ({ path: '/qa/reports', query: { code: String(route.params.code), batch: String(route.params.batch), submission: route.params.submission } }))
const fromDashboard = computed(() => processMode.value ? process.back.value.to.path.startsWith('/monitoring') : realQuery.value ? (notificationCapaBack(data.value, window.history.state, auth.user) ?? capaIncidentBack(data.value, route.query, window.history.state, auth.user)).to.path.startsWith('/qa/monitoring') : reportFromDashboard(identity, window.history.state))
const dashboard = computed(() => processMode.value ? process.dashboard.value : realQuery.value ? { path: '/qa/monitoring', query: { ...route.query, code: data.value?.report.code, batch: data.value?.report.batch } } : reportDashboardTarget(identity, QA_FOCUS_STAGE.CAPA, route.query))
const entryBack = computed(() => processMode.value ? process.back.value : realQuery.value ? (capaAnalysisReportBack(data.value, window.history.state, auth.user) ?? notificationCapaBack(data.value, window.history.state, auth.user) ?? capaIncidentBack(data.value, route.query, window.history.state, auth.user)) : reportBackLink(identity, QA_FOCUS_STAGE.CAPA, window.history.state, { label: '보고서 관리', to: list.value }))
const evaluationLink = computed(() => !processMode.value && realQuery.value && auth.status === 'ready' && !auth.pending && !auth.reloading && !auth.recoverable
  ? capaEvaluationTarget(data.value, route.query, window.history.state, auth.user) : null)
const batchLabel = computed(() => realQuery.value ? data.value?.report.batch ?? '' : route.params.batch)
const sourceKey = ref('')
const documents = computed(() => realQuery.value ? [] : capaResultDocuments(state.value.source))
const document = computed(() => documents.value.find(item => item.id === sourceKey.value))
function openDocument(id, section = 1) {
  if (!documents.value.some(item => item.id === id)) return
  sourceKey.value = id
  router.replace({ query: { ...route.query, capaDocSection: String(section) } })
}
function editRow({ section, key, value }) {
  if (!canWrite.value) return false
  if (realQuery.value) return planStage.value ? planActual.editRow({ section, key, value }) : false
  if (readOnly.value || state.value.processing) return
  const row = state.value.report.sections.find(item => item.no === section)?.rows.find(item => item.k === key)
  if (row && canEditReportField(ROLE.QUALITY, 'capa', readOnly.value, policyRowReview(row, section, reportFieldPolicy(state.value.report, ROLE.QUALITY, 'capa', state.value.source), fieldReviewScope(state.value.report, ROLE.QUALITY, 'capa')))) editReportRow(row, value, true)
  state.value.error = ''; validation.value = null
}
function editCell({ section, table, row, column, value }) {
  if (!canWrite.value || readOnly.value || !state.value.report) return
  if (realQuery.value) return
  const policy = reportFieldPolicy(state.value.report, ROLE.QUALITY, 'capa', state.value.source)
  if (state.value.processing || !canEditReportField(ROLE.QUALITY, 'capa', readOnly.value, policyCellReview(state.value.report, section, table, row, column, policy, fieldReviewScope(state.value.report, ROLE.QUALITY, 'capa')))) return
  editTableField(state.value.report, { section, table, row, column, value })
}
</script>

<template>
  <TopBar :crumbs="[entryBack, { label: 'Batch ' + batchLabel }, { label: 'CAPA 보고서' }]"><RouterLink v-if="evaluationLink" class="btn btn-lg" :to="evaluationLink">유효성 평가 보기</RouterLink><RouterLink v-if="data && !fromDashboard" class="btn btn-lg" :to="dashboard">수율 대시보드에서 보기</RouterLink></TopBar>
  <div v-if="error || (!loading && !data)" class="body">
    <LoadFail v-if="error" :error="error" @retry="reload" />
    <section v-else class="card qcr-state" role="status"><h2>연결된 완료 평가가 없습니다</h2><p>같은 사건의 유효성 평가를 완료한 뒤 보고서를 작성할 수 있습니다.</p><RouterLink class="btn" :to="back.to">수율 대시보드</RouterLink></section>
  </div>
  <ReportEditor v-else ref="editor" :actor="processMode ? ROLE.PROCESS : ROLE.QUALITY" :review-source="state.source" :validation-error="validation" :report="state.report" managed :read-only="readOnly" :busy="editorBusy" review-type="capa" :status-label="label" @edit-row="editRow" @edit-cell="editCell" @open-document="openDocument($event.id, $event.section)">
    <template #header-actions><button v-if="showSave" class="btn" type="button" :disabled="saveDisabled" @click="save">{{ planStage ? planActual.saveLabel.value : state.processing ? '저장 중' : '임시저장' }}</button><button v-if="showComplete" class="btn" :class="{ primary: !completed }" type="button" :title="planStage ? planActual.reason.value : undefined" :disabled="completeDisabled" @click="complete">{{ planStage ? 'CAPA 계획 승인' : '작성 완료' }}</button></template>
    <template #toc-footer><p v-if="state.error && !validation" class="qcr-error" role="alert">{{ state.error }}</p></template>
  </ReportEditor>
  <QaCapaPreview v-if="document" :document="document" @open-document="openDocument($event.id, $event.section)" @close="sourceKey = ''" />
</template>

<style scoped>
.qcr-state { padding: var(--space-24); display: grid; justify-items: start; gap: var(--space-16); }
.qcr-state h2 { font-size: var(--font-20); }
.qcr-state p { color: var(--text-sub-strong); }
.qcr-error { margin: 0; padding: var(--space-16); color: var(--status-danger-strong); font-size: var(--font-14); line-height: 1.6; overflow-wrap: anywhere; }
</style>
