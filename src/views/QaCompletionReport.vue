<script setup>
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { beginReportVisit } from '../reportStarts'
import { api, useLoad } from '../api'
import { capaReportTarget, CAPA_REPORT_LABEL } from '../qaCapaReport'
import { reviewLabel } from '../reviews'
import { COMPLETION_REPORT_STATE, completionReportLabel, createCompletionReportActions, completionReports } from '../qaCompletionReport'
import { capaResultDocuments } from '../qaCapaResult'
import { toast } from '../toast'
import TopBar from '../components/TopBar.vue'
import { ROLE } from '../role'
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
const { data, loading, error, reload } = useLoad(() => api.qaCompletionReport(...scope))
const state = reactive({ report: null, source: null, status: COMPLETION_REPORT_STATE.DRAFT, revision: 0, processing: false, error: '' })
const editor = ref(null), validation = ref(null)
function showError(error) {
  validation.value = error.section ? { section: error.section, key: error.key, message: error.message } : null
  if (validation.value) void editor.value?.focusRow(error.section, error.key)
}
let actions = null, active = true
const isCurrent = () => active && qaViewKey(route) === viewKey
watch(data, draft => {
  if (!draft || actions || !isCurrent()) return
  const saved = completionReports.get(draft.source)
  Object.assign(state, saved && saved.revision > draft.revision ? saved : draft)
  actions = createCompletionReportActions(state, (form, complete) => (complete ? api.completeQaCompletionReport : api.saveQaCompletionReport)(...scope, form),
    (kind, message) => toast.show(kind, message), isCurrent,
    saved => router.push(completionReportBackLink(saved, route.query, window.history.state).to), showError)
  void beginReportVisit(draft, () => api.beginQaCompletionReport(...scope), isCurrent).catch(error => { if (isCurrent()) state.error = error.message })
})
onBeforeUnmount(() => { active = false; actions?.dispose() })
const completed = computed(() => state.status === COMPLETION_REPORT_STATE.COMPLETED)
const rowLabels = computed(() => completionReportLabels(state.report, state.source))
const readOnly = computed(() => !!data.value?.readOnly || completed.value)
const list = computed(() => ({ path: '/qa/reports', query: { code: String(identity.code), batch: String(identity.batch), submission: identity.submission } }))
const back = computed(() => state.source ? capaReportTarget(state.source.source, route.query, window.history.state) : list.value)
const fromDashboard = computed(() => reportFromDashboard(identity, window.history.state))
const dashboard = computed(() => reportDashboardTarget(identity, QA_FOCUS_STAGE.COMPLETE, route.query, { key: state.key, revision: state.revision }))
const entryBack = computed(() => reportBackLink(identity, QA_FOCUS_STAGE.COMPLETE, window.history.state, { label: '보고서 관리', to: list.value }, { key: state.key, revision: state.revision }))
const sourceKey = ref(''), sourceSection = ref(1), previewHistory = ref([])
const documents = computed(() => capaResultDocuments(state.source?.source))
const document = computed(() => documents.value.find(item => item.id === sourceKey.value))
const linkedReport = computed(() => {
  const capa = state.source
  return { incident: capa?.source.source.incident, rca: capa?.source.source.report, capa: capa?.report }[sourceKey.value]
})
const linkedStatus = computed(() => sourceKey.value === 'capa' ? CAPA_REPORT_LABEL.COMPLETED : sourceKey.value === 'rca' ? reviewLabel(state.source?.source.source.review) : '읽기 전용')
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
  if (readOnly.value || state.processing) return
  const row = state.report.sections.find(item => item.no === section)?.rows.find(item => item.k === key)
  if (row && canEditReportField(ROLE.QUALITY, 'completion', readOnly.value, policyRowReview(row, section, reportFieldPolicy(state.report, ROLE.QUALITY, 'completion', state.source), fieldReviewScope(state.report, ROLE.QUALITY, 'completion')))) editReportRow(row, value, true)
  state.error = ''; validation.value = null
}
function editCell({ section, table, row, column, value }) {
  const policy = reportFieldPolicy(state.report, ROLE.QUALITY, 'completion', state.source)
  if (state.processing || !canEditReportField(ROLE.QUALITY, 'completion', readOnly.value, policyCellReview(state.report, section, table, row, column, policy, fieldReviewScope(state.report, ROLE.QUALITY, 'completion')))) return
  editTableField(state.report, { section, table, row, column, value })
}
</script>

<template>
  <TopBar :crumbs="[entryBack, { label: 'Batch ' + identity.batch }, { label: '완료보고서' }]"><RouterLink v-if="data && !fromDashboard" class="btn btn-lg" :to="dashboard">수율 대시보드에서 보기</RouterLink></TopBar>
  <div v-if="error || (!loading && !data)" class="body">
    <LoadFail v-if="error" :error="error" @retry="reload" />
    <section v-else class="card qcompletion-state" role="status"><h2>작성 완료된 CAPA 보고서가 없습니다</h2><RouterLink class="btn" :to="back">보고서 관리</RouterLink></section>
  </div>
  <ReportEditor v-else ref="editor" :actor="ROLE.QUALITY" :review-source="state.source" :report="state.report" :row-labels="rowLabels" :table-labels="COMPLETION_LINK_LABELS" :validation-error="validation" :end-actions-section="1" managed :read-only="readOnly" :busy="state.processing" review-type="completion" :status-label="completionReportLabel(state)" @edit-row="editRow" @edit-cell="editCell" @open-document="openDocument($event.id, $event.section)">
    <template #header-actions><button v-if="!readOnly" class="btn" type="button" :disabled="loading || state.processing" @click="actions?.save()">{{ state.processing ? '저장 중' : '임시저장' }}</button><button v-if="!readOnly || completed" class="btn" :class="{ primary: !completed }" type="button" :disabled="loading || state.processing || readOnly" @click="actions?.complete()">작성 완료</button></template>
    <template #feedback><div v-if="state.error && !validation" class="qcompletion-error" role="alert">{{ state.error }}<button class="btn" type="button" :disabled="state.processing" @click="actions?.complete()">다시 시도</button></div></template>
  </ReportEditor>
  <QaCapaPreview v-if="document || linkedReport" :key="sourceKey" :document="document" :report="linkedReport" :report-section="sourceSection" :report-status="linkedStatus" report-notice="" approved-rca @select-report-section="sourceSection = $event" @open-document="openDocument($event.id, $event.section)" @close="closePreview" />
</template>

<style scoped>
.qcompletion-state { padding: var(--space-24); display: grid; justify-items: start; gap: var(--space-16); }
.qcompletion-state h2 { font-size: var(--font-20); }
.qcompletion-error { margin: 0; padding: var(--space-16); color: var(--status-danger-strong); font-size: var(--font-14); line-height: 1.6; overflow-wrap: anywhere; }
</style>
