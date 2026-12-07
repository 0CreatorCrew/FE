<script setup>
defineProps({ label: { type: String, required: true }, muted: Boolean })
</script>

<template><span class="rcbadge" :class="{ 'rcbadge-muted': muted }">{{ label }}</span></template>

<style scoped>
/* 공정 RCA 원인 카드의 기존 배지 표현을 공통으로 사용한다. */
.rcbadge { flex: none; display: grid; place-items: center; width: 44px; height: 30px; border-radius: 15px; background: #1b64da; color: var(--text-on-accent); font-size: var(--font-14); font-weight: 700; background-image: linear-gradient(180deg, rgba(255, 255, 255, 0.35), rgba(255, 255, 255, 0) 60%); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.5), inset 0 -3px 5px rgba(0, 30, 110, 0.2), 0 6px 10px -5px rgba(49, 130, 246, 0.7); }
.rcbadge-muted { background: var(--surface-card); color: var(--text-secondary); box-shadow: inset 0 0 0 1.5px #c9cdd5; }
</style>
