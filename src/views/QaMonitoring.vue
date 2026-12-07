<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Monitoring from './Monitoring.vue'
import QaBatchTimeline from '../components/QaBatchTimeline.vue'
import SimilarPick from '../components/SimilarPick.vue'
import LoadFail from '../components/LoadFail.vue'
import { api, useLoad } from '../api'
import { requestForBatch, monitoringAnalysis, monitoringTarget } from '../qaDashboard'
import { submissionPath } from '../submissions'
import { useQaCapa } from '../useQaCapa'
import { capaIdentity } from '../qaCapa'
import { hasStartedCapa } from '../qaCapaView'

const route = useRoute(), router = useRouter()
const { data, loading, error, reload } = useLoad(api.qaSubmissions)
const request = computed(() => requestForBatch(data.value ?? [], route.query.code, route.query.batch, route.query.submission))
const capa = useQaCapa(request)
const monitoring = ref(null), focusRequest = ref(0)
const capaStarted = computed(() => hasStartedCapa(request.value, capa.state.record))
const analysis = computed(() => monitoringAnalysis(request.value, capa.state.record))
const similar = computed(() => analysis.value?.result.similar)
const selectedSimilar = computed(() => similar.value?.cases.some(c => String(c.no) === route.query.capaSimilar) ? Number(route.query.capaSimilar) : null)
function chooseSimilar(no) { router.replace({ query: { ...route.query, capaSimilar: no == null ? undefined : String(no), capaSimilarShut: undefined } }) }
const incident = computed(() => ({ path: submissionPath(request.value) + '/incident', query: route.query }))
async function showAnalysis() {
  const current = request.value
  if (!current) return
  const showCapa = capaStarted.value
  if (showCapa) window.history.replaceState({ ...window.history.state, qaCapaFocus: capaIdentity(current) }, '')
  if (!(await monitoring.value?.revealBatch(current.report.batch)) || request.value !== current) return
  if (showCapa) { focusRequest.value++; return }
  await nextTick()
  const title = document.getElementById('qa-rca-analysis')
  title?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  title?.focus({ preventScroll: true })
}
watch([data, () => route.query.batch], ([requests, batch], [previousRequests]) => {
  if (!requests || route.query.submission || (!batch && (requests === previousRequests || route.path.endsWith('/history')))) return
  const initial = requests.find((s) => (!route.query.code || String(s.report.code) === route.query.code) && (!route.query.batch || String(s.report.batch) === route.query.batch))
  if (initial) router.replace(monitoringTarget(initial.report, { ...route.query, submission: initial.id }))
})
</script>

<template>
  <Monitoring ref="monitoring" read-only :batch-layout="QaBatchTimeline" :batch-layout-props="{ request, capa, loading, failed: !!error, focusRequest }">
    <template #selection-status>
      <div v-if="error" class="qamon-state"><LoadFail @retry="reload" /></div>
      <p v-else-if="!loading && !data?.length" class="qamon-state" role="status">품질 담당자 검토 요청이 없습니다.</p>
    </template>
    <template #batch-comparison><SimilarPick v-if="similar" :cases="similar.cases" :selected="selectedSimilar" @select="chooseSimilar" /></template>
    <template #batch-actions>
      <RouterLink v-if="request?.incident" class="btn btn-lg" :to="incident">발생 보고서 보기</RouterLink>
      <button class="btn btn-lg" type="button" :disabled="(!capaStarted && (!analysis || capa.state.loading)) || loading || !!error" @click="showAnalysis">{{ capaStarted ? 'CAPA 분석 확인' : 'RCA 분석 확인' }}</button>
    </template>
  </Monitoring>
</template>

<style scoped>
.qamon-state { order: 2; padding: var(--space-24); color: var(--text-sub-strong); }
</style>
