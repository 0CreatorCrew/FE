<script setup>
// 결과 화면이 없는 완료 배치의 분석 기록. RCA Agent가 한 일을 접었다 펴는 줄 하나.
import { defineAsyncComponent, ref } from 'vue'

// 구슬은 그릴 때 받는다(엔진이 따로 떨어진 묶음이다). 받는 동안에도 자리는 잡아 둔다
const AgentOrb = defineAsyncComponent(() => import('./AgentOrb.vue'))

const props = defineProps({ run: { type: Object, required: true }, title: { type: String, default: '' }, initiallyOpen: { type: Boolean, default: true } })
const open = ref(props.initiallyOpen)
</script>

<template>
  <section class="rthread" aria-label="분석 기록">
    <span class="rthread-mark" aria-hidden="true"><AgentOrb :size="32" still /></span>
    <div class="rthread-body">
      <button type="button" class="rthread-toggle" :aria-expanded="open" @click="open = !open">
        <span v-if="title">{{ title }}</span><span v-else>RCA Agent가 {{ run.took }}초 동안 분석함</span><time v-if="run.at" class="num">{{ run.at }}</time>
        <svg :class="{ 'rthread-turn': open }" width="12" height="8" viewBox="0 0 14 9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 1.5l5.5 5.5 5.5-5.5" /></svg>
      </button>
      <slot v-if="open"><ol class="rthread-steps"><li v-for="(line, i) in run.log" :key="i">{{ line }}</li></ol></slot>
    </div>
  </section>
</template>

<style scoped>
.rthread { display: grid; grid-template-columns: 32px minmax(0, 1fr); gap: var(--space-12); align-items: start; }
.rthread-mark { width: 32px; height: 32px; display: grid; place-items: center; }
.rthread-body { display: grid; gap: var(--space-12); min-width: 0; }
.rthread-toggle { justify-self: start; display: inline-flex; flex-wrap: wrap; align-items: center; gap: var(--space-8); min-height: 32px; padding: 0; border: 0; background: none; font: inherit; font-size: var(--font-15); color: var(--text-sub-strong); cursor: pointer; text-align: left; overflow-wrap: anywhere; }
.rthread-toggle time { font-size: var(--font-13); }
.rthread-toggle:hover { color: var(--text-primary); }
.rthread-toggle:focus-visible { outline: 2px solid var(--action-primary); outline-offset: 2px; border-radius: var(--radius-8); }
.rthread-toggle svg { transition: transform 0.2s var(--ease-out); }
.rthread-turn { transform: rotate(180deg); }
.rthread-steps { margin: 0; padding: 0 0 0 var(--space-16); list-style: none; display: grid; gap: var(--space-8); border-left: 2px solid var(--border-line); font-size: var(--font-14); color: var(--text-sub-strong); }
@media (prefers-reduced-motion: reduce) { .rthread-toggle svg { transition: none; } }
</style>
