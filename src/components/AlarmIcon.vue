<script setup>
// 전면 알림 맨 위의 작은 그림. 알림 종류마다 색과 움직임이 다르다.
// 수율 알림은 작은 그래프: 선이 가다가 하한선 아래로 떨어지고(일탈) 또는 하한선 가까이 내려온다(이상 추세).
// 일반 알림은 문서에 확인 도장(stamp), 도장 둘레 물결(close), 그래프를 훑는 돋보기(scan).
defineProps({ tone: { type: String, default: 'general' }, motion: { type: String, default: null }, scan: Boolean })
</script>

<template>
  <span class="aicon" :class="tone" aria-hidden="true">
    <i v-for="n in 3" :key="n" class="aicon-spark" :class="'s' + n"></i>
    <svg v-if="tone === 'deviation' || tone === 'trend'" viewBox="0 0 72 56" width="72" height="56" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path class="aicon-limit" d="M4 30H68" />
      <path class="aicon-line" d="M8 20 22 16 36 19 48 15" pathLength="1" />
      <path class="aicon-drop" :d="tone === 'deviation' ? 'M48 15 62 44' : 'M48 15 62 26'" pathLength="1" />
      <circle class="aicon-ring" cx="62" :cy="tone === 'deviation' ? 44 : 26" r="5" />
      <circle class="aicon-end" cx="62" :cy="tone === 'deviation' ? 44 : 26" r="4.5" />
    </svg>
    <svg v-else-if="scan" viewBox="0 0 72 56" width="72" height="56" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path class="aicon-line" d="m16 34 10-12 10 7 9-12" pathLength="1" />
      <g class="aicon-lens"><circle cx="30" cy="26" r="17" /><path d="m43 39 14 13" /></g>
    </svg>
    <svg v-else viewBox="0 0 72 56" width="72" height="56" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path class="aicon-doc" d="M20 4h22l12 12v36H20zM42 4v12h12" />
      <path class="aicon-line" d="M28 26h18" pathLength="1" /><path class="aicon-line l2" d="M28 34h18" pathLength="1" /><path class="aicon-line l3" d="M28 42h10" pathLength="1" />
      <circle v-if="motion === 'close'" class="aicon-ring" cx="52" cy="42" r="9" />
      <g v-if="motion === 'stamp' || motion === 'close'" class="aicon-seal"><circle cx="52" cy="42" r="9" /><path class="aicon-check" d="m48 42 3 3 5-6" pathLength="1" /></g>
    </svg>
  </span>
</template>

<style scoped>
.aicon { --ai: var(--action-primary); --ai-soft: var(--action-primary-tint); position: relative; display: grid; place-items: center; width: calc(var(--space-24) * 4); height: calc(var(--space-24) * 4); border-radius: 50%; background: var(--ai-soft); animation: aicon-in 0.45s cubic-bezier(0.3, 1.5, 0.5, 1) both; }
.aicon.deviation { --ai: var(--status-danger); --ai-soft: var(--status-danger-surface); }
.aicon.trend { --ai: var(--status-warn); --ai-soft: var(--status-warn-surface); }
.aicon svg { display: block; overflow: visible; stroke: var(--ai); stroke-width: 2.4; }
.aicon-limit { stroke: color-mix(in srgb, var(--ai) 55%, transparent); stroke-width: 1.4; stroke-dasharray: 3 3; }
.deviation .aicon-line, .trend .aicon-line { stroke: var(--action-primary); }
.aicon-line, .aicon-drop, .aicon-check { stroke-dasharray: 1; stroke-dashoffset: 1; animation: aicon-draw 0.35s ease-out 0.35s forwards; }
.aicon-line.l2 { animation-delay: 0.5s; }
.aicon-line.l3 { animation-delay: 0.65s; }
.aicon-drop { animation-duration: 0.22s; animation-delay: 0.7s; }
.aicon-end { fill: var(--ai); stroke: var(--surface-card); stroke-width: 1.6; transform-box: fill-box; transform-origin: center; transform: scale(0); animation: aicon-pop 0.35s cubic-bezier(0.3, 1.9, 0.5, 1) 0.92s forwards; }
.aicon-ring { stroke-width: 1.4; transform-box: fill-box; transform-origin: center; opacity: 0; animation: aicon-ripple 1.6s ease-out 1.2s 2; }
.aicon-doc { stroke-width: 2.2; }
.aicon-seal { transform-box: fill-box; transform-origin: center; transform: scale(0); animation: aicon-pop 0.4s cubic-bezier(0.3, 1.9, 0.5, 1) 0.85s forwards; }
.aicon-seal circle { fill: var(--ai); stroke: var(--surface-card); stroke-width: 1.6; }
.aicon-seal .aicon-check { stroke: var(--text-on-accent); stroke-width: 2.2; animation-duration: 0.25s; animation-delay: 1.15s; }
.aicon-lens { transform-box: fill-box; transform-origin: center; animation: aicon-scan 1.6s ease-in-out 0.7s 2; }
/* 둘레의 작은 점: 수율 일탈에서만 깜빡인다 */
.aicon-spark { position: absolute; width: var(--space-4); height: var(--space-4); border-radius: 50%; background: var(--ai); opacity: 0; }
.deviation .aicon-spark { animation: aicon-spark 1.2s ease-in-out 1s 3; }
.aicon-spark.s1 { left: 6%; top: 20%; }
.aicon-spark.s2 { right: 4%; top: 30%; animation-delay: 1.15s; }
.aicon-spark.s3 { right: 22%; top: 2%; animation-delay: 1.3s; }
@keyframes aicon-in { from { transform: scale(0.6); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes aicon-draw { to { stroke-dashoffset: 0; } }
@keyframes aicon-pop { to { transform: scale(1); } }
@keyframes aicon-ripple { 0% { transform: scale(1); opacity: 0.7; } 70%, 100% { transform: scale(2.6); opacity: 0; } }
@keyframes aicon-scan { 0%, 100% { transform: translate(0, 0); } 30% { transform: translate(-5px, 3px); } 70% { transform: translate(6px, -3px); } }
@keyframes aicon-spark { 0%, 100% { opacity: 0; transform: scale(0.6); } 50% { opacity: 0.9; transform: scale(1.2); } }
@media (prefers-reduced-motion: reduce) { .aicon, .aicon-lens, .aicon-ring, .aicon-spark { animation: none; } .aicon-line, .aicon-drop, .aicon-check { animation: none; stroke-dashoffset: 0; } .aicon-end, .aicon-seal { animation: none; transform: none; } }
</style>
