<script setup>
// Agent가 지금 보고 있는 칸의 테두리를 따라 도는 빛. 감싸는 상자는 position: relative와 둥근 모서리를 가져야 한다.
// 색(tokens.css의 agent-beam)과 속도는 배치 카드(BatchCase)의 6M 칸에 쓰던 값 그대로다. 큰 원뿔 그라데이션을 transform으로만 돌리고 테두리 2px만 남긴다.
</script>
<template><span class="agent-beam" aria-hidden="true"><i></i></span></template>
<style scoped>
.agent-beam { position: absolute; inset: 0; border-radius: inherit; padding: 2px; overflow: hidden; pointer-events: none; -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0); }
.agent-beam i { position: absolute; inset: -100%; background: conic-gradient(transparent 0 58%, var(--agent-beam-1) 70%, var(--agent-beam-2) 80%, var(--agent-beam-3) 88%, var(--agent-beam-4) 95%, transparent 100%); animation: agent-beam 2.6s linear infinite; }
@keyframes agent-beam { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .agent-beam i { animation: none; background: var(--action-primary); opacity: 0.5; } }
</style>
