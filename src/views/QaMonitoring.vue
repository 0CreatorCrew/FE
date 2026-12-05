<script setup>
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Monitoring from './Monitoring.vue'
import QaBatchTimeline from '../components/QaBatchTimeline.vue'
import SimilarPick from '../components/SimilarPick.vue'
import LoadFail from '../components/LoadFail.vue'
import { api, useLoad } from '../api'
import { requestForBatch, linkedAnalysis, monitoringTarget } from '../qaDashboard'
import { submissionPath } from '../submissions'

const route = useRoute(), router = useRouter()
const { data, loading, error, reload } = useLoad(api.qaSubmissions)
const request = computed(() => requestForBatch(data.value ?? [], route.query.code, route.query.batch, route.query.submission))
const analysis = computed(() => linkedAnalysis(request.value))
const incident = computed(() => ({ path: submissionPath(request.value) + '/incident', query: route.query }))
function showAnalysis() {
  const title = document.getElementById('qa-rca-analysis')
  title?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  title?.focus({ preventScroll: true })
}
watch(data, (requests) => {
  if (!requests || route.query.batch || route.path.endsWith('/history')) return
  const initial = requests.find((s) => !route.query.code || String(s.report.code) === route.query.code)
  if (initial) router.replace(monitoringTarget(initial.report, { ...route.query, submission: initial.id }))
})
</script>

<template>
  <Monitoring read-only :batch-layout="QaBatchTimeline" :batch-layout-props="{ request, loading, failed: !!error }">
    <template #selection-status>
      <div v-if="error" class="qamon-state"><LoadFail @retry="reload" /></div>
      <p v-else-if="!loading && !data?.length" class="qamon-state" role="status">품질 담당자 검토 요청이 없습니다.</p>
    </template>
    <template #batch-comparison><SimilarPick v-if="analysis?.result.similar" :cases="analysis.result.similar.cases" /></template>
    <template #batch-actions>
      <RouterLink v-if="request?.incident" class="btn btn-lg" :to="incident">발생 보고서 보기</RouterLink>
      <button class="btn btn-lg" type="button" :disabled="!analysis || loading || !!error" @click="showAnalysis">RCA 분석 확인</button>
    </template>
  </Monitoring>
</template>

<style scoped>
.qamon-state { order: 2; padding: var(--space-24); color: var(--text-sub-strong); }
</style>
