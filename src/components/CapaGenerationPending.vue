<script setup>
import { defineAsyncComponent, onBeforeUnmount, ref, watch } from 'vue'
import { api } from '../api'
import { auth } from '../auth'
import { createCapaGenerationPoll } from '../capaGenerationPoll'
import LoadFail from './LoadFail.vue'
const AgentOrb = defineAsyncComponent(() => import('./AgentOrb.vue'))
const props = defineProps({ incidentId: { type: Number, required: true } })
const emit = defineEmits(['reload'])
const error = ref(null)
let poll
// 배치·계정이 바뀌면 이전 조회를 취소하고 늦은 응답을 폐기한다.
watch(() => JSON.stringify([props.incidentId, auth.status, auth.user?.personId, auth.user?.role, auth.version(), auth.pending, auth.reloading, auth.recoverable]), () => {
  poll?.dispose(); error.value = null
  if (auth.status !== 'ready' || !auth.user?.personId || auth.pending || auth.reloading || auth.recoverable) return
  poll = createCapaGenerationPoll(signal => api.capaReport(props.incidentId, { signal }), {
    ready: () => emit('reload'), failed: value => { error.value = value },
  })
}, { immediate: true })
function retry() { error.value = null; void poll?.check() }
onBeforeUnmount(() => poll?.dispose())
</script>

<template>
  <section class="capa-generation" aria-live="polite" :aria-busy="!error">
    <LoadFail v-if="error" plain :error="error" @retry="retry" />
    <template v-else>
      <div class="capa-generation-heading"><span class="capa-generation-orb"><AgentOrb :size="64" state="solving" /></span><h4>CAPA Agent가 분석하는 중</h4></div>
      <div class="capa-generation-status" role="status"><span class="capa-generation-dot" aria-hidden="true"></span>CAPA 조치 계획을 작성하고 있습니다</div>
    </template>
  </section>
</template>

<style scoped>
.capa-generation { display: grid; align-content: start; gap: var(--space-24); min-height: 180px; padding: var(--space-20); border: 1px solid var(--border-line); border-radius: var(--radius-16); background: var(--surface-card); color: var(--text-secondary); }
.capa-generation-heading { display: flex; align-items: center; gap: var(--space-16); min-width: 0; }
.capa-generation-orb { flex: none; width: 64px; height: 64px; }
.capa-generation h4 { margin: 0; font-size: var(--font-18); font-weight: 500; line-height: 1.5; word-break: keep-all; }
.capa-generation-status { display: flex; align-items: center; gap: var(--space-12); padding-left: var(--space-12); font-size: var(--font-14); line-height: 1.6; color: var(--action-primary-pressed); }
.capa-generation-dot { flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--action-primary); box-shadow: 0 0 0 4px var(--action-primary-tint); }
</style>
