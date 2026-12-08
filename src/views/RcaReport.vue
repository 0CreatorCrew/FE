<script setup>
import { computed } from 'vue'
import { processRcaBackLink, processRcaAnalysisTarget } from '../processRcaNavigation'
import { useRoute } from 'vue-router'
import { api, useLoad } from '../api'
import TopBar from '../components/TopBar.vue'
import ReportEditor from '../components/ReportEditor.vue'

// 조사 보고서 초안. 공정 엔지니어가 검토해 품질 담당자에게 보낸다.
const route = useRoute()
const batch = Number(route.params.batch)
const { data, loading, error, reload } = useLoad(() => api.rcaReport(batch))
const back = computed(() => data.value ? processRcaBackLink(data.value, route, window.history.state) : null)
const crumbs = computed(() => back.value ? [back.value, { label: 'Batch ' + batch }, { label: 'RCA 보고서' }] : [{ label: 'RCA 보고서' }])
const analysisTarget = computed(() => data.value ? processRcaAnalysisTarget(data.value, window.history.state) : '/rca/' + batch)
</script>

<template>
  <TopBar :crumbs="crumbs">
    <RouterLink class="btn btn-lg" :to="analysisTarget">RCA 분석 보기</RouterLink>
  </TopBar>
  <ReportEditor :report="data" :failed="Boolean(error) || (!loading && !data)" :error="error" @retry="reload" />
</template>
