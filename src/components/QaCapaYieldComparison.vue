<script setup>
import { computed } from 'vue'
import { CAPA_YIELD_CHART, capaYieldPlot, capaYieldGain, formatCapaNumber, formatCapaMetric } from '../qaCapaResult'
const props = defineProps({ comparison: { type: Object, required: true } })
const chart = CAPA_YIELD_CHART
const plot = computed(() => capaYieldPlot(props.comparison))
const gain = computed(() => formatCapaMetric(capaYieldGain(props.comparison), '%p'))
const description = computed(() => plot.value.points.map(point => `Batch ${point.batch} ${point.label}: ${point.text}`).join(', '))
</script>

<template>
  <section class="card qcyield">
    <h2>{{ comparison.yield.label }}</h2>
    <div class="qcyield-chart-scroll">
      <svg class="qcyield-chart" :viewBox="`0 0 ${chart.width} ${chart.height}`" role="img" :aria-label="description">
        <desc>세로 점선은 조치 전후 배치의 구분입니다.</desc>
        <g v-for="band in plot.bands" :key="band.label" :class="{ 'qcyield-after': band.after }">
          <rect :x="band.x" :y="band.y" :width="band.width" :height="band.height" class="qcyield-band" />
          <text :x="band.labelX" :y="chart.bandTop + 18" text-anchor="middle" class="qcyield-phase">{{ band.label }}</text>
        </g>
        <line :x1="plot.boundaryX" :x2="plot.boundaryX" :y1="chart.bandTop" :y2="chart.bottom" class="qcyield-boundary" />
        <text v-if="comparison.interventionLabel" :x="plot.boundaryX" y="20" text-anchor="middle" class="qcyield-annotation">{{ comparison.interventionLabel }}</text>
        <path :d="`M${chart.left} ${chart.top}V${chart.bottom}H${chart.right}`" class="qcyield-axis" />
        <line :x1="chart.left" :x2="chart.right" :y1="plot.limitY" :y2="plot.limitY" class="qcyield-limit" />
        <text x="12" :y="chart.top + 4" class="qcyield-tick">{{ formatCapaNumber(plot.high) }}%</text><text x="12" :y="chart.bottom" class="qcyield-tick">{{ formatCapaNumber(plot.low) }}%</text>
        <text :x="chart.left + 8" :y="plot.limitY - 8" class="qcyield-limit-label">수율 하한 {{ formatCapaNumber(comparison.yield.limit) }}%</text>
        <line v-for="segment in plot.segments" :key="segment.x1" :x1="segment.x1" :y1="segment.y1" :x2="segment.x2" :y2="segment.y2" class="qcyield-line" :class="{ 'qcyield-after': segment.after }" />
        <g v-for="point in plot.points" :key="point.batch" :class="{ 'qcyield-after': point.after }">
          <circle v-if="point.after && point.y != null" :cx="point.x" :cy="point.y" r="12" class="qcyield-halo" />
          <circle v-if="point.y != null" :cx="point.x" :cy="point.y" r="5" class="qcyield-point" />
          <text v-if="point.y != null" :x="point.x" :y="point.y - 16" text-anchor="middle" class="qcyield-value">{{ point.text }}</text>
          <text :x="point.x" :y="chart.batchLabelY" text-anchor="middle">Batch {{ point.batch }} {{ point.label }}</text>
        </g>
      </svg>
    </div>
    <p class="qcyield-change">수율 개선 {{ gain }}</p>
  </section>
</template>

<style scoped>
.qcyield { min-width: 0; padding: var(--space-16) var(--space-20); border-radius: var(--radius-14); display: flex; flex-direction: column; gap: var(--space-8); }
.qcyield h2 { margin: 0; font-size: var(--font-18); line-height: 1.4; font-weight: 700; }
.qcyield-chart-scroll { min-width: 0; overflow-x: auto; }
.qcyield-chart { display: block; width: 100%; min-width: 560px; height: auto; }
.qcyield-chart text { fill: var(--text-primary); font-size: 11px; }
.qcyield-chart .qcyield-tick { fill: var(--text-secondary); }
.qcyield-band { fill: var(--surface-muted); }
.qcyield-after .qcyield-band { fill: var(--action-primary-tint); }
.qcyield-chart .qcyield-phase { fill: var(--text-sub-strong); font-weight: 600; }
.qcyield-chart .qcyield-after .qcyield-phase, .qcyield-chart .qcyield-annotation { fill: var(--action-primary-pressed); }
.qcyield-axis, .qcyield-limit, .qcyield-boundary { fill: none; stroke: var(--border-control); stroke-width: 1; }
.qcyield-limit, .qcyield-boundary { stroke-dasharray: 4 4; }
.qcyield-chart .qcyield-limit-label { fill: var(--text-sub-strong); paint-order: stroke; stroke: var(--surface-muted); stroke-width: 4; stroke-linejoin: round; }
.qcyield-line { fill: none; stroke: var(--text-strong); stroke-width: 2; }
.qcyield-line.qcyield-after { stroke: var(--action-primary); }
.qcyield-point { fill: var(--surface-card); stroke: var(--text-strong); stroke-width: 2; }
.qcyield-after .qcyield-point { stroke: var(--action-primary); stroke-width: 2.5; }
.qcyield-halo { fill: var(--action-primary); opacity: 0.12; }
.qcyield-chart .qcyield-value { fill: var(--text-strong); font-size: 14px; font-weight: 700; }
.qcyield-chart .qcyield-after .qcyield-value { fill: var(--action-primary-pressed); }
.qcyield-change { margin: 0; color: var(--action-primary-pressed); font-size: var(--font-12); line-height: 1.5; }
</style>
