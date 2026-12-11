<script setup>
import { computed } from 'vue'
import { timelineStageView } from '../batchTimeline'
import currentIcon from '../assets/qa-stage-current.svg'
import doneIcon from '../assets/qa-stage-done.svg'
import waitIcon from '../assets/qa-stage-wait.svg'

const props = defineProps({ stages: { type: Array, default: () => [] }, standalone: Boolean, standaloneLabel: { type: String, default: '정상' }, contentAttrs: { type: Object, default: () => ({}) } })
const items = computed(() => props.standalone ? [{ id: 'normal', label: props.standaloneLabel, state: null, status: null }] : props.stages.map(timelineStageView))
</script>

<template>
  <div class="btimeline">
    <section v-for="stage in items" :key="stage.id" class="btimeline-stage" :class="[stage.state, { 'btimeline-standalone': standalone }]" :aria-current="stage.state === 'current' ? 'step' : undefined">
      <div class="btimeline-track">
        <span v-if="!standalone" class="btimeline-mark" aria-hidden="true">
          <img v-if="stage.state === 'current'" class="btimeline-icon" :src="currentIcon" alt="" />
          <template v-else-if="stage.state === 'done'"><img class="btimeline-icon" :src="doneIcon" alt="" /><svg class="btimeline-check" width="10" height="8" viewBox="0 0 10 8"><path d="M1 4l3 3 5-6" fill="none" stroke="currentColor" stroke-width="2" /></svg></template>
          <img v-else class="btimeline-icon" :src="waitIcon" alt="" />
        </span>
        <div class="btimeline-labels"><b>{{ stage.label }}</b><small v-if="stage.status">{{ stage.status }}</small></div>
      </div>
      <div v-bind="contentAttrs[stage.id]" class="btimeline-content"><slot v-if="standalone || stage.state === 'current' || stage.state === 'done'" :stage="stage" /></div>
    </section>
  </div>
</template>

<style scoped>
.btimeline { --btimeline-marker-size: 28px; --btimeline-line: 3px; --btimeline-marker-gap: calc(var(--space-12) / 2); --btimeline-stage-border: 1px; --btimeline-stage-gap: var(--space-12); --btimeline-marker-offset: calc(var(--space-16) + var(--space-12) + var(--btimeline-marker-size) / 2); grid-column: 1 / -1; min-width: 0; isolation: isolate; }
.btimeline-stage { display: grid; grid-template-columns: 124px minmax(0, 1fr); gap: 0; position: relative; padding: var(--space-16); margin-top: var(--btimeline-stage-gap); border: var(--btimeline-stage-border) solid transparent; border-radius: var(--radius-16); background: transparent; }
.btimeline-stage:first-child { margin-top: 0; }
/* 단계 줄은 테두리와 바탕 없이 왼쪽 표시와 잇는 선만 둔다. 지금 단계는 이름과 표시의 색으로 알린다 */
.btimeline-stage.current { border-color: transparent; background: transparent; }
/* 아이콘 아래부터 다음 카드 상단까지만 잇고, 카드 상단과 아이콘 사이는 비운다. */
.btimeline-stage::after { content: ''; position: absolute; left: calc(var(--space-16) + var(--btimeline-marker-size) / 2 - var(--btimeline-line) / 2); top: calc(var(--btimeline-marker-offset) + var(--btimeline-marker-size) / 2); bottom: calc(-1 * var(--btimeline-stage-gap) - var(--btimeline-stage-border)); border-left: var(--btimeline-line) solid var(--border-qa-timeline); z-index: 1; pointer-events: none; }
/* 끝난 단계에서 내려가는 선은 굵은 파랑, 지금 단계부터 아래는 회색 점선 */
.btimeline-stage.done::after { border-left-color: var(--action-primary); }
.btimeline-stage:not(.done)::after { border-left: var(--btimeline-line) dotted var(--border-control); }
.btimeline-stage:last-child::after, .btimeline-standalone::after { display: none; }
.btimeline-standalone .btimeline-labels { padding-left: calc(var(--btimeline-marker-size) + var(--btimeline-marker-gap)); }
.btimeline-track { position: relative; display: flex; gap: var(--btimeline-marker-gap); align-items: flex-start; padding-top: var(--space-12); }
.btimeline-labels { display: grid; flex: 1; align-content: start; gap: calc(var(--space-4) / 2); min-width: 0; padding-right: var(--space-12); }
.btimeline-labels > b { font-size: var(--font-17); font-weight: 600; line-height: normal; white-space: nowrap; }
.btimeline-labels small { display: block; font-size: var(--font-12); font-weight: 500; line-height: normal; white-space: nowrap; color: var(--text-sub-strong); }
.btimeline-stage.current .btimeline-labels > b { font-weight: 700; }
.btimeline-stage.current .btimeline-labels small { color: var(--action-primary-pressed); }
.btimeline-stage.current .btimeline-track { color: var(--action-primary-pressed); }
.btimeline-mark { position: relative; z-index: 2; width: var(--btimeline-marker-size); height: var(--btimeline-marker-size); flex: none; color: var(--text-on-accent); }
.btimeline-icon, .btimeline-check { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); pointer-events: none; }
.btimeline-icon { width: 100%; height: 100%; }
.btimeline-check { transform: translate(-50%, -50%) scale(1.3); }
/* 지금 단계는 표시 둘레에 옅은 파란 테를 둘러 어디까지 왔는지 한눈에 보이게 한다 */
.btimeline-stage.current .btimeline-mark { border-radius: 50%; box-shadow: 0 0 0 var(--space-4) var(--action-primary-tint); }
.btimeline-stage.current .btimeline-mark::after { content: ''; position: absolute; inset: -1px; border: 1px solid var(--action-primary); border-radius: 50%; pointer-events: none; animation: btimeline-current-ring 2.6s var(--ease-out) infinite; }
@keyframes btimeline-current-ring { 0% { transform: scale(0.85); opacity: 0.6; } 85%, 100% { transform: scale(1.6); opacity: 0; } }
.btimeline-content { min-width: 0; border: 1px solid var(--border-line); border-radius: var(--radius-14); background: var(--surface-card); padding: var(--space-20); display: grid; gap: var(--space-24); }
.btimeline-stage.done .btimeline-labels > b { color: var(--text-primary); }
.btimeline-stage.done .btimeline-labels small { color: var(--action-primary-pressed); font-weight: 600; }
.btimeline-stage.current .btimeline-labels > b { color: var(--action-primary-pressed); }
.btimeline-stage.wait { color: var(--text-secondary); }
.btimeline-stage.wait .btimeline-mark { opacity: 0.55; }
.btimeline-stage.wait .btimeline-labels > b { font-weight: 500; }
.btimeline-stage.wait .btimeline-labels small { color: var(--text-secondary); }
.btimeline-stage.wait { padding-block: var(--space-8); --btimeline-marker-offset: calc(var(--space-8) + var(--space-12) + var(--space-4) / 2 + var(--btimeline-marker-size) / 2); }
.btimeline-stage.wait .btimeline-track { padding-top: calc(var(--space-12) + var(--space-4) / 2); }
.btimeline-stage.wait .btimeline-content { min-height: 44px; padding: var(--space-12) var(--space-16); align-content: center; }
@media (max-width: 760px) { .btimeline-stage { grid-template-columns: 1fr; gap: var(--space-16); } .btimeline-content { padding: var(--space-12); margin-left: calc(var(--btimeline-marker-size) + var(--btimeline-marker-gap)); } }
@media (max-width: 1100px) { .btimeline-standalone .btimeline-content :deep(.steps.inpanel) { overflow-x: auto; } .btimeline-standalone .btimeline-content :deep(.step) { flex: none; min-width: max-content; } .btimeline-standalone .btimeline-content :deep(.glance), .btimeline-standalone .btimeline-content :deep(.side2) { min-width: 0; } .btimeline-standalone .btimeline-content :deep(.kv) { grid-template-columns: minmax(0, 1fr); } .btimeline-standalone .btimeline-content :deep(.kv dd) { white-space: normal; overflow-wrap: anywhere; min-width: 0; } }
@media (prefers-reduced-motion: reduce) { .btimeline-stage.current .btimeline-mark::after { animation: none; opacity: 0; } }
</style>
