<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { qaReportProgress, completionReportButton, completionReportTarget } from '../qaCompletionReport'
import { capaDetailTarget, sameCapaCase } from '../qaDashboard'

const props = defineProps({ record: Object, request: Object, loading: Boolean })
const route = useRoute()
const progress = computed(() => qaReportProgress(sameCapaCase(props.request, props.record) ? props.record : null))
const button = computed(() => completionReportButton(progress.value))
const target = computed(() => {
  if (!progress.value.writable) return null
  const source = progress.value.capaReport
  const identity = source.source.identity, request = { report: identity, id: identity.submission }
  const state = capaDetailTarget(request, route, window.history.state).state ?? window.history.state
  return completionReportTarget(source, route.query, state)
})
</script>

<template>
  <RouterLink v-if="target && !loading" class="btn btn-lg" :class="{ primary: button.primary }" :to="target">{{ button.label }}</RouterLink>
</template>
