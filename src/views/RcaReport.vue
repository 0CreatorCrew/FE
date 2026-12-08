<script setup>
import { computed } from 'vue'
import { processReportBackLink, processReportFromDashboard, processDashboardTarget, processReportTarget } from '../processReportNavigation'
import { ROLE } from '../role'
import { useRoute } from 'vue-router'
import { api, useLoad } from '../api'
import TopBar from '../components/TopBar.vue'
import ReportEditor from '../components/ReportEditor.vue'

// 조사 보고서 초안. 공정 엔지니어가 검토해 품질 담당자에게 보낸다.
const route = useRoute()
const batch = Number(route.params.batch)
const { data, loading, error, reload } = useLoad(() => api.rcaReport(batch))
const back = computed(() => processReportBackLink(data.value, window.history.state))
const fromDashboard = computed(() => processReportFromDashboard(data.value, window.history.state))
const dashboard = computed(() => processDashboardTarget(data.value, 'rca', route.query))
const analysis = computed(() => processReportTarget(data.value, '/rca/' + batch, route, window.history.state))
</script>

<template>
  <TopBar :crumbs="[back, { label: 'Batch ' + batch }, { label: 'RCA 보고서' }]">
    <RouterLink v-if="data && !fromDashboard" class="btn btn-lg" :to="dashboard">수율 대시보드에서 보기</RouterLink>
    <RouterLink class="btn btn-lg" :to="analysis">RCA 분석 보기</RouterLink>
  </TopBar>
  <ReportEditor :report="data" :actor="ROLE.PROCESS" review-type="rca" :failed="Boolean(error) || (!loading && !data)" :error="error" @retry="reload" />
</template>
