<script setup>
// Agent가 생각하는 중이라는 표시. 앞 그림, 글자, 아래에 진행 막대.
// 앞 그림은 도는 둥근 고리다. 구슬이나 고스트를 넣으려면 기본 슬롯에 넣는다.
// value는 0~1. 주지 않으면 막대를 그리지 않는다.
defineProps({
  label: { type: String, required: true },
  sub: { type: String, default: '' },
  value: { type: Number, default: null },
})
</script>

<template>
  <span class="thinking">
    <slot><span class="thinking-ring" aria-hidden="true"></span></slot>
    <span class="thinking-text">
      <b>{{ label }}</b>
      <small v-if="sub" class="num">{{ sub }}</small>
    </span>
    <span v-if="value !== null" class="thinking-bar" aria-hidden="true"><i :style="{ width: Math.max(6, Math.round(value * 100)) + '%' }"></i></span>
  </span>
</template>

<style scoped>
.thinking { display: inline-flex; align-items: center; gap: 10px; min-width: 0; }
.thinking-ring { flex: none; width: 18px; height: 18px; border-radius: 50%; border: 2.5px solid rgb(0 179 255 / 0.18); border-top-color: #00d5ff; border-right-color: #b6ff00; animation: thinking-turn 0.8s linear infinite; }
@keyframes thinking-turn { to { transform: rotate(360deg); } }
.thinking-text { display: grid; text-align: left; line-height: 1.25; min-width: 0; }
.thinking-text b { font-weight: 600; white-space: nowrap; color: var(--action-primary, #3182f6); }
.thinking-text small { font-size: 13px; font-weight: 400; color: var(--text-secondary, #6b7684); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
/* 막대는 이 표시를 감싼 상자(position: relative)의 아래 가장자리에 붙는다 */
.thinking-bar { position: absolute; left: 0; right: 0; bottom: 0; height: 3px; background: rgb(49 130 246 / 0.12); overflow: hidden; }
.thinking-bar i { display: block; height: 100%; border-radius: 0 3px 3px 0; background: linear-gradient(90deg, #3182f6, #8b5cf6 60%, #ec4899); transition: width 0.6s cubic-bezier(0.22, 1, 0.36, 1); }
@media (prefers-reduced-motion: reduce) {
  .thinking-ring { animation: none; }
  .thinking-bar i { transition: none; }
}
</style>
