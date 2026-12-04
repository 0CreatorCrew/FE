<script setup>
import { useRoute } from 'vue-router'
import { api, useLoad } from '../api'
import TopBar from '../components/TopBar.vue'
import ReportEditor from '../components/ReportEditor.vue'

// 조사 보고서 초안. 공정 엔지니어가 검토해 품질 담당자에게 보낸다.
const batch = Number(useRoute().params.batch)
const { data, loading, error, reload } = useLoad(() => api.rcaReport(batch))
</script>

<template>
  <TopBar :crumbs="[{ label: '보고서 관리', to: '/reports' }, { label: 'Batch ' + batch }, { label: '조사 보고서' }]">
    <RouterLink class="btn btn-lg" :to="'/rca/' + batch">RCA 분석 보기</RouterLink>
  </TopBar>
  <ReportEditor :report="data" :loading="loading" :failed="Boolean(error) || (!loading && !data)" @retry="reload" />
</template>
