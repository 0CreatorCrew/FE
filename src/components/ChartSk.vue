<script setup>
// 연속 생산 한 줄 모양의 스켈레톤. 하한 점선 위로 수율 선이 왼쪽부터 그려지고, 배치 점과 번호 동그라미가 차례로 나타난다.
import { computed } from 'vue'

const props = defineProps({ n: { type: Number, default: 8 }, seed: { type: Number, default: 0 } })
// 줄마다 선 모양이 조금씩 다르다(seed). 값은 자리 표시일 뿐 실제 수율이 아니다
const SHAPES = [[30, 34, 26, 40, 32, 58, 36, 30, 38, 28], [38, 30, 36, 28, 44, 34, 30, 40, 32, 36], [28, 36, 32, 30, 38, 26, 42, 34, 30, 38]]
const pts = computed(() => Array.from({ length: props.n }, (_, i) => ({ x: ((i + 0.5) / props.n) * 100, y: SHAPES[props.seed % 3][i % 10] })))
const line = computed(() => pts.value.map((p) => p.x + ',' + p.y).join(' '))
</script>

<template>
  <div class="csk" aria-hidden="true">
    <div class="info"><span class="sk" style="width: 150px; height: 22px"></span><span class="sk" style="width: 120px; height: 14px"></span><span class="sk pill" style="width: 64px; height: 26px"></span></div>
    <div class="plot">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none"><line x1="0" x2="100" y1="52" y2="52" class="limit" /></svg>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" class="reveal"><polyline :points="line" class="glow" /><polyline :points="line" class="draw" /></svg>
      <i v-for="(p, i) in pts" :key="'d' + i" class="dot" :style="{ left: p.x + '%', top: p.y * 0.96 + 'px', '--d': 0.04 + (i / n) * 0.5 + 's' }"></i>
      <i v-for="(p, i) in pts" :key="'t' + i" class="tag" :style="{ left: p.x + '%', '--d': 0.1 + (i / n) * 0.5 + 's' }"></i>
      <i class="sweep"></i>
    </div>
  </div>
</template>

<style scoped>
.csk { display: flex; gap: 28px; align-items: center; padding: 14px 8px 10px 20px; }
.info { flex: 0 0 180px; display: grid; gap: 10px; justify-items: start; }
.info .pill { border-radius: 13px; }
.plot { position: relative; flex: 1; height: 150px; overflow: hidden; border-radius: 14px; }
svg { position: absolute; left: 0; top: 0; width: 100%; height: 96px; overflow: visible; }
svg * { vector-effect: non-scaling-stroke; fill: none; }
.limit { stroke: #e9cfcd; stroke-width: 1.2; stroke-dasharray: 5 4; }
.draw, .glow { stroke-linejoin: round; stroke-linecap: round; }
.reveal { animation: draw 1.8s cubic-bezier(0.45, 0, 0.2, 1) infinite; }
.draw { stroke: #b9c9ea; stroke-width: 2.2; }
.glow { stroke: #dfe7f7; stroke-width: 9; }
.dot, .tag { position: absolute; border-radius: 50%; transform: translate(-50%, -50%) scale(0); animation: pop 1.8s cubic-bezier(0.22, 1, 0.36, 1) infinite; animation-delay: var(--d); }
.dot { width: 12px; height: 12px; background: #fff; border: 2.2px solid #b9c9ea; }
.tag { top: 126px; width: 36px; height: 36px; background: #eef1f6; }
.sweep { position: absolute; inset: 0; background: linear-gradient(100deg, transparent 35%, rgba(255, 255, 255, 0.75) 50%, transparent 65%); transform: translateX(-100%); animation: sweep 1.8s ease-in-out infinite; pointer-events: none; }
@keyframes draw { 0% { clip-path: inset(-10px 100% -10px 0); opacity: 1; } 34% { clip-path: inset(-10px 0 -10px 0); opacity: 1; } 85% { clip-path: inset(-10px 0 -10px 0); opacity: 1; } 100% { clip-path: inset(-10px 0 -10px 0); opacity: 0; } }
@keyframes pop { 0% { transform: translate(-50%, -50%) scale(0); opacity: 1; } 14% { transform: translate(-50%, -50%) scale(1.25); } 22% { transform: translate(-50%, -50%) scale(1); } 80% { transform: translate(-50%, -50%) scale(1); opacity: 1; } 92%, 100% { transform: translate(-50%, -50%) scale(1); opacity: 0; } }
@keyframes sweep { 0%, 50% { transform: translateX(-100%); } 90%, 100% { transform: translateX(100%); } }
@media (prefers-reduced-motion: reduce) { .reveal { animation: none; } .dot, .tag { animation: none; transform: translate(-50%, -50%); } .sweep { display: none; } }
</style>
