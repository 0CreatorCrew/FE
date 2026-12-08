<script setup>
defineProps({ muted: { type: Boolean, default: true } })
</script>

<template>
  <span class="rlocked-value" :class="{ 'rlocked-muted': muted }"><slot /></span>
</template>

<style scoped>
.rlocked-value { display: block; width: 100%; min-width: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
.rlocked-value.rlocked-muted { min-height: var(--btn-h-md); padding: var(--space-12) var(--space-16); border-radius: var(--radius-10); background: var(--surface-sub); line-height: 1.6; }
</style>
