<script setup>
// 연속 생산 한 줄 모양의 스켈레톤. 하한 점선 위로 수율 선이 왼쪽부터 그려지고, 배치 점과 번호 동그라미가 차례로 나타난다.
import { computed } from 'vue'

// flat: 달 보기의 줄. 좁은 폭에서 실시간 줄보다 낮다(210 안팎). tall: 전에 잰 줄 높이가 있으면 그 높이로 맞춘다
const props = defineProps({ n: { type: Number, default: 8 }, seed: { type: Number, default: 0 }, flat: { type: Boolean, default: false }, tall: { type: Number, default: 0 } })
// 줄마다 선 모양이 조금씩 다르다(seed). 값은 자리 표시일 뿐 실제 수율이 아니다
const SHAPES = [[30, 34, 26, 40, 32, 58, 36, 30, 38, 28], [38, 30, 36, 28, 44, 34, 30, 40, 32, 36], [28, 36, 32, 30, 38, 26, 42, 34, 30, 38]]
const pts = computed(() => Array.from({ length: props.n }, (_, i) => ({ x: ((i + 0.5) / props.n) * 100, y: SHAPES[props.seed % 3][i % 10] })))
const line = computed(() => pts.value.map((p) => p.x + ',' + p.y).join(' '))
</script>

<template>
  <div class="csk" :class="{ flat }" :style="tall ? { height: tall + 'px', overflow: 'hidden' } : null" aria-hidden="true">
    <div class="info"><span class="sk" style="width: 150px; height: 24px"></span><span class="sk" style="width: 120px; height: 16px"></span><span class="sk sk-pill" style="width: 72px; height: 30px"></span></div>
    <div class="plot">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none"><line x1="0" x2="100" y1="52" y2="52" class="limit" /></svg>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" class="reveal"><polyline :points="line" class="glow" /><polyline :points="line" class="draw" /></svg>
      <i v-for="(p, i) in pts" :key="'d' + i" class="dot" :style="{ left: p.x + '%', top: p.y * 1.2 + 'px', '--d': 0.04 + (i / n) * 0.5 + 's' }"></i>
      <i v-for="(p, i) in pts" :key="'t' + i" class="tag" :style="{ left: p.x + '%', '--d': 0.1 + (i / n) * 0.5 + 's' }"></i>
      <i class="sweep"></i>
    </div>
  </div>
</template>

<style scoped>
/* 실제 줄(.run)과 같은 크기: 높이 226, 왼쪽 정보 168, 그래프 184 */
.csk { display: grid; grid-template-columns: 168px minmax(0, 1fr); gap: var(--space-12); box-sizing: border-box; height: 226px; margin: 0 0 var(--space-16); padding: var(--space-20) var(--space-24) 22px; border-radius: var(--radius-24); background: var(--surface-sub); box-shadow: 0 0 0 1px color-mix(in srgb, var(--text-primary) 6%, transparent); animation: cskin 0.2s ease 0.15s both; }
.info { display: grid; grid-template-rows: 32px 24px 32px; gap: var(--space-8); align-items: center; align-content: start; justify-items: start; padding-top: 14px; }
.plot { position: relative; height: 184px; margin-left: 102px; overflow: hidden; border-radius: var(--radius-14); }
svg { position: absolute; left: 0; top: 0; width: 100%; height: 120px; overflow: visible; }
svg * { vector-effect: non-scaling-stroke; fill: none; }
.limit { stroke: color-mix(in srgb, var(--status-danger) 30%, transparent); stroke-width: 1.2; stroke-dasharray: 5 4; }
.draw, .glow { stroke-linejoin: round; stroke-linecap: round; }
.reveal { animation: draw 1.8s cubic-bezier(0.45, 0, 0.2, 1) infinite; }
.draw { stroke: color-mix(in srgb, var(--action-primary) 35%, var(--surface-card)); stroke-width: 2.2; }
.glow { stroke: var(--action-primary-tint); stroke-width: 9; }
.dot, .tag { position: absolute; border-radius: 50%; transform: translate(-50%, -50%) scale(0); animation: pop 1.8s cubic-bezier(0.22, 1, 0.36, 1) infinite; animation-delay: var(--d); }
.dot { width: 12px; height: 12px; background: var(--surface-card); border: 2.2px solid color-mix(in srgb, var(--action-primary) 35%, var(--surface-card)); }
.tag { top: 160px; width: 36px; height: 36px; background: var(--surface-muted); }
.sweep { position: absolute; inset: 0; background: linear-gradient(100deg, transparent 35%, color-mix(in srgb, var(--surface-card) 75%, transparent) 50%, transparent 65%); transform: translateX(-100%); animation: sweep 1.8s ease-in-out infinite; pointer-events: none; }
@keyframes cskin { from { opacity: 0; } to { opacity: 1; } }
@keyframes draw { 0% { clip-path: inset(-10px 100% -10px 0); opacity: 1; } 34% { clip-path: inset(-10px 0 -10px 0); opacity: 1; } 85% { clip-path: inset(-10px 0 -10px 0); opacity: 1; } 100% { clip-path: inset(-10px 0 -10px 0); opacity: 0; } }
@keyframes pop { 0% { transform: translate(-50%, -50%) scale(0); opacity: 1; } 14% { transform: translate(-50%, -50%) scale(1.25); } 22% { transform: translate(-50%, -50%) scale(1); } 80% { transform: translate(-50%, -50%) scale(1); opacity: 1; } 92%, 100% { transform: translate(-50%, -50%) scale(1); opacity: 0; } }
@keyframes sweep { 0%, 50% { transform: translateX(-100%); } 90%, 100% { transform: translateX(100%); } }
.csk:last-child { margin-bottom: 0; }
@media (max-width: 1000px) { .csk { grid-template-columns: 1fr; height: auto; } .plot { margin-left: 0; } .csk.flat { height: 210px; overflow: hidden; } }
@media (prefers-reduced-motion: reduce) { .csk { animation: cskin 0.01s linear 0.15s both; } .reveal { animation: none; } .dot, .tag { animation: none; transform: translate(-50%, -50%); } .sweep { display: none; } }
</style>
