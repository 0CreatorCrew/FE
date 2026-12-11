<script setup>
import { computed, ref, watch } from 'vue'
import RcaCauseBadge from './RcaCauseBadge.vue'
import CapaActionCard from './CapaActionCard.vue'
import chevron from '../assets/qa-capa-chevron.svg'
const props = defineProps({ data: { type: Object, required: true }, selected: [Number, String], batch: [String, Number], collapsed: Boolean, cards: Boolean })
defineEmits(['collapse'])
const item = computed(() => props.data.cases.find(c => c.no === props.selected))
const expanded = ref([])
watch(() => props.selected, () => { expanded.value = [] })
function toggle(id) { expanded.value = expanded.value.includes(id) ? expanded.value.filter(value => value !== id) : [...expanded.value, id] }
const actions = computed(() => Object.entries(item.value?.actions ?? {}).map(([kind, content]) => ({ kind, action: { content, scope: '기록 없음', reason: '기록 없음' } })))
</script>

<template>
  <section v-if="cards" class="ccdetail-section ccsimilar-group" :aria-label="`Batch ${selected} 유사 사례`">
    <template v-if="item?.causes?.length">
      <h3>근본원인 (RCA)</h3>
      <article v-for="cause in item.causes" :key="cause.id" class="ccdetail-box rca-analysis-card">
        <button class="ccdetail-select ccsimilar-cause ccdetail-selected" type="button" :aria-expanded="expanded.includes(cause.id)" @click="toggle(cause.id)">
          <RcaCauseBadge :label="cause.id" /><b>{{ cause.title }}</b><span class="ccdetail-expand"><img :src="chevron" alt="" :class="{ 'ccdetail-open': expanded.includes(cause.id) }" /></span>
        </button>
        <p v-if="expanded.includes(cause.id)" class="ccdetail-description">{{ cause.text || '기록 없음' }}</p>
      </article>
      <h3>CAPA 조치</h3>
      <CapaActionCard v-for="entry in actions" :key="entry.kind" :kind="entry.kind" :action="entry.action" />
      <p v-if="!actions.length" class="ccdetail-empty">연결된 조치 자료 없음</p>
    </template>
    <p v-else class="ccdetail-empty">선택한 유사 사례의 연결된 비교 자료가 없습니다.</p>
  </section>
  <section v-else class="ccsimilar">
    <button class="ccsimilar-title" type="button" :aria-expanded="!collapsed" @click="$emit('collapse', !collapsed)">유사 사례 비교 · Batch {{ batch }} / {{ item?.label ?? ('Batch ' + selected) }}</button>
    <template v-if="!collapsed"><template v-if="item?.causes"><dl><div v-for="cause in item.causes" :key="cause.id"><dt>{{ cause.id }} {{ cause.title }}</dt><dd>{{ cause.text }}</dd></div><div v-for="(action, kind) in item.actions" :key="kind"><dt>{{ kind }} · 유사 사례 조치</dt><dd>{{ action }}</dd></div><template v-if="item.actionRows"><div v-for="action in item.actionRows" :key="action.id"><dt>{{ action.type }} {{ action.id }} / {{ action.cause }}</dt><dd>{{ action.content }}<br>적용 범위: {{ action.scope }}<br>도출 이유: {{ action.reason ?? '기록 없음' }}</dd></div></template></dl></template><p v-else>선택한 유사 사례의 연결된 비교 자료가 없습니다.</p></template>
  </section>
</template>

<style scoped src="../styles/qaCapaDetail.css"></style>

<style scoped>
.ccsimilar-group { padding: var(--space-20); border: 1px solid var(--border-line); border-radius: var(--radius-16); background: var(--surface-muted); }
.ccsimilar-cause { width: 100%; padding: 0 0 0 14px; text-align: left; }
.ccsimilar-cause b { flex: 1; padding-block: var(--space-12); }
.ccsimilar-cause .ccdetail-expand { align-self: stretch; }
.ccsimilar { border: 1px solid var(--border-line); border-radius: var(--radius-14); background: var(--surface-card); overflow: hidden; }
.ccsimilar-title { width: 100%; padding: var(--space-16); border: 0; background: var(--surface-muted); color: var(--text-primary); font: inherit; text-align: left; font-size: var(--font-14); }
.ccsimilar dl { margin: 0; padding: var(--space-16); font-size: var(--font-14); }
.ccsimilar dl div { display: grid; grid-template-columns: 160px 1fr; gap: var(--space-16); padding: var(--space-12) 0; border-bottom: 1px solid var(--border-line); }
.ccsimilar dt { color: var(--text-secondary); }
.ccsimilar dd { margin: 0; }
.ccsimilar p { padding: var(--space-16); font-size: var(--font-14); color: var(--text-secondary); }
</style>
