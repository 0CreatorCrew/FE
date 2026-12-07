<script setup>
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, useLoad } from '../api'
import { capaEvaluationBackLink } from '../qaDashboard'
import { CAPA_REPORT_STATE, CAPA_REPORT_LABEL, createCapaReportActions, reportLabel, restoreCapaReport } from '../qaCapaReport'
import { capaResultDocuments } from '../qaCapaResult'
import { toast } from '../toast'
import TopBar from '../components/TopBar.vue'
import { editReportRow, confirmReportRow } from '../reportReview'
import ReportEditor from '../components/ReportEditor.vue'
import QaCapaPreview from '../components/QaCapaPreview.vue'
import LoadFail from '../components/LoadFail.vue'
import { completionReportTarget } from '../qaCompletionReport'
import { qaViewKey, reportBackLink } from '../qaReportNavigation'
import { QA_FOCUS_STAGE } from '../qaCapa'

const route = useRoute(), router = useRouter(), viewKey = qaViewKey(route)
const identity = { ...route.params }
const scope = [identity, identity.runId, identity.resultId, identity.evaluationRevision]
const { data, loading, error, reload } = useLoad(() => api.qaCapaReport(...scope))
const state = reactive({ report: null, source: null, status: CAPA_REPORT_STATE.DRAFT, revision: 0, processing: false, error: '' })
const editor = ref(null), validation = ref(null)
function showError(error) {
  validation.value = error.section ? { section: error.section, key: error.key, message: error.message } : null
  if (validation.value) void editor.value?.focusRow(error.section, error.key)
}
let actions = null, active = true
const isCurrent = () => active && qaViewKey(route) === viewKey
watch(data, draft => {
  if (!draft || actions || !isCurrent()) return
  Object.assign(state, restoreCapaReport(draft))
  actions = createCapaReportActions(state, (form, complete) => (complete ? api.completeQaCapaReport : api.saveQaCapaReport)(...scope, form),
    (kind, message) => toast.show(kind, message), { isCurrent, onError: showError,
      onCompleted: saved => router.push(completionReportTarget(saved, route.query, window.history.state)),
    })
})
onBeforeUnmount(() => { active = false; actions?.dispose() })
const completed = computed(() => state.status === CAPA_REPORT_STATE.COMPLETED)
const readOnly = computed(() => !!data.value?.readOnly || completed.value)
const back = computed(() => capaEvaluationBackLink(state.source?.identity ?? route.params, route.query, window.history.state))
const list = computed(() => ({ path: '/qa/reports', query: { code: String(route.params.code), batch: String(route.params.batch), submission: route.params.submission } }))
const entryBack = computed(() => reportBackLink(identity, QA_FOCUS_STAGE.CAPA, window.history.state, { label: '보고서 관리', to: list.value }))
const sourceKey = ref('')
const documents = computed(() => capaResultDocuments(state.source))
const document = computed(() => documents.value.find(item => item.id === sourceKey.value))
function openDocument(id, section = 1) {
  if (!documents.value.some(item => item.id === id)) return
  sourceKey.value = id
  router.replace({ query: { ...route.query, capaDocSection: String(section) } })
}
function editRow({ section, key, value }) {
  if (readOnly.value || state.processing) return
  const row = state.report.sections.find(item => item.no === section)?.rows.find(item => item.k === key)
  if (row) editReportRow(row, value)
  state.error = ''; validation.value = null
}
function reviewRow({ section, key, value }) {
  if (readOnly.value || state.processing) return
  const row = state.report.sections.find(item => item.no === section)?.rows.find(item => item.k === key)
  if (row?.v === value) confirmReportRow(row, state.report.id)
}
</script>

<template>
  <TopBar :crumbs="[entryBack, { label: 'Batch ' + route.params.batch }, { label: 'CAPA 보고서' }]" />
  <div v-if="error || (!loading && !data)" class="body">
    <LoadFail v-if="error" @retry="reload" />
    <section v-else class="card qcr-state" role="status"><h2>연결된 완료 평가가 없습니다</h2><p>같은 사건의 유효성 평가를 완료한 뒤 보고서를 작성할 수 있습니다.</p><RouterLink class="btn" :to="back.to">수율 대시보드</RouterLink></section>
  </div>
  <ReportEditor v-else ref="editor" :validation-error="validation" :report="state.report" managed :read-only="readOnly" :busy="state.processing" review-type="capa" :status-label="reportLabel(state)" @edit-row="editRow" @review-row="reviewRow" @open-document="openDocument($event.id, $event.section)">
    <template #header-actions><button v-if="!readOnly" class="btn" type="button" :disabled="loading || state.processing" @click="actions?.save()">{{ state.processing ? '저장 중' : '임시저장' }}</button><button v-if="!readOnly || completed" class="btn" :class="{ primary: !completed }" type="button" :disabled="loading || state.processing || readOnly" @click="actions?.complete()">{{ CAPA_REPORT_LABEL.COMPLETED }}</button></template>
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
