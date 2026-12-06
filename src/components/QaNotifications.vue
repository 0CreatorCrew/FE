<script setup>
import { computed, ref } from 'vue'
import { api, useLoad } from '../api'
import { submissionPath } from '../submissions'
import Sk from './Sk.vue'
import LoadFail from './LoadFail.vue'

const emit = defineEmits(['close'])
const open = ref(false)
const { data, loading, error, reload } = useLoad(api.qaSubmissions)
const count = computed(() => data.value?.length ?? 0)
function close() { open.value = false; emit('close') }
function toggle() { open.value = !open.value }
defineExpose({ count, open, toggle, close })
</script>

<template>
  <div class="qnotify" @keydown.esc="close">
    <aside v-if="open" id="qa-notification-panel" class="qnotify-panel" aria-label="QA 검토 요청">
      <header><h2>RCA 검토 요청</h2><button type="button" class="btn" @click="close">닫기</button></header>
      <Sk v-if="loading" h="64px" />
      <LoadFail v-else-if="error" @retry="reload" />
      <ul v-else-if="count"><li v-for="s in data" :key="s.id"><RouterLink :to="submissionPath(s)" @click="open = false">Code {{ s.report.code }}, Batch {{ s.report.batch }}<small>{{ s.report.docNo }}</small></RouterLink></li></ul>
      <p v-else>검토 요청이 없습니다.</p>
    </aside>
  </div>
</template>

<style scoped>
.qnotify { position: fixed; top: 68px; right: 24px; z-index: 80; }
.qnotify-panel { margin-top: var(--space-12); width: min(380px, calc(100vw - 48px)); max-height: 70vh; overflow-y: auto; padding: var(--space-20); background: var(--surface-card); border: 1px solid var(--border-line); border-radius: var(--radius-16); box-shadow: 0 12px 24px -12px var(--border-control); }
.qnotify-panel header { display: flex; align-items: center; justify-content: space-between; gap: var(--space-12); margin-bottom: var(--space-16); }
.qnotify-panel h2 { font-size: var(--font-16); }
.qnotify-panel ul { list-style: none; padding: 0; margin: 0; }
.qnotify-panel a { display: block; padding: var(--space-12) 0; border-top: 1px solid var(--border-line); color: var(--action-primary-pressed); font-size: var(--font-14); }
.qnotify-panel small { display: block; margin-top: var(--space-4); color: var(--text-secondary); }
</style>
