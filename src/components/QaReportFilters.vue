<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { QA_REPORT_KIND_LABEL } from '../qaReports'
const props = defineProps({ groups: { type: Array, required: true } })
const filters = defineModel({ type: Object, required: true })
const query = defineModel('query', { type: String, default: '' })
const root = ref(null), opened = ref(''), draft = ref([])
const options = computed(() => [
  { key: 'type', label: '발생 유형', values: [...new Set(props.groups.map(row => row.type).filter(Boolean))].map(value => ({ value, label: value })) },
  { key: 'kind', label: '보고서 유형', values: [...new Set(props.groups.flatMap(row => row.documents.map(doc => doc.kind)))].map(value => ({ value, label: QA_REPORT_KIND_LABEL[value] })) },
  { key: 'code', label: '제품', values: [...new Set(props.groups.map(row => String(row.code)))].map(value => ({ value, label: `Code ${value}` })) },
  { key: 'status', label: '상태', values: [...new Set(props.groups.flatMap(row => [row.status, ...row.documents.map(doc => doc.status)]))].map(value => ({ value, label: value })) },
])
function toggle(key) { draft.value = [...filters.value[key]]; opened.value = opened.value === key ? '' : key }
async function close(restore = true) {
  const key = opened.value
  opened.value = ''
  if (restore) { await nextTick(); root.value?.querySelector(`[data-filter-key="${key}"]`)?.focus() }
}
function apply(key) { filters.value = { ...filters.value, [key]: [...draft.value] }; close() }
function outside(event) { if (!root.value?.contains(event.target)) close(false) }
onMounted(() => window.addEventListener('pointerdown', outside))
onBeforeUnmount(() => window.removeEventListener('pointerdown', outside))
</script>

<template>
  <div ref="root" class="qrf" @keydown.esc.stop="close()">
    <button class="btn qrf-trigger" type="button" :aria-pressed="filters.pending" :class="{ 'qrf-active': filters.pending }" @click="filters = { ...filters, pending: !filters.pending }">처리 대기</button>
    <div v-for="option in options" :key="option.key" class="qrf-pick">
      <button class="btn qrf-trigger" type="button" :data-filter-key="option.key" :aria-expanded="opened === option.key" :class="{ 'qrf-active': filters[option.key].length }" @click="toggle(option.key)">{{ option.label }}<span v-if="filters[option.key].length">{{ filters[option.key].length }}개</span><svg width="10" height="6" viewBox="0 0 10 6" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M1 1l4 4 4-4" /></svg></button>
      <fieldset v-if="opened === option.key" class="qrf-menu" :class="{ 'qrf-status': option.key === 'status' }"><legend>{{ option.label }}</legend><label class="qrf-all"><input type="checkbox" :checked="!draft.length" @change="draft = []" />전체</label><div class="qrf-options"><label v-for="item in option.values" :key="item.value"><input v-model="draft" type="checkbox" :value="item.value" />{{ item.label }}</label></div><div class="qrf-actions"><button class="btn small" type="button" @click="draft = []">초기화</button><button class="btn small primary" type="button" @click="apply(option.key)">적용</button></div></fieldset>
    </div>
    <label class="qrf-search"><span class="qrf-hidden">보고서 검색</span><input v-model="query" type="search" placeholder="문서번호, 제품, 배치 검색" /></label>
  </div>
</template>

<style scoped>
.qrf { display: flex; flex-wrap: wrap; gap: var(--space-8); align-items: center; }
.qrf-pick { position: relative; }
.qrf-trigger { gap: var(--space-12); height: var(--btn-h-sm); border-radius: var(--radius-12); font-size: var(--font-13); }
.qrf-trigger.qrf-active { color: var(--action-primary-pressed); box-shadow: inset 0 0 0 1px var(--action-primary); }
.qrf-menu { position: absolute; top: calc(100% + var(--space-8)); left: 0; z-index: 10; width: max-content; min-width: 300px; max-width: calc(100vw - var(--space-24) * 2); margin: 0; padding: var(--space-16); background: var(--surface-card); border: 1px solid var(--border-line); border-radius: var(--radius-14); box-shadow: var(--float); font-size: var(--font-13); }
.qrf-status { left: 0; right: auto; }
.qrf-menu legend { float: left; width: 100%; margin-bottom: var(--space-16); font-weight: 500; }
.qrf-menu label { display: flex; align-items: center; gap: var(--space-8); white-space: nowrap; }
.qrf-all { clear: both; padding-bottom: var(--space-16); border-bottom: 1px solid var(--border-line); }
.qrf-options { display: grid; grid-template-columns: repeat(3, auto); gap: var(--space-16) var(--space-24); padding: var(--space-16) 0; }
.qrf-menu input { accent-color: var(--action-primary); }
.qrf-actions { display: flex; gap: var(--space-12); justify-content: flex-end; padding-top: var(--space-8); }
.qrf-actions .btn { min-width: 96px; }
.qrf-search { margin-left: auto; min-width: 220px; padding: var(--space-8) var(--space-16); background: var(--action-neutral); border-radius: var(--radius-12); }
.qrf-search input { width: 100%; border: 0; background: transparent; font: inherit; font-size: var(--font-13); color: var(--text-primary); }
.qrf-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
@media (max-width: 1100px) { .qrf-status { left: auto; right: 0; } }
@media (max-width: 900px) { .qrf-search { flex-basis: 100%; margin-left: 0; } .qrf-options { grid-template-columns: 1fr; } .qrf-menu { min-width: 240px; } }
</style>
