<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { completedReportSource, canWriteCapaReport, capaReportTarget, capaReports, CAPA_REPORT_STATE } from '../qaCapaReport'
import { capaDetailTarget } from '../qaDashboard'

const props = defineProps({ record: Object })
const route = useRoute()
const source = computed(() => completedReportSource(props.record))
const eligible = computed(() => canWriteCapaReport(source.value))
const saved = computed(() => eligible.value ? capaReports.get(source.value) ?? props.record.capaReport : null)
const label = computed(() => saved.value?.status === CAPA_REPORT_STATE.COMPLETED ? 'CAPA 보고서 보기' : saved.value?.revision ? 'CAPA 보고서 이어쓰기' : 'CAPA 보고서 작성')
const target = computed(() => {
  if (!eligible.value) return null
  const request = { report: source.value.identity, id: source.value.identity.submission }
  const state = capaDetailTarget(request, route).state ?? window.history.state
  return capaReportTarget(source.value, route.query, state)
})
</script>

<template>
  <RouterLink v-if="target" class="btn primary" :to="target" :title="record?.capaReportError">{{ label }}</RouterLink>
</template>
