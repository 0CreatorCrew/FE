<script setup>
import { computed } from 'vue'
// bars: [{ label, value, text, strong }]
const props = defineProps({ bars: Array, labelWidth: { type: String, default: '44px' }, track: Boolean })
const max = computed(() => Math.max(...props.bars.map((b) => b.value)))
</script>

<template>
  <div class="cb">
    <div v-for="(b, i) in bars" :key="b.label" class="row">
      <span class="label" :style="{ width: labelWidth }">{{ b.label }}</span>
      <span class="bar" :class="{ track }" :style="track ? null : { width: Math.max(2, (b.value / max) * 68) + '%' }">
        <i :class="{ strong: b.strong ?? i === 0 }" :style="{ width: Math.max(1.5, (b.value / max) * 100) + '%' }"></i>
      </span>
      <span class="val num" :class="{ strong: b.strong ?? i === 0 }">{{ b.text }}</span>
    </div>
  </div>
</template>

<style scoped>
.cb { display: grid; gap: 10px; }
.row { display: flex; align-items: center; gap: 12px; }
.label { color: var(--gray); font-size: 14px; flex: none; }
.row { max-width: 460px; }
.bar { height: 14px; border-radius: 3px; display: block; flex: 0 1 auto; }
.bar:not(.track) i { width: 100% !important; }
.bar.track { flex: 1; max-width: 320px; }
.bar.track { background: var(--card); border: 1px solid var(--line); height: 12px; }
.bar i { display: block; height: 100%; border-radius: 3px; background: var(--mid); }
.bar i.strong { background: var(--dark); }
.val { color: var(--gray); min-width: 64px; }
.val.strong { color: var(--ink); font-weight: 700; }
</style>
