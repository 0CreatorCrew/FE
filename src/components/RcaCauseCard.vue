<script setup>
import RcaCauseBadge from './RcaCauseBadge.vue'
import { computed } from 'vue'
const props = defineProps({ candidate: { type: Object, required: true }, top: Boolean, selectable: Boolean, selected: String, comparison: Object })
defineEmits(['select'])
const k = computed(() => props.candidate)
</script>
<template>
      <component :is="selectable ? 'button' : 'article'" class="rp-cause" :class="{ open: k.open }" :type="selectable ? 'button' : undefined" :aria-pressed="selectable ? selected === k.id : undefined" @click="selectable && $emit('select', selected === k.id ? '' : k.id)">
        <RcaCauseBadge :label="k.id" :muted="!!k.open" />
        <div class="rp-tx"><b>{{ k.name }}<em v-if="k.stage">{{ k.stage }}</em><em v-if="top" class="rp-top-cause">가장 유력</em></b><small class="num">{{ k.sub }}</small><small v-if="comparison?.causes?.some(c => c.id === k.id)" class="rp-similar-cause">유사 사례 · {{ k.name }}<br />{{ comparison.causes.find(c => c.id === k.id).text }}</small></div>
        <p v-if="k.value != null || k.unit" class="rp-val"><strong class="num">{{ k.value }}</strong><span>{{ k.unit }}</span></p>
      </component>
</template>
<style scoped>
.rp-cause[aria-pressed] { font: inherit; text-align: left; cursor: pointer; }
/* 채택된 원인(open이 아닌 것)은 옅은 파란 바탕과 파란 테두리로 강조한다. 지금 눌러서 보는 원인은 바깥 고리만 두른다 */
.rp-cause.rp-cause:not(.open) { border-color: var(--action-primary); background: var(--action-primary-tint); }
.rp-cause[aria-pressed]:hover { outline: 2px solid color-mix(in srgb, var(--action-primary) 40%, transparent); outline-offset: 2px; }
.rp-cause[aria-pressed='true'], .rp-cause[aria-pressed]:focus-visible { outline: 2px solid var(--action-primary); outline-offset: 2px; }
.rp-cause { display: flex; align-items: center; gap: 12px; min-height: 80px; padding: 12px 20px 12px 14px; border-radius: 12px; background: #fff; border: 1px solid rgba(25, 31, 40, 0.08); }
.rp-tx { display: grid; gap: 6px; min-width: 0; }
.rp-tx b { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 7px; font-size: 16px; font-weight: 700; color: #191f28; }
.rp-tx small { font-size: 13px; line-height: 18px; color: #6b7684; }
.rp-tx em { font-style: normal; font-size: 14px; font-weight: 500; height: 24px; padding: 0 9px; border-radius: 12px; display: inline-flex; align-items: center; background: #eef1f6; color: #4e5968; }
/* 서버가 매긴 우선순위가 가장 앞선 후보 */
.rp-tx em.rp-top-cause { background: var(--action-primary-tint); color: var(--action-primary-pressed); font-weight: 600; }
.rp-val { margin: 0 0 0 auto; display: flex; align-items: baseline; gap: 10px; white-space: nowrap; }
.rp-val strong { font-size: 30px; font-weight: 300; line-height: 1.15; letter-spacing: -0.02em; color: #191f28; }
.rp-val span { font-size: 13px; color: #6b7684; }
.rp-similar-cause { padding: var(--space-8); border-radius: var(--radius-8); background: var(--surface-muted); font-size: var(--font-12); color: var(--text-secondary); }
</style>
