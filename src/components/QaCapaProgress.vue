<script setup>
import { computed, defineAsyncComponent } from 'vue'
import { capaAnalysisProgress } from '../qaCapaProgress'
import { entranceOnce } from '../entrance'

const AgentOrb = defineAsyncComponent(() => import('./AgentOrb.vue'))
const props = defineProps({ record: { type: Object, required: true }, selected: String, embedded: Boolean })
defineEmits(['select'])
const progress = computed(() => capaAnalysisProgress(props.record))
// 들어오는 움직임과 단계가 끝날 때 스치는 빛은 이번 방문에서 처음일 때만 돈다
const once = entranceOnce('ccprogress:' + (props.record?.runId ?? '') + ':')
const shown = computed(() => progress.value.running ? progress.value.logs.slice(-4) : progress.value.logs)
</script>

<template>
  <div class="ccprogress" :class="{ 'ccprogress-running': progress.running, 'ccprogress-embedded': embedded, 'ccprogress-still': progress.running && !once('in') }">
    <!-- 공정 BatchCase의 구슬, 진행 줄과 같은 표현을 사건별 CAPA 기록에 적용한다. -->
    <div class="ccprogress-think" :class="{ 'ccprogress-think-running': progress.running && !embedded }">
      <div class="ccprogress-title">
        <span class="ccprogress-orb"><AgentOrb :size="32" :state="progress.orb" :still="!progress.running" /></span>
        <span>CAPA Agent가 분석하는 중</span>
      </div>
      <TransitionGroup name="ccprogress-line" tag="ol" class="ccprogress-lines" aria-live="polite">
        <li v-for="line in shown" :key="line.id" class="num">{{ line.text }}</li>
        <li v-if="progress.running" key="now" class="ccprogress-now num">{{ progress.current }}</li>
      </TransitionGroup>
    </div>
    <div v-if="progress.running && progress.causes.length" class="ccprogress-causes">
      <button v-for="cause in progress.causes" :key="cause.id" class="ccprogress-cause" :class="[cause.tone, { 'wave-once': cause.tone === 'done' && once('wave:' + cause.id) }]" type="button" :aria-pressed="selected === cause.id" @click="$emit('select', cause.id)">
        <span class="ccprogress-id">{{ cause.id }}</span><b>{{ cause.title }}</b><small>{{ cause.text }}</small><span class="ccprogress-status"><i v-if="cause.tone === 'busy'" class="spin" aria-hidden="true"></i>{{ cause.status }}</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.ccprogress { display: grid; gap: var(--space-12); min-width: 0; container-type: inline-size; }
.ccprogress-running:not(.ccprogress-embedded) { padding: var(--space-16); border-radius: var(--radius-24); background: linear-gradient(180deg, var(--surface-sub), var(--surface-card) 60%); animation: ccprogress-in 0.4s var(--ease-out) both; }
.ccprogress-still.ccprogress-running:not(.ccprogress-embedded) { animation: none; }
.ccprogress-embedded { scroll-margin-top: calc(var(--btn-h-lg) + var(--space-24)); }
.ccprogress-think { display: grid; gap: 10px; padding: var(--space-4) 0 2px; }
.ccprogress-think-running { padding: 14px 18px; border-radius: var(--radius-16); background: var(--surface-card); border: 1px solid var(--border-line); }
.ccprogress-title { display: inline-flex; align-items: center; gap: var(--space-8); justify-self: start; padding: 0; border: 0; background: none; color: var(--text-secondary); font: inherit; font-size: var(--font-16); font-weight: 500; text-align: left; }
.ccprogress-orb { flex: none; width: 32px; height: 32px; }
.ccprogress-running .ccprogress-title { color: var(--action-primary-pressed); }
.ccprogress-lines { list-style: none; margin: 0 0 0 7px; padding: 2px 0 2px 18px; border-left: 1.5px solid var(--border-line); display: grid; gap: var(--space-8); position: relative; }
.ccprogress-lines li { position: relative; font-size: var(--font-14); line-height: 1.45; color: var(--text-secondary); }
.ccprogress-lines li::before { content: ''; position: absolute; left: -22.5px; top: 7px; width: 7px; height: 7px; border-radius: 50%; background: var(--border-control); box-shadow: 0 0 0 3px var(--surface-card); }
.ccprogress-lines li.ccprogress-now { font-weight: 500; color: var(--action-primary-pressed); }
.ccprogress-lines li.ccprogress-now::before { background: var(--action-primary); }
.ccprogress-causes { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-12); }
.ccprogress-cause { min-width: 0; }
.ccprogress-cause { word-break: keep-all; overflow-wrap: anywhere; position: relative; padding: 14px 14px var(--space-12); border-radius: var(--radius-16); border: 1px solid var(--border-line); background: var(--surface-muted); display: grid; gap: 3px; align-content: start; text-align: left; color: var(--text-primary); font: inherit; cursor: pointer; transition: background 0.3s, box-shadow 0.3s, opacity 0.3s; }
.ccprogress-id { margin-bottom: var(--space-4); font-size: var(--font-13); font-weight: 600; color: var(--text-sub-strong); }
.ccprogress-cause > b { font-size: var(--font-16); font-weight: 600; line-height: 22px; }
.ccprogress-cause > small { font-size: var(--font-13); line-height: 18px; color: var(--text-sub-strong); min-height: 18px; }
.ccprogress-status { justify-self: start; margin-top: var(--space-8); max-width: 100%; min-height: 26px; padding: 3px 10px; border-radius: var(--radius-14); background: var(--border-line); color: var(--text-sub-strong); font-size: var(--font-13); font-weight: 600; display: inline-flex; align-items: center; gap: 6px; }
.ccprogress-status .spin { width: 11px; height: 11px; border-width: 2px; }
.ccprogress-cause.wait { opacity: 0.55; }
.ccprogress-cause.busy { border-color: transparent; background: var(--surface-card); box-shadow: inset 0 0 0 1.5px var(--status-warn), 0 10px 24px -14px var(--action-primary-tint); }
.ccprogress-cause.busy .ccprogress-status { background: var(--status-warn-surface); color: var(--status-warn-text); }
.ccprogress-cause[aria-pressed="true"] { border-color: var(--action-primary); }
.ccprogress-line-enter-from { opacity: 0; transform: translateY(8px); }
.ccprogress-line-leave-to { opacity: 0; transform: translateY(-8px); }
.ccprogress-line-enter-active, .ccprogress-line-leave-active, .ccprogress-line-move { transition: opacity 0.3s, transform 0.3s; }
.ccprogress-line-leave-active { position: absolute; }
@keyframes ccprogress-in { from { opacity: 0; } to { opacity: 1; } }
@container (max-width: 680px) { .ccprogress-causes { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@container (max-width: 440px) { .ccprogress-causes { grid-template-columns: 1fr; } }
@media (prefers-reduced-motion: reduce) {
  .ccprogress-running { animation: none; }
  .ccprogress-cause, .ccprogress-line-enter-active, .ccprogress-line-leave-active, .ccprogress-line-move { transition: none; }
  .ccprogress-line-enter-from, .ccprogress-line-leave-to { transform: none; }
}
</style>
