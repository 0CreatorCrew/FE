<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { timelineStageView } from '../batchTimeline'
import { QA_STAGE } from '../qaDashboard'
import { cascadeDelays, cascadeFilled, DOT_SECONDS, LINE_SECONDS } from '../timelineCascade'

// 공정 화면과 품질 화면이 같이 쓰는 단계 줄. 왼쪽에 번호 원(끝난 단계는 체크), 선, 제목, 상태 글이 있고 오른쪽에 그 단계의 내용이 붙는다
const props = defineProps({ stages: { type: Array, required: true }, contentAttrs: { type: Object, default: () => ({}) } })
const items = computed(() => props.stages.map(timelineStageView))
// 왼쪽 표시와 선은 지금 단계까지 채워져 있다. 다른 단계에 마우스를 올리거나 초점이 가면 그 단계까지 차례로 채워지고, 벗어나면 차례로 돌아간다
const reached = computed(() => { const list = props.stages; const now = list.findIndex((s) => s.state === QA_STAGE.CURRENT); return now >= 0 ? now : list.findLastIndex((s) => s.state === QA_STAGE.DONE) })
const lit = ref({ active: null, prev: null })
// 마우스가 올라간 단계와 자판 초점이 있는 단계는 따로 적는다(하나가 떠나도 다른 하나가 남아 있으면 그 단계까지 채운다). 마우스가 먼저다
let over = null, keyed = null
const apply = () => { const active = over ?? keyed ?? (reached.value >= 0 ? reached.value : null); if (lit.value.active !== active) lit.value = { active, prev: lit.value.active } }
const hover = (index) => { over = index; apply() }
// Tab으로 옮겨 온 초점만 센다. 프로그램이 준 초점(보고서에서 돌아왔을 때의 도착 초점)과 마우스로 누른 초점은 채움을 바꾸지 않는다
let tabbedAt = -Infinity
const onKey = (event) => { if (event.key === 'Tab') tabbedAt = performance.now() }
onMounted(() => window.addEventListener('keydown', onKey, true))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey, true))
const focusAt = (index) => { keyed = index != null && performance.now() - tabbedAt < 200 ? index : null; apply() }
watch(reached, apply, { immediate: true })
const cascade = (index) => { const filled = cascadeFilled(index, lit.value.active), late = cascadeDelays(index, lit.value.active, lit.value.prev); return { class: { 'btimeline-dot-on': filled.dot, 'btimeline-line-on': filled.line }, dot: { '--btimeline-dot-late': late.dot + 's' }, line: { '--btimeline-line-late': late.line + 's' } } }
</script>

<template>
  <div class="btimeline" :style="{ '--btimeline-dot-time': DOT_SECONDS + 's', '--btimeline-line-time': LINE_SECONDS + 's' }" @pointerleave="hover(null)" @focusout="!$event.currentTarget.contains($event.relatedTarget) && focusAt(null)">
    <section v-for="(stage, index) in items" :key="stage.id" class="btimeline-stage" :class="[stage.state, cascade(index).class]" :aria-current="stage.state === 'current' ? 'step' : undefined" @pointerenter="hover(index)" @focusin="focusAt(index)">
      <i class="btimeline-fill" :style="cascade(index).line" aria-hidden="true"></i>
      <div class="btimeline-track">
        <span class="btimeline-mark" :style="cascade(index).dot" aria-hidden="true">
          <svg v-if="stage.state === 'done'" class="btimeline-check" width="12" height="10" viewBox="0 0 10 8"><path d="M1 4l3 3 5-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
          <b v-else class="num">{{ index + 1 }}</b>
        </span>
        <div class="btimeline-labels">
          <b>{{ stage.label }}</b>
          <!-- 상태 글은 지금 단계에만 둔다. 끝난 단계는 체크 표시가, 아직 오지 않은 단계는 옅은 색이 알린다 -->
          <small v-if="stage.state === 'current' || !stage.state">{{ stage.status }}</small>
        </div>
      </div>
      <div v-bind="contentAttrs[stage.id]" class="btimeline-content"><slot :stage="stage" /></div>
    </section>
  </div>
</template>

<style scoped>
.btimeline { --btimeline-marker-size: 24px; --btimeline-marker-gap: calc(var(--space-12) / 2); --btimeline-stage-border: 1px; --btimeline-stage-gap: var(--space-12); --btimeline-marker-offset: calc(var(--space-16) + var(--space-12) + var(--btimeline-marker-size) / 2); grid-column: 1 / -1; min-width: 0; isolation: isolate; }
.btimeline-stage { display: grid; grid-template-columns: 124px minmax(0, 1fr); gap: 0; position: relative; padding: var(--space-16); margin-top: var(--btimeline-stage-gap); border: var(--btimeline-stage-border) solid var(--border-line); border-radius: var(--radius-16); background: var(--surface-sub); }
.btimeline-stage:first-child { margin-top: 0; }
.btimeline-stage.current { border-color: var(--action-primary); background: var(--action-primary-tint); }
/* 아이콘 아래부터 다음 카드 상단까지만 잇고, 카드 상단과 아이콘 사이는 비운다. */
.btimeline-stage::after { content: ''; position: absolute; left: calc(var(--space-16) + var(--btimeline-marker-size) / 2 - 0.5px); top: calc(var(--btimeline-marker-offset) + var(--btimeline-marker-size) / 2); bottom: calc(-1 * var(--btimeline-stage-gap) - var(--btimeline-stage-border)); border-left: 1px solid var(--border-qa-timeline); z-index: 1; pointer-events: none; }
.btimeline-stage.wait::after { border-left-style: dashed; border-color: var(--border-line); }
.btimeline-stage:last-child::after { display: none; }
/* 차례로 채워지는 선: 바탕 선과 같은 자리에 겹쳐 두고 위에서부터 편다 */
.btimeline-fill { position: absolute; left: calc(var(--space-16) + var(--btimeline-marker-size) / 2 - 1px); top: calc(var(--btimeline-marker-offset) + var(--btimeline-marker-size) / 2); bottom: calc(-1 * var(--btimeline-stage-gap) - var(--btimeline-stage-border)); width: 2px; border-radius: 1px; background: var(--action-primary); transform: scaleY(0); transform-origin: top; transition: transform var(--btimeline-line-time) ease-in-out var(--btimeline-line-late, 0s); z-index: 2; pointer-events: none; }
.btimeline-line-on > .btimeline-fill { transform: scaleY(1); }
.btimeline-stage:last-child > .btimeline-fill { display: none; }
.btimeline-track { position: relative; display: flex; gap: var(--btimeline-marker-gap); align-items: flex-start; padding-top: var(--space-12); }
.btimeline-labels { display: grid; flex: 1; align-content: start; gap: calc(var(--space-4) / 2); min-width: 0; padding-right: var(--space-12); }
.btimeline-labels > b { font-size: var(--font-17); font-weight: 500; line-height: normal; white-space: nowrap; }
.btimeline-labels small { display: block; font-size: var(--font-12); font-weight: 500; line-height: normal; white-space: nowrap; color: var(--text-sub-strong); }
.btimeline-stage.current .btimeline-labels > b { font-weight: 700; }
.btimeline-stage.current .btimeline-labels small { color: var(--action-primary-pressed); }
.btimeline-stage.current .btimeline-track { color: var(--action-primary-pressed); }
.btimeline-mark { position: relative; z-index: 2; width: var(--btimeline-marker-size); height: var(--btimeline-marker-size); flex: none; color: var(--text-on-accent); border-radius: 50%; transition: transform var(--btimeline-dot-time) ease var(--btimeline-dot-late, 0s), box-shadow var(--btimeline-dot-time) ease var(--btimeline-dot-late, 0s); }
.btimeline-dot-on .btimeline-mark { transform: scale(1.1); box-shadow: 0 0 0 2px var(--action-primary); }
.btimeline-mark { display: grid; place-items: center; background: var(--action-primary); font-size: var(--font-13); }
.btimeline-mark b { font-weight: 700; line-height: 1; }
.btimeline-stage.wait .btimeline-mark { background: var(--border-line); color: var(--text-sub-strong); }
/* 단계가 위에서부터 0.1초 간격으로 차례로 들어온다 */
.btimeline-stage { animation: btimeline-in 0.4s var(--ease-out) both; }
.btimeline-stage:nth-child(2) { animation-delay: 0.1s; } .btimeline-stage:nth-child(3) { animation-delay: 0.2s; } .btimeline-stage:nth-child(4) { animation-delay: 0.3s; } .btimeline-stage:nth-child(n + 5) { animation-delay: 0.4s; }
@keyframes btimeline-in { from { opacity: 0; } }
.btimeline-stage.current .btimeline-mark::after { content: ''; position: absolute; inset: -1px; border: 1px solid var(--action-primary); border-radius: 50%; pointer-events: none; animation: btimeline-current-ring 2.6s var(--ease-out) infinite; }
@keyframes btimeline-current-ring { 0% { transform: scale(0.85); opacity: 0.6; } 85%, 100% { transform: scale(1.6); opacity: 0; } }
.btimeline-content { min-width: 0; border: 1px solid var(--border-line); border-radius: var(--radius-14); background: var(--surface-card); padding: var(--space-20); display: grid; gap: var(--space-24); }
.btimeline-stage.wait { color: var(--text-secondary); }
.btimeline-stage.wait .btimeline-labels small { color: var(--text-secondary); }
.btimeline-stage.wait { padding-block: var(--space-8); --btimeline-marker-offset: calc(var(--space-8) + var(--space-12) + var(--space-4) / 2 + var(--btimeline-marker-size) / 2); }
.btimeline-stage.wait .btimeline-track { padding-top: calc(var(--space-12) + var(--space-4) / 2); }
.btimeline-stage.wait .btimeline-content { min-height: 44px; padding: var(--space-12) var(--space-16); align-content: center; }
@media (max-width: 760px) { .btimeline-content { padding: var(--space-12); } }
@media (prefers-reduced-motion: reduce) { .btimeline-stage { animation: none; } .btimeline-stage.current .btimeline-mark::after { animation: none; opacity: 0; } .btimeline-fill, .btimeline-mark { transition: none; } }
/* 단계마다 옅은 틀로 영역을 나눈다. 지금 단계의 틀만 키 컬러의 옅은 파랑으로 켠다(번쩍이는 색은 쓰지 않는다) */
.btimeline { --btimeline-marker-size: 28px; --btimeline-stage-gap: var(--space-12); }
.btimeline .btimeline-stage { --stage-bg: var(--surface-sub); }
.btimeline .btimeline-stage.current { --stage-bg: color-mix(in srgb, var(--action-primary) 2.5%, var(--surface-card)); border-color: color-mix(in srgb, var(--action-primary) 18%, var(--border-line)); background: var(--stage-bg); }
/* 틀 안쪽 좌우를 넉넉히 두고, 왼쪽 단계 칸을 넓혀 제목과 내용이 붙지 않게 한다 */
.btimeline .btimeline-stage { padding-inline: var(--space-24); }
@media (min-width: 1381px) { .btimeline .btimeline-stage { grid-template-columns: 184px minmax(0, 1fr); } }
.btimeline .btimeline-stage::after { border-color: var(--border-line); border-left-width: 2px; left: calc(var(--space-24) + var(--btimeline-marker-size) / 2 - 1px); }
.btimeline .btimeline-fill { left: calc(var(--space-24) + var(--btimeline-marker-size) / 2 - 1px); }
.btimeline .btimeline-track { gap: var(--space-8); }
/* 표시와 제목을 조금 내려 오른쪽 내용의 첫 줄과 높이를 맞춘다(예정 단계는 틀이 낮아 그대로 둔다) */
.btimeline .btimeline-stage:not(.wait) { --btimeline-marker-offset: calc(var(--space-16) + var(--space-24) + var(--space-16) + var(--btimeline-marker-size) / 2); }
.btimeline .btimeline-stage:not(.wait) .btimeline-track { padding-top: calc(var(--space-24) + var(--space-16)); }
.btimeline .btimeline-labels { padding-top: calc(var(--space-4) / 2); }
.btimeline .btimeline-labels > b { font-size: var(--font-17); font-weight: 700; color: var(--text-primary); }
.btimeline .btimeline-labels small { font-size: var(--font-13); color: var(--text-secondary); }
.btimeline .btimeline-stage.current .btimeline-labels small { color: color-mix(in srgb, var(--action-primary-pressed) 70%, var(--text-primary)); font-weight: 600; }
.btimeline .btimeline-stage.wait .btimeline-labels > b { color: color-mix(in srgb, var(--text-secondary) 80%, var(--text-primary)); font-weight: 500; }
.btimeline .btimeline-mark { font-size: var(--font-14); }
/* 지금 단계는 번지는 고리를 되풀이하지 않고, 번호 원 둘레에 옅은 테를 한 겹 두르는 것으로 알린다 */
.btimeline .btimeline-stage.current .btimeline-mark::after { animation: none; inset: -4px; border: 0; background: none; box-shadow: 0 0 0 4px var(--action-primary-tint); opacity: 1; transform: none; }
/* 내용 칸은 제 폭을 넘지 않는다. 공정 띠가 칸보다 길면 칸 안에서 가로로 민다(글이 겹치거나 화면이 넘치지 않게) */
.btimeline .btimeline-content { grid-template-columns: minmax(0, 1fr); }
/* 가로로 밀게 하면 세로도 잘리므로, 붉은 칸의 아래 그림자가 들어갈 만큼 아래를 16 더 비우고 그만큼 당긴다(띠 아래 간격은 전과 같다) */
.btimeline-content :deep(.steps.inpanel) { overflow-x: auto; padding-bottom: var(--space-24); margin-bottom: calc(var(--space-8) * -1); }
.btimeline-content :deep(.steps.inpanel .step) { flex-shrink: 0; min-width: max-content; }
.btimeline-content :deep(.steps.inpanel:focus-visible) { outline: 2px solid var(--action-primary); outline-offset: 2px; border-radius: var(--radius-8); }
/* 내용이 없는 단계는 흰 칸을 그리지 않는다(빈 틀만 든 경우도 같다) */
.btimeline-content:empty, .btimeline-content:not(:has(> :not(:empty), > .bcase-sk-rca)) { display: none; }
/* 폭이 좁으면 제목을 내용 위로 올려 한 칸으로 쌓는다. 쌓였을 때는 잇는 선과 안쪽 흰 칸의 틀을 두지 않아 내용이 넓게 쓰인다 */
@media (max-width: 1380px) {
  .btimeline .btimeline-stage { grid-template-columns: minmax(0, 1fr); gap: var(--space-12); padding-inline: var(--space-12); --gauge-bg: var(--stage-bg); }
  /* 안쪽 흰 칸이 없으므로 단계 틀 자체를 흰 바탕으로 둔다(회색 글의 대비가 흰 바탕 기준이라서). 지금 단계는 테두리 색으로만 알린다 */
  .btimeline .btimeline-stage, .btimeline .btimeline-stage.current { --stage-bg: var(--surface-card); background: var(--stage-bg); }
  .btimeline .btimeline-stage::after, .btimeline .btimeline-fill { display: none; }
  .btimeline .btimeline-stage:not(.wait) .btimeline-track { padding-top: 0; }
  .btimeline .btimeline-stage .btimeline-content { border: 0; border-radius: 0; padding: 0; background: transparent; }
}
</style>
