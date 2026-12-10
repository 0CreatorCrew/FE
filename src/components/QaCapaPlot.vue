<script setup>
import { computed } from 'vue'
const props = defineProps({ plot: { type: Object, required: true }, symbols: { type: Object, required: true }, comparison: Boolean, name: String })
// Figma의 그림 좌표를 사용하며, 과거 배치의 실측값을 지어내지 않는다.
const xs = [36.12, 80.84, 125.56, 170.28, 215, 259.72]
const labels = computed(() => props.comparison ? ['−5', '−4', '−3', '−2', '−1', '0'] : ['846', '847', '848', '849', '850', '851'])
const ys = computed(() => props.comparison ? props.plot.comparisonY : props.plot.y)
</script>

<template>
  <div class="ccplot" role="img" :aria-label="name + (comparison ? ' · 현재 배치 851과 유사 사례 720 비교 추이' : ' · Batch 846부터 851까지 추이')">
    <i v-for="y in [5.3, 38.84, 72.38]" :key="y" class="ccplot-grid" :style="{ top: y + 'px' }"></i>
    <img class="ccplot-line" :src="plot.line" alt="" />
    <img v-if="comparison" class="ccplot-comparison" :src="plot.comparison" alt="" />
    <template v-for="(x, index) in xs" :key="x"><img v-if="!comparison && index === 5" class="ccplot-dot" :src="symbols.ring" :style="{ left: x - 2.58 + 'px', top: ys[index] + 'px' }" alt="" /><img class="ccplot-dot" :src="comparison ? index === 5 ? symbols.comparisonCurrent : symbols.comparisonDot : index === 5 ? symbols.current : symbols.dot" :style="{ left: x + 'px', top: ys[index] + (!comparison && index === 5 ? 2.58 : 0) + 'px' }" alt="" /><span class="ccplot-label" :style="{ left: x - 6.02 + 'px' }">{{ labels[index] }}</span></template>
  </div>
</template>

<style scoped>
.ccplot { position: relative; width: 302.72px; height: 111.08px; margin: var(--space-16) auto 0; }
.ccplot img { position: absolute; display: block; max-width: none; }
.ccplot-line { left: 0; top: 0; }
.ccplot-comparison { left: 0; top: -42px; }
.ccplot-grid { position: absolute; left: 34.4px; width: 240.8px; border-top: 1px solid var(--border-line); }
.ccplot-label { position: absolute; top: 82.7px; font-size: var(--font-11); color: var(--text-secondary); }
</style>
