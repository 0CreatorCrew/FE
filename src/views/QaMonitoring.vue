<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Monitoring from './Monitoring.vue'
import QaBatchTimeline from '../components/QaBatchTimeline.vue'
import SimilarPick from '../components/SimilarPick.vue'
import LoadFail from '../components/LoadFail.vue'
import { REAL_YIELD } from '../yieldConfig'
import { api, useLoad } from '../api'
import { requestForBatch, monitoringAnalysis, monitoringTarget, sameCapaCase } from '../qaDashboard'
import { qaReportProgress } from '../qaCompletionReport'
import { monitoringResultContext, monitoringCaseRequest } from '../qaMonitoring'
import { submissionPath } from '../submissions'
import { useQaCapa } from '../useQaCapa'
import { capaIdentity, QA_FOCUS_STAGE } from '../qaCapa'
import { hasStartedCapa } from '../qaCapaView'
import { reportEntryState } from '../qaReportNavigation'

const route = useRoute(), router = useRouter()
const { data, loading, error, reload } = useLoad(() => REAL_YIELD ? Promise.resolve(null) : api.qaSubmissions())
const request = computed(() => requestForBatch(data.value ?? [], route.query.code, route.query.batch, route.query.submission))
const monitoringRequest = computed(() => request.value ?? monitoringCaseRequest(data.value ?? [], route.query))
const capa = useQaCapa(monitoringRequest)
// 후속 배치의 그래프는 사건 결과를 이어 읽어도 업무 단계에는 원 사건의 CAPA를 그리지 않는다.
const selectedCapaState = computed(() => request.value && request.value === monitoringRequest.value ? capa.state : { record: null, loading: false, processing: false, error: '' })
const selectedCapa = { get state() { return selectedCapaState.value }, perform: action => request.value && capa.perform(action), load: () => request.value && capa.load() }
const monitoring = ref(null), focusRequest = ref(0)
const capaStarted = computed(() => hasStartedCapa(request.value, capa.state.record))
const reportProgress = computed(() => qaReportProgress(sameCapaCase(request.value, capa.state.record) ? capa.state.record : null))
const monitoringContext = computed(() => monitoringResultContext(monitoringRequest.value, capa.state.record, route.query))
const analysis = computed(() => monitoringAnalysis(request.value, capa.state.record))
const similar = computed(() => analysis.value?.result.similar)
const selectedSimilar = computed(() => similar.value?.cases.some(c => String(c.no) === route.query.capaSimilar) ? Number(route.query.capaSimilar) : null)
function chooseSimilar(no) { router.replace({ query: { ...route.query, capaSimilar: no == null ? undefined : String(no), capaSimilarShut: undefined } }) }
const incident = computed(() => ({ path: submissionPath(request.value) + '/incident', query: route.query, state: reportEntryState(capaIdentity(request.value), route) }))
async function showAnalysis() {
  const current = request.value
  if (!current) return
  const showCapa = capaStarted.value
  if (showCapa) window.history.replaceState({ ...window.history.state, qaCapaFocus: capaIdentity(current), qaCapaFocusStage: QA_FOCUS_STAGE.CAPA, qaCapaFocusReport: null }, '')
  if (!(await monitoring.value?.revealBatch(current.report.batch)) || request.value !== current) return
  if (showCapa) { focusRequest.value++; return }
  await nextTick()
  const title = document.getElementById('qa-rca-analysis')
  title?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  title?.focus({ preventScroll: true })
}
watch([data, () => route.query.batch], ([requests, batch], [previousRequests]) => {
  if (REAL_YIELD || !requests || route.query.submission || (!batch && (requests === previousRequests || route.path.endsWith('/history')))) return
  const initial = requests.find((s) => (!route.query.code || String(s.report.code) === route.query.code) && (!route.query.batch || String(s.report.batch) === route.query.batch))
  if (initial) router.replace(monitoringTarget(initial.report, { ...route.query, submission: initial.id }))
})
</script>

<template>
  <Monitoring ref="monitoring" read-only :monitoring-context="monitoringContext" :batch-layout="QaBatchTimeline" :batch-layout-props="{ request, capa: selectedCapa, loading, failed: !!error, focusRequest }">
    <template #selection-status>
      <div v-if="error" class="qamon-state"><LoadFail plain :error="error" @retry="reload" /></div>
      <p v-else-if="!loading && data === null" class="qamon-state" role="status">연결된 품질 담당자 검토 기록이 없습니다.</p>
      <p v-else-if="!loading && data && !data.length" class="qamon-state" role="status">품질 담당자 검토 요청이 없습니다.</p>
    </template>
    <template #batch-comparison><SimilarPick v-if="similar" :cases="similar.cases" :selected="selectedSimilar" @select="chooseSimilar" /></template>
    <template #batch-actions="{ detail, incidentReportTo }">
      <RouterLink v-if="incidentReportTo" class="btn btn-lg" :to="incidentReportTo">발생 보고서 보기</RouterLink>
      <RouterLink v-else-if="request?.incident" class="btn btn-lg" :to="incident">발생 보고서 보기</RouterLink>
      <button v-if="!request && detail.actions && !incidentReportTo" class="btn btn-lg" type="button" disabled title="연결된 발생 보고서 경로가 없습니다.">발생 보고서 보기</button>
      <button v-if="!request && detail.actions" class="btn btn-lg" type="button" disabled title="연결된 RCA 분석 자료가 없습니다.">RCA 분석 확인</button>
      <button v-if="request && !reportProgress.completed" class="btn btn-lg" type="button" :disabled="(!capaStarted && (!analysis || capa.state.loading)) || loading || !!error" @click="showAnalysis">{{ capaStarted ? 'CAPA 분석 확인' : 'RCA 분석 확인' }}</button>
    </template>
  </Monitoring>
</template>

<style scoped>
.qamon-state { order: 2; padding: var(--space-24); color: var(--text-sub-strong); }
</style>
