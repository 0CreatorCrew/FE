<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Sk from './Sk.vue'
import { reportFilterDraft, reportFilterSelection } from '../reportListUi'

const props = defineProps({
  idPrefix: { type: String, required: true }, options: { type: Array, required: true }, values: { type: Object, required: true },
  loading: Boolean, pending: Boolean, pendingLabel: { type: String, required: true }, search: { type: String, required: true },
  searchLabel: { type: String, required: true }, searchMaxLength: { type: Number, default: null },
})
const emit = defineEmits(['apply', 'pending', 'search'])
const root = ref(null), opened = ref(''), draft = ref([])
async function close(restore = false) {
  const key = opened.value
  if (!key) return
  opened.value = ''
  if (restore) { await nextTick(); root.value?.querySelector(`[data-report-filter="${key}"]`)?.focus() }
}
async function toggle(key) {
  if (opened.value === key) { close(); return }
  draft.value = reportFilterDraft(props.values, key); opened.value = key
  await nextTick(); root.value?.querySelector('.rlf-menu input')?.focus()
}
function apply(key, values = draft.value) {
  emit('apply', reportFilterSelection(key, values)); close(true)
}
function pickAll(event) { draft.value = []; event.target.checked = true }
function outside(event) {
  const menu = root.value?.querySelector('.rlf-menu'), trigger = root.value?.querySelector(`[data-report-filter="${opened.value}"]`)
  if (!menu?.contains(event.target) && !trigger?.contains(event.target)) close()
}
watch(() => props.values, () => close())
watch(() => props.loading, () => close())
onMounted(() => { window.addEventListener('pointerdown', outside); window.addEventListener('focusin', outside) })
onBeforeUnmount(() => { window.removeEventListener('pointerdown', outside); window.removeEventListener('focusin', outside) })
</script>

<template>
  <div v-if="loading" class="rlf-filters" aria-hidden="true">
    <Sk w="86px" h="40px" /><Sk v-for="option in options" :key="option.key" w="96px" h="40px" /><Sk class="rlf-search-sk" w="300px" h="40px" />
  </div>
  <div v-else ref="root" class="rlf-filters" @keydown.esc.stop="close(true)">
    <button type="button" class="rlf-trigger" :class="{ 'rlf-active': pending }" :aria-pressed="pending" @click="emit('pending', !pending)">{{ pendingLabel }}</button>
    <div v-for="option in options" :key="option.key" class="rlf-pick">
      <button type="button" class="rlf-trigger" :class="{ 'rlf-selected': values[option.key]?.length }" :data-report-filter="option.key" :aria-expanded="opened === option.key" :aria-controls="idPrefix + '-' + option.key" @click="toggle(option.key)">
        {{ option.label }}<b v-if="values[option.key]?.length" class="num">{{ values[option.key].length }}개</b>
        <svg width="10" height="6" viewBox="0 0 10 6" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M1 1l4 4 4-4" /></svg>
      </button>
      <fieldset v-if="opened === option.key" :id="idPrefix + '-' + option.key" class="rlf-menu">
        <legend>{{ option.label }}</legend>
        <label class="rlf-all"><input type="checkbox" :checked="!draft.length" @change="pickAll" />전체</label>
        <div class="rlf-options" :style="{ '--rlf-columns': option.cols ?? 1 }">
          <label v-for="item in option.values" :key="item.value"><input v-model="draft" type="checkbox" :value="item.value" />{{ item.label }}</label>
        </div>
        <div class="rlf-actions"><button type="button" class="btn" @click="apply(option.key, [])">초기화</button><button type="button" class="btn rlf-apply" @click="apply(option.key)">적용</button></div>
      </fieldset>
    </div>
    <label class="rlf-search">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 0 0 0-13zM15.5 15.5L21 21" /></svg>
      <input :value="search" :maxlength="searchMaxLength" type="search" :placeholder="searchLabel" :aria-label="searchLabel" @input="emit('search', $event.target.value)" />
    </label>
  </div>
</template>

<style scoped>
.rlf-filters { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-12); }
.rlf-filters :deep(.sk) { border-radius: var(--radius-12); }
.rlf-search-sk { margin-left: auto; }
.rlf-trigger { display: inline-flex; align-items: center; gap: var(--space-12); height: var(--btn-h-md); padding: 0 var(--space-16); border: 1px solid var(--border-line); border-radius: var(--radius-12); background: var(--surface-card); font: inherit; font-size: var(--font-16); color: var(--text-primary); cursor: pointer; }
.rlf-trigger:hover { background: var(--surface-muted); }
.rlf-trigger:focus-visible { outline: 2px solid var(--action-primary); outline-offset: 2px; }
.rlf-trigger.rlf-active { border-color: var(--action-primary-pressed); background: var(--action-primary-pressed); color: var(--text-on-accent); font-weight: 500; }
.rlf-selected { border-color: var(--action-primary-pressed); font-weight: 500; }
.rlf-trigger b { color: var(--action-primary-pressed); font-weight: 700; }
.rlf-pick { position: relative; }
.rlf-menu { position: absolute; z-index: 5; top: calc(100% + var(--space-8)); left: 0; width: max-content; max-width: calc(100vw - var(--space-24) * 2); max-height: 60vh; overflow-y: auto; box-sizing: border-box; margin: 0; padding: var(--space-16) var(--space-20); border: 1px solid var(--border-line); border-radius: var(--radius-14); background: var(--surface-card); box-shadow: var(--float); animation: rlf-drop 0.2s var(--ease-out) both; }
@keyframes rlf-drop { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
.rlf-menu legend { float: left; width: 100%; margin: 0 0 var(--space-12); padding: 0; font-weight: 700; }
.rlf-menu label { clear: both; display: flex; align-items: center; gap: var(--space-12); font-size: var(--font-15); white-space: nowrap; cursor: pointer; }
.rlf-menu input { width: var(--space-16); height: var(--space-16); margin: 0; accent-color: var(--action-primary-pressed); }
.rlf-all { padding-bottom: var(--space-12); border-bottom: 1px solid var(--border-line); }
.rlf-options { display: grid; grid-template-columns: repeat(var(--rlf-columns), auto); gap: var(--space-12) var(--space-24); padding: var(--space-16) 0; border-bottom: 1px solid var(--border-line); }
.rlf-actions { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-8); min-width: 220px; padding-top: var(--space-16); }
.btn.rlf-apply { background: var(--action-primary-pressed); color: var(--text-on-accent); }
.btn.rlf-apply:hover { background: var(--action-primary); }
.rlf-search { display: inline-flex; align-items: center; gap: var(--space-12); width: 300px; max-width: 100%; height: var(--btn-h-md); margin-left: auto; padding: 0 var(--space-16); box-sizing: border-box; border: 1px solid var(--border-line); border-radius: var(--radius-12); background: var(--surface-card); color: var(--text-secondary); }
.rlf-search input { flex: 1; min-width: 0; border: 0; background: none; font: inherit; color: var(--text-primary); }
.rlf-search input::placeholder { color: var(--text-secondary); }
.rlf-search:focus-within { outline: 2px solid var(--action-primary); outline-offset: 1px; }
.rlf-trigger:active, .rlf-actions button:active { transform: scale(var(--press-scale)); }
@media (max-width: 900px) { .rlf-search-sk { width: 100% !important; margin-left: 0; } .rlf-search { width: 100%; margin-left: 0; } .rlf-menu { position: fixed; top: 20vh; left: var(--space-24); right: var(--space-24); width: auto; } .rlf-options { grid-template-columns: 1fr; } .rlf-menu label { white-space: normal; } }
@media (prefers-reduced-motion: reduce) { .rlf-menu { animation: none; } .rlf-trigger:active, .rlf-actions button:active { transform: none; } }
</style>
