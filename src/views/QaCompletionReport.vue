<script setup>
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { beginReportVisit } from '../reportStarts'
import { api, useLoad } from '../api'
import { useProcessCapaQuery } from '../useProcessCapaQuery'
import { auth } from '../auth'
import { notificationCapaBack } from '../notificationCapaNavigation'
import { useCompletionWrite } from '../useCompletionWrite'
import { capaIncidentBack, capaIncidentTarget } from '../capaFinalReportNavigation'
import { capaReportTarget, CAPA_REPORT_LABEL } from '../qaCapaReport'
import { reviewLabel } from '../reviews'
import { COMPLETION_REPORT_STATE, completionReportLabel, createCompletionReportActions, completionReports } from '../qaCompletionReport'
import { capaResultDocuments } from '../qaCapaResult'
import { toast } from '../toast'
import TopBar from '../components/TopBar.vue'
import { ROLE, role } from '../role'
import { fieldReviewScope, reportFieldPolicy, policyRowReview, policyCellReview, canEditReportField, editTableField } from '../reportFieldPolicy'
import { editReportRow } from '../reportReview'
import ReportEditor from '../components/ReportEditor.vue'
import QaCapaPreview from '../components/QaCapaPreview.vue'
import LoadFail from '../components/LoadFail.vue'
import { completionReportLabels, COMPLETION_LINK_LABELS } from '../qaCompletionReportView'
import { completionReportBackLink } from '../qaDashboard'
import { qaViewKey, reportBackLink, reportFromDashboard, reportDashboardTarget } from '../qaReportNavigation'
import { QA_FOCUS_STAGE } from '../qaCapa'

const route = useRoute(), router = useRouter(), viewKey = qaViewKey(route)
const identity = { ...route.params }
const scope = [identity, identity.runId, identity.resultId, identity.evaluationRevision, identity.capaRevision]
const realQuery = computed(() => !!route.meta.capaCompletionQuery)
const process = useProcessCapaQuery(route, 'completion'), processMode = process.process
const canWrite = computed(() => !processMode.value && role.value === ROLE.QUALITY)
const actual = useCompletionWrite(route, router)
const mockLoad = useLoad(() => realQuery.value ? null : api.qaCompletionReport(...scope))
const load = computed(() => realQuery.value ? processMode.value ? process : actual : mockLoad)
const data = computed(() => load.value.data.value), loading = computed(() => load.value.loading.value), error = computed(() => load.value.error.value)
const reload = () => load.value.reload()
const mockState = reactive({ report: null, source: null, status: COMPLETION_REPORT_STATE.DRAFT, revision: 0, processing: false, error: '' })
const state = computed(() => realQuery.value ? processMode.value ? { report: data.value?.report, server: data.value, processing: false, error: '' } : actual.form.value : mockState)
const editor = ref(null), validation = ref(null)
function showError(error) {
  validation.value = error.section ? { section: error.section, key: error.key, message: error.message } : null
  if (validation.value) void editor.value?.focusRow(error.section, error.key)
}
let actions = null, active = true
const isCurrent = () => active && qaViewKey(route) === viewKey
watch(data, draft => {
  if (!canWrite.value || realQuery.value || !draft || actions || !isCurrent()) return
  const saved = completionReports.get(draft.source)
  Object.assign(mockState, saved && saved.revision > draft.revision ? saved : draft)
  actions = createCompletionReportActions(mockState, (form, complete) => (complete ? api.completeQaCompletionReport : api.saveQaCompletionReport)(...scope, form),
    (kind, message) => toast.show(kind, message), isCurrent,
    saved => router.push(completionReportBackLink(saved, route.query, window.history.state).to), showError)
  void beginReportVisit(draft, () => api.beginQaCompletionReport(...scope), isCurrent).catch(error => { if (isCurrent()) state.value.error = error.message })
})
onBeforeUnmount(() => { active = false; actions?.dispose() })
const completed = computed(() => realQuery.value ? data.value?.status === '완료' : state.value.status === COMPLETION_REPORT_STATE.COMPLETED)
const rowLabels = computed(() => realQuery.value ? undefined : completionReportLabels(state.value.report, state.value.source))
const readOnly = computed(() => processMode.value || (realQuery.value ? actual.readOnly.value : !!data.value?.readOnly || completed.value))
const showComplete = computed(() => !processMode.value && (realQuery.value ? !!data.value && (actual.state.value.needsApprovalCheck || data.value.can_approve === true) : !readOnly.value))
const editorBusy = computed(() => !processMode.value && (realQuery.value ? actual.inputLocked.value : state.value.processing))
const saveDisabled = computed(() => realQuery.value ? actual.saveDisabled.value : loading.value || state.value.processing)
const completeDisabled = computed(() => processMode.value || (realQuery.value ? actual.completeDisabled.value : loading.value || state.value.processing || readOnly.value))
function save() { if (!canWrite.value) return false; return realQuery.value ? actual.save() : actions?.save() }
function complete() {
  if (!canWrite.value || completeDisabled.value) return false
  if (realQuery.value && !actual.state.value.needsApprovalCheck && !actual.state.value.values.final_disposition) {
    toast.show('fail', '최종 처분 상태를 선택해 주세요')
    editor.value?.focusRow(5, '최종 처분 상태')
    return false
  }
  return realQuery.value ? actual.complete() : actions?.complete()
}
const list = computed(() => ({ path: '/qa/reports', query: { code: String(identity.code), batch: String(identity.batch), submission: identity.submission } }))
const back = computed(() => processMode.value ? process.back.value.to : realQuery.value ? capaIncidentTarget(route.params.incidentId, 'report', route.query, window.history.state) : state.value.source ? capaReportTarget(state.value.source.source, route.query, window.history.state) : list.value)
const fromDashboard = computed(() => processMode.value ? process.back.value.to.path.startsWith('/monitoring') : realQuery.value ? (notificationCapaBack(data.value, window.history.state, auth.user) ?? capaIncidentBack(data.value, route.query, window.history.state, auth.user)).to.path.startsWith('/qa/monitoring') : reportFromDashboard(identity, window.history.state))
const dashboard = computed(() => processMode.value ? process.dashboard.value : realQuery.value ? { path: '/qa/monitoring', query: { ...route.query, code: data.value?.report.code, batch: data.value?.report.batch } } : reportDashboardTarget(identity, QA_FOCUS_STAGE.COMPLETE, route.query, { key: state.value.key, revision: state.value.revision }))
const entryBack = computed(() => processMode.value ? process.back.value : realQuery.value ? (notificationCapaBack(data.value, window.history.state, auth.user) ?? capaIncidentBack(data.value, route.query, window.history.state, auth.user)) : reportBackLink(identity, QA_FOCUS_STAGE.COMPLETE, window.history.state, { label: '보고서 관리', to: list.value }, { key: state.value.key, revision: state.value.revision }))
const sourceKey = ref(''), sourceSection = ref(1), previewHistory = ref([])
const documents = computed(() => realQuery.value ? [] : capaResultDocuments(state.value.source?.source))
const document = computed(() => documents.value.find(item => item.id === sourceKey.value))
const linkedReport = computed(() => {
  if (realQuery.value) return null
  const capa = state.value.source
  return { incident: capa?.source.source.incident, rca: capa?.source.source.report, capa: capa?.report }[sourceKey.value]
})
const linkedStatus = computed(() => sourceKey.value === 'capa' ? CAPA_REPORT_LABEL.COMPLETED : sourceKey.value === 'rca' ? reviewLabel(state.value.source?.source.source.review) : '읽기 전용')
function openDocument(id, section = 1) {
  if (!['incident', 'rca', 'capa'].includes(id) && !documents.value.some(item => item.id === id)) return
  if (sourceKey.value) previewHistory.value.push({ id: sourceKey.value, section: sourceSection.value, documentSection: route.query.capaDocSection })
  sourceSection.value = section
  sourceKey.value = id
  router.replace({ query: { ...route.query, capaDocSection: String(section) } })
}
function closePreview() {
  const previous = previewHistory.value.pop()
  sourceKey.value = previous?.id ?? ''
  sourceSection.value = previous?.section ?? 1
  if (previous) router.replace({ query: { ...route.query, capaDocSection: previous.documentSection } })
}
function editRow({ section, key, value }) {
  if (!canWrite.value) return false
  if (realQuery.value) return actual.editRow({ section, key, value })
  if (readOnly.value || state.value.processing) return
  const row = state.value.report.sections.find(item => item.no === section)?.rows.find(item => item.k === key)
  if (row && canEditReportField(ROLE.QUALITY, 'completion', readOnly.value, policyRowReview(row, section, reportFieldPolicy(state.value.report, ROLE.QUALITY, 'completion', state.value.source), fieldReviewScope(state.value.report, ROLE.QUALITY, 'completion')))) editReportRow(row, value, true)
  state.value.error = ''; validation.value = null
}
function editCell({ section, table, row, column, value }) {
  if (!canWrite.value || readOnly.value || !state.value.report) return
  if (realQuery.value) return
  const policy = reportFieldPolicy(state.value.report, ROLE.QUALITY, 'completion', state.value.source)
  if (state.value.processing || !canEditReportField(ROLE.QUALITY, 'completion', readOnly.value, policyCellReview(state.value.report, section, table, row, column, policy, fieldReviewScope(state.value.report, ROLE.QUALITY, 'completion')))) return
  editTableField(state.value.report, { section, table, row, column, value })
}

const statusLabel = computed(() => realQuery.value ? [data.value?.status_label, !processMode.value && actual.dirty.value ? '미저장 입력 있음' : ''].filter(Boolean).join(' / ') : completionReportLabel(state.value))
const batchLabel = computed(() => realQuery.value ? data.value?.report.batch ?? '' : identity.batch)
</script>

<template>
  <TopBar :crumbs="[entryBack, { label: 'Batch ' + batchLabel }, { label: '완료보고서' }]"><RouterLink v-if="data && !fromDashboard" class="btn btn-lg" :to="dashboard">수율 대시보드에서 보기</RouterLink></TopBar>
  <div v-if="error || (!loading && !data)" class="body">
    <LoadFail v-if="error" :error="error" @retry="reload" />
    <section v-else class="card qcompletion-state" role="status"><h2>작성 완료된 CAPA 보고서가 없습니다</h2><RouterLink class="btn" :to="back">보고서 관리</RouterLink></section>
  </div>
  <ReportEditor v-else ref="editor" :actor="processMode ? ROLE.PROCESS : ROLE.QUALITY" :review-source="state.source" :report="state.report" :row-labels="rowLabels" :table-labels="COMPLETION_LINK_LABELS" :validation-error="validation" :end-actions-section="1" managed :read-only="readOnly" :busy="editorBusy" review-type="completion" :status-label="statusLabel" @edit-row="editRow" @edit-cell="editCell" @open-document="openDocument($event.id, $event.section)">
    <template #header-actions><button v-if="!readOnly" class="btn" type="button" :disabled="saveDisabled" @click="save">{{ state.processing ? '저장 중' : '임시저장' }}</button><button v-if="showComplete" class="btn" :class="{ primary: !completed }" type="button" :title="realQuery ? actual.reason.value : undefined" :disabled="completeDisabled" @click="complete">작성 완료</button></template>
    <template #feedback><div v-if="state.error && !validation" class="qcompletion-error" role="alert">{{ state.error }}<button v-if="canWrite && (realQuery ? actual.state.value.needsApprovalCheck : !readOnly)" class="btn" type="button" :disabled="state.processing" @click="complete">다시 시도</button></div></template>
  </ReportEditor>
  <QaCapaPreview v-if="document || linkedReport" :key="sourceKey" :document="document" :report="linkedReport" :report-section="sourceSection" :report-status="linkedStatus" report-notice="" approved-rca @select-report-section="sourceSection = $event" @open-document="openDocument($event.id, $event.section)" @close="closePreview" />
</template>

<style scoped>
.qcompletion-state { padding: var(--space-24); display: grid; justify-items: start; gap: var(--space-16); }
.qcompletion-state h2 { font-size: var(--font-20); }
.qcompletion-error { margin: 0; padding: var(--space-16); color: var(--status-danger-strong); font-size: var(--font-14); line-height: 1.6; overflow-wrap: anywhere; }
</style>
