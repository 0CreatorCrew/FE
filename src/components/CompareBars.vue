<script setup>
// 두 값을 가로 막대로 견준다. bars: [{ label, value, text, strong }]. strong인 줄이 진하게 나온다. cause면 그 줄이 원인 후보의 근거라는 뜻으로 빨갛게 나온다.
import { computed } from 'vue'
const props = defineProps({ bars: { type: Array, required: true }, cause: { type: Boolean, default: false } })
const max = computed(() => Math.max(...props.bars.map((b) => b.value)))
</script>

<template>
  <div class="cbar">
    <div v-for="b in bars" :key="b.label" class="cbar-row">
      <span class="cbar-label">{{ b.label }}</span>
      <span class="cbar-bar" :class="{ strong: b.strong, cause: b.strong && cause }" :style="{ width: Math.max(2, (b.value / max) * 68) + '%' }"></span>
      <span class="cbar-val num" :class="{ strong: b.strong }">{{ b.text }}</span>
    </div>
  </div>
</template>

<style scoped>
.cbar { display: grid; gap: 10px; }
.cbar-row { display: flex; align-items: center; gap: 12px; max-width: 460px; }
.cbar-label { flex: none; width: 44px; font-size: 14px; color: var(--text-secondary); }
.cbar-bar { flex: 0 1 auto; height: 14px; border-radius: 3px; background: var(--text-tertiary); }
.cbar-bar.strong { background: var(--primary); }
.cbar-bar.cause { background: #f04452; }
.cbar-val { min-width: 64px; color: var(--text-secondary); }
.cbar-val.strong { color: var(--text-primary); font-weight: 700; }
</style>
