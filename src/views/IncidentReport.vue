<script setup>
import { useRoute } from 'vue-router'
import { api, useLoad } from '../api'
import TopBar from '../components/TopBar.vue'
import ReportEditor from '../components/ReportEditor.vue'

// 발생 보고서 초안. 공정 엔지니어가 읽고 승인하면 RCA Agent가 돈다.
const batch = Number(useRoute().params.batch)
const { data, loading, error, reload } = useLoad(() => api.incidentReport(batch))
</script>

<template>
  <TopBar :crumbs="[{ label: '보고서 관리', to: '/reports' }, { label: 'Batch ' + batch }, { label: '발생 보고서' }]">
    <RouterLink class="btn btn-lg" :to="'/monitoring?batch=' + batch">수율 대시보드에서 보기</RouterLink>
  </TopBar>
  <ReportEditor :report="data" :loading="loading" :failed="Boolean(error) || (!loading && !data)" @retry="reload" />
</template>
