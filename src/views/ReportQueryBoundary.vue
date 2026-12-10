<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { auth } from '../auth'
import { ROLE } from '../role'
import { reportQueryReference, reportQueryBack } from '../reportQueryNavigation'
import TopBar from '../components/TopBar.vue'
import ServerRcaReport from './ServerRcaReport.vue'
import { REAL_RCA_REPORT } from '../rcaReportConfig'

const route = useRoute()
const reference = computed(() => reportQueryReference(window.history.state?.reportQueryTarget, auth.user?.personId, route.params))
const back = computed(() => reportQueryBack(reference.value, auth.user?.role === ROLE.QUALITY))
</script>

<template>
  <ServerRcaReport v-if="REAL_RCA_REPORT && route.params.kind === 'rca'" />
  <template v-else>
  <TopBar :crumbs="[{ label: '보고서 관리', to: back }]" />
  <section class="card reportboundary-card" aria-labelledby="reportboundary-title">
    <h1 id="reportboundary-title">보고서 내용을 아직 불러올 수 없습니다</h1>
    <p v-if="reference">{{ reference.incidentNo }}<template v-if="reference.documentNo"> / {{ reference.documentNo }}</template></p>
    <RouterLink class="btn primary" :to="back">보고서 목록으로</RouterLink>
  </section>
  </template>
</template>

<style scoped>
.reportboundary-card { margin: var(--space-24); padding: var(--space-24); display: grid; justify-items: start; gap: var(--space-16); border-radius: var(--radius-24); }
.reportboundary-card h1 { color: var(--text-primary); font-size: var(--font-20); }
.reportboundary-card p { color: var(--text-secondary); font-size: var(--font-14); }
</style>
