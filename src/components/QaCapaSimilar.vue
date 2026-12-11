<script setup>
import { computed } from 'vue'
const props = defineProps({ data: { type: Object, required: true }, selected: [Number, String], batch: [String, Number], collapsed: Boolean })
defineEmits(['collapse'])
const item = computed(() => props.data.cases.find(c => c.no === props.selected))
</script>

<template>
  <section class="ccsimilar">
    <button class="ccsimilar-title" type="button" :aria-expanded="!collapsed" @click="$emit('collapse', !collapsed)">유사 사례 비교 · Batch {{ batch }} / {{ item?.label ?? ('Batch ' + selected) }}</button>
    <template v-if="!collapsed"><template v-if="item?.causes"><dl><div v-for="cause in item.causes" :key="cause.id"><dt>{{ cause.id }} {{ cause.title }}</dt><dd>{{ cause.text }}</dd></div><div v-for="(action, kind) in item.actions" :key="kind"><dt>{{ kind }} · 유사 사례 조치</dt><dd>{{ action }}</dd></div><template v-if="item.actionRows"><div v-for="action in item.actionRows" :key="action.id"><dt>{{ action.type }} {{ action.id }} / {{ action.cause }}</dt><dd>{{ action.content }}<br>적용 범위: {{ action.scope }}<br>도출 이유: {{ action.reason ?? '기록 없음' }}</dd></div></template></dl></template><p v-else>선택한 유사 사례의 연결된 비교 자료가 없습니다.</p></template>
  </section>
</template>

<style scoped>
.ccsimilar { border: 1px solid var(--border-line); border-radius: var(--radius-14); background: var(--surface-card); overflow: hidden; }
.ccsimilar-title { width: 100%; padding: var(--space-16); border: 0; background: var(--surface-muted); color: var(--text-primary); font: inherit; text-align: left; font-size: var(--font-14); }
.ccsimilar dl { margin: 0; padding: var(--space-16); font-size: var(--font-14); }
.ccsimilar dl div { display: grid; grid-template-columns: 160px 1fr; gap: var(--space-16); padding: var(--space-12) 0; border-bottom: 1px solid var(--border-line); }
.ccsimilar dt { color: var(--text-secondary); }
.ccsimilar dd { margin: 0; }
.ccsimilar p { padding: var(--space-16); font-size: var(--font-14); color: var(--text-secondary); }
</style>
