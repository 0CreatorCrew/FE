<script setup>
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, useLoad } from '../api'
import { capaPath, CAPA_MENU_LABEL } from '../qaCapa'
import { capaCorrectivePoints, capaResultDocuments } from '../qaCapaResult'
import { capaEvaluationBackLink } from '../qaDashboard'
import { createEvaluationActions, EVALUATION_STATE, capaEvaluations, isCapaEvaluationCompleted } from '../qaCapaEvaluation'
import { canWriteCapaReport, capaReportTarget } from '../qaCapaReport'
import { toast } from '../toast'
import TopBar from '../components/TopBar.vue'
import LoadFail from '../components/LoadFail.vue'
import Sk from '../components/Sk.vue'
import QaCapaPreview from '../components/QaCapaPreview.vue'
import QaCapaYieldComparison from '../components/QaCapaYieldComparison.vue'
import QaCapaMetricComparison from '../components/QaCapaMetricComparison.vue'
import QaCapaEvaluationForm from '../components/QaCapaEvaluationForm.vue'
import { qaViewKey } from '../qaReportNavigation'

const route = useRoute(), router = useRouter()
const { data, loading, error, reload } = useLoad(async () => {
  const record = await api.qaCapaResult(route.params, route.params.runId)
  return record ? { ...record, evaluation: await api.qaCapaEvaluation(record.identity, record.runId, record.actionResult.id) } : null
})
const evaluation = reactive({ summary: '', opinion: '', opinionEdited: false, decision: null, status: EVALUATION_STATE.DRAFT, revision: 0, processing: false, generating: false, error: '' })
let actions = null
watch(data, record => {
  if (!record || actions) return
  Object.assign(evaluation, record.evaluation)
  const scope = [record.identity, record.runId, record.actionResult.id], viewKey = qaViewKey(route)
  actions = createEvaluationActions(evaluation, form => api.saveQaCapaEvaluation(...scope, form), form => api.completeQaCapaEvaluation(...scope, form), () => api.generateQaCapaEvaluation(...scope), (kind, message) => toast.show(kind, message), {
    isCurrent: () => qaViewKey(route) === viewKey && data.value === record,
    onCompleted: saved => {
      const source = { ...record, evaluation: saved }
      if (!canWriteCapaReport(source)) throw new Error('보고서에 연결된 완료 평가와 실행 결과를 확인해 주세요')
      return router.push(capaReportTarget(source, route.query, window.history.state))
    },
  })
})
onBeforeUnmount(() => actions?.dispose())
const completed = computed(() => isCapaEvaluationCompleted(data.value))
watch(completed, done => {
  if (done) Object.assign(evaluation, capaEvaluations.get(data.value) ?? data.value.evaluation)
})
const busy = computed(() => loading.value || !!error.value || !data.value || !actions || evaluation.processing || evaluation.generating || completed.value)
const correctivePoints = computed(() => capaCorrectivePoints(data.value))
const comparison = computed(() => data.value?.actionResult.comparison)
const documents = computed(() => comparison.value ? capaResultDocuments(data.value) : [])
const previewKey = ref(null)
const preview = computed(() => documents.value.find(document => document.id === previewKey.value))
const report = computed(() => previewKey.value === 'rca' ? data.value?.source?.report : null)
const plan = computed(() => ({ path: capaPath(route.params), query: route.query }))
const back = computed(() => capaEvaluationBackLink(data.value?.identity ?? route.params, route.query, window.history.state))
function editOpinion(value) { evaluation.opinion = value; evaluation.opinionEdited = true; evaluation.error = '' }
function editDecision(value) { evaluation.decision = value; evaluation.error = '' }
async function openDocument(key, section) {
  await router.replace({ query: { ...route.query, capaDocSection: section?.toString() } })
  previewKey.value = key
}
</script>

<template>
  <TopBar :crumbs="[back, { label: 'Batch ' + route.params.batch }]"><template v-if="!completed"><button class="btn" type="button" :disabled="busy" @click="actions?.save()">{{ evaluation.processing ? '저장 중' : '임시저장' }}</button><button class="btn primary" type="button" :disabled="busy" @click="actions?.complete()">유효성 평가 완료</button></template></TopBar>
  <div class="body qceval-body">
    <LoadFail v-if="error" @retry="reload" />
    <div v-else-if="loading" class="qceval-loading" aria-label="조치 결과 불러오는 중"><div class="qceval-main"><Sk h="290px" /><Sk h="290px" /></div><div class="qceval-metrics"><Sk v-for="i in 4" :key="i" h="180px" /></div><Sk h="300px" /></div>
    <section v-else-if="!data" class="card qceval-empty" role="status"><h2>조치 결과 자료가 없습니다</h2><p>해당 사건과 CAPA 실행의 완료 결과를 확인해 주세요.</p><RouterLink class="btn" :to="plan">{{ CAPA_MENU_LABEL }}로 돌아가기</RouterLink></section>
    <template v-else>
      <div class="qceval-main">
        <QaCapaYieldComparison v-if="comparison" :comparison="comparison" />
        <section v-else class="card qceval-empty"><h2>조치 전후 타정 수율</h2><p>연결된 비교 기록이 없습니다.</p></section>
        <section class="card qceval-actions"><h2>적용한 시정조치</h2><div class="qceval-action-body"><ul><li v-for="point in correctivePoints" :key="point.key">{{ point.text }}</li></ul><button v-if="comparison" class="btn qceval-record-button" type="button" @click="openDocument('records')"><span>조치 이행 기록 보기</span><svg width="6" height="10" viewBox="0 0 6 10" fill="none" aria-hidden="true"><path d="m1 1 4 4-4 4" stroke="currentColor" stroke-width="1.5" /></svg></button></div></section>
      </div>
      <div v-if="comparison" class="qceval-metrics">
        <QaCapaMetricComparison v-for="metric in comparison.metrics" :key="metric.id + metric.causeId" :metric="metric" :comparison="comparison" />
        <section class="card qceval-evidence"><h3>근거 자료</h3><button v-for="document in comparison.evidence" :key="document.id" class="btn small qceval-evidence-button" type="button" @click="openDocument(document.id)"><span>{{ document.label }}</span><svg width="6" height="10" viewBox="0 0 6 10" fill="none" aria-hidden="true"><path d="m1 1 4 4-4 4" stroke="currentColor" stroke-width="1.5" /></svg></button></section>
      </div>
      <QaCapaEvaluationForm :state="evaluation" @edit-opinion="editOpinion" @edit-decision="editDecision" @regenerate="actions?.regenerate()" />
      <QaCapaPreview v-if="preview || report" :document="preview" :report="report" :subtitle="preview?.subtitle" :compact="!!preview" approved-rca @open-document="openDocument($event.id, $event.section)" @close="previewKey = null" />
    </template>
  </div>
</template>

<style scoped>
.qceval-body { gap: var(--space-12); }
.qceval-main { display: grid; grid-template-columns: minmax(0, 1.91fr) minmax(0, 1fr); gap: var(--space-12); align-items: stretch; }
.qceval-empty { min-width: 0; padding: var(--space-16) var(--space-20); border-radius: var(--radius-14); display: flex; flex-direction: column; gap: var(--space-20); }
.qceval-actions h2, .qceval-empty h2 { margin: 0; font-size: var(--font-18); line-height: 1.4; font-weight: 700; }
.qceval-actions { min-width: 0; padding: var(--space-16) var(--space-20); border-radius: var(--radius-14); display: flex; flex-direction: column; gap: var(--space-24); }
.qceval-actions h2 { font-size: var(--font-17); line-height: 1.25; }
.qceval-action-body { flex: 1; display: flex; flex-direction: column; justify-content: space-between; gap: var(--space-24); }
.qceval-action-body ul { margin: 0; padding-left: var(--space-20); display: grid; gap: var(--space-20); }
.qceval-action-body li { padding-left: var(--space-4); font-size: var(--font-14); line-height: 1.25; font-weight: 600; }
.qceval-record-button.btn { flex-shrink: 0; margin-top: auto; width: 100%; height: var(--btn-h-md); padding-inline: var(--space-12); border: 0; border-radius: var(--radius-8); background: color-mix(in srgb, var(--action-primary-tint) 50%, var(--surface-card)); color: var(--action-primary-pressed); font-size: var(--font-13); font-weight: 500; }
.qceval-record-button.btn:hover { background: var(--action-primary-tint); }
.qceval-record-button svg { flex: none; }
.qceval-metrics { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)) minmax(0, 1.13fr); gap: var(--space-12); align-items: stretch; }
.qceval-evidence { min-width: 0; padding: var(--space-16); border-radius: var(--radius-16); display: flex; flex-direction: column; gap: var(--space-8); }
.qceval-evidence h3 { margin: 0 0 var(--space-4); font-size: var(--font-15); font-weight: 700; line-height: 1.5; }
.qceval-evidence-button { width: 100%; justify-content: space-between; font-size: var(--font-12); padding-inline: var(--space-12); }
.qceval-evidence-button svg { color: var(--action-primary); flex: none; }
.qceval-loading { display: grid; gap: var(--space-12); }
.qceval-empty p { margin: 0; color: var(--text-secondary); font-size: var(--font-14); }
@media (max-width: 1100px) { .qceval-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 760px) { .qceval-main, .qceval-metrics { grid-template-columns: 1fr; } }
</style>
