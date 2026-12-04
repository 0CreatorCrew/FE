<script setup>
// Agent가 생각하는 중이라는 표시. 앞 그림, 빛이 지나가는 글자, 아래에 진행 막대.
// 앞 그림은 mark로 고른다: dots(물결치는 점 셋), ring(도는 둥근 고리). 구슬이나 고스트를 넣으려면 기본 슬롯에 넣는다.
// value는 0~1. 주지 않으면 막대를 그리지 않는다.
defineProps({
  label: { type: String, required: true },
  sub: { type: String, default: '' },
  value: { type: Number, default: null },
  mark: { type: String, default: 'dots' },
})
</script>

<template>
  <span class="thinking" role="status">
    <slot>
      <span v-if="mark === 'ring'" class="thinking-ring" aria-hidden="true"></span>
      <span v-else class="thinking-dots" aria-hidden="true"><i></i><i></i><i></i></span>
    </slot>
    <span class="thinking-text">
      <b class="thinking-shim">{{ label }}</b>
      <small v-if="sub" class="num">{{ sub }}</small>
    </span>
    <span v-if="value !== null" class="thinking-bar" aria-hidden="true"><i :style="{ width: Math.max(6, Math.round(value * 100)) + '%' }"></i></span>
  </span>
</template>

<style scoped>
.thinking { display: inline-flex; align-items: center; gap: 10px; min-width: 0; }
.thinking-dots { display: inline-flex; align-items: center; gap: 4px; flex: none; height: 16px; }
.thinking-dots i { width: 6px; height: 6px; border-radius: 50%; background: #3182f6; animation: thinking-dot 1.2s ease-in-out infinite; }
.thinking-dots i:nth-child(2) { background: #8b5cf6; animation-delay: 0.15s; }
.thinking-dots i:nth-child(3) { background: #ec4899; animation-delay: 0.3s; }
.thinking-ring { flex: none; width: 18px; height: 18px; border-radius: 50%; border: 2.5px solid rgb(0 179 255 / 0.18); border-top-color: #00d5ff; border-right-color: #b6ff00; filter: drop-shadow(0 0 3px rgb(0 245 212 / 0.7)); animation: thinking-turn 0.8s linear infinite; }
@keyframes thinking-turn { to { transform: rotate(360deg); } }
.thinking-text { display: grid; text-align: left; line-height: 1.25; min-width: 0; }
.thinking-text small { font-size: 13px; font-weight: 400; color: var(--text-secondary, #6b7684); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.thinking-shim { font-weight: 600; white-space: nowrap; background: linear-gradient(90deg, #4e5968 0%, #4e5968 36%, #3182f6 46%, #a78bfa 52%, #4e5968 62%, #4e5968 100%); background-size: 240% 100%; -webkit-background-clip: text; background-clip: text; color: transparent; animation: thinking-shim 1.8s linear infinite; }
/* 막대는 이 표시를 감싼 상자(position: relative)의 아래 가장자리에 붙는다 */
.thinking-bar { position: absolute; left: 0; right: 0; bottom: 0; height: 3px; background: rgb(49 130 246 / 0.12); overflow: hidden; }
.thinking-bar i { display: block; height: 100%; border-radius: 0 3px 3px 0; background: linear-gradient(90deg, #3182f6, #8b5cf6 60%, #ec4899); background-size: 200% 100%; transition: width 0.6s cubic-bezier(0.22, 1, 0.36, 1); animation: thinking-flow 1.4s linear infinite; }
@keyframes thinking-dot { 0%, 100% { transform: translateY(0) scale(0.8); opacity: 0.45; } 40% { transform: translateY(-4px) scale(1.15); opacity: 1; } }
@keyframes thinking-shim { from { background-position: 120% 0; } to { background-position: -120% 0; } }
@keyframes thinking-flow { from { background-position: 200% 0; } to { background-position: 0 0; } }
@media (prefers-reduced-motion: reduce) {
  .thinking-dots i, .thinking-bar i { animation: none; opacity: 1; }
  .thinking-ring { animation-duration: 2.4s; }
  .thinking-shim { animation: none; background: none; color: var(--action-primary, #3182f6); }
}
</style>
