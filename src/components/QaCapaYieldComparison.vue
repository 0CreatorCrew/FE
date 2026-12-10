<script setup>
import { computed } from 'vue'
import { CAPA_YIELD_CHART, capaYieldPlot, capaYieldGain, formatCapaNumber, formatCapaMetric } from '../qaCapaResult'
import { capaQueryYieldPlot, capaQueryYieldGain } from '../capaQueryChart'
const props = defineProps({ comparison: { type: Object, required: true } })
const plot = computed(() => props.comparison.points ? capaQueryYieldPlot(props.comparison) : capaYieldPlot(props.comparison))
const chart = computed(() => plot.value.chart ?? CAPA_YIELD_CHART)
const gain = computed(() => formatCapaMetric(props.comparison.points ? capaQueryYieldGain(props.comparison) : capaYieldGain(props.comparison), '%p'))
const description = computed(() => plot.value.points.map(point => `Batch ${point.batch} ${point.label}: ${point.text}`).join(', '))
</script>

<template>
  <section class="card qcyield">
    <h2>{{ comparison.yield.label }}</h2>
    <div class="qcyield-chart-scroll">
      <p v-if="plot.empty">연결된 비교 기록이 없습니다.</p>
      <svg v-else class="qcyield-chart" :style="comparison.points ? { minWidth: Math.max(560, comparison.points.length > 3 ? chart.width : 560) + 'px' } : undefined" :viewBox="`0 0 ${chart.width} ${chart.height}`" role="img" :aria-label="description">
        <desc>세로 점선은 조치 전후 배치의 구분입니다.</desc>
        <g v-for="band in plot.bands" :key="band.x" :class="{ 'qcyield-after': band.after }">
          <rect :x="band.x" :y="band.y" :width="band.width" :height="band.height" class="qcyield-band" />
          <text :x="band.labelX" :y="chart.bandTop + 18" text-anchor="middle" class="qcyield-phase">{{ band.label }}</text>
        </g>
        <line v-if="plot.boundaryX != null" :x1="plot.boundaryX" :x2="plot.boundaryX" :y1="chart.bandTop" :y2="chart.bottom" class="qcyield-boundary" />
        <text v-if="comparison.interventionLabel" :x="plot.boundaryX" y="20" text-anchor="middle" class="qcyield-annotation">{{ comparison.interventionLabel }}</text>
        <path :d="`M${chart.left} ${chart.top}V${chart.bottom}H${chart.right}`" class="qcyield-axis" />
        <template v-if="comparison.points"><line v-for="limit in plot.limits" :key="limit.x1" :x1="limit.x1" :x2="limit.x2" :y1="limit.y" :y2="limit.y" class="qcyield-limit" /></template>
        <line v-else :x1="chart.left" :x2="chart.right" :y1="plot.limitY" :y2="plot.limitY" class="qcyield-limit" />
        <text x="12" :y="chart.top + 4" class="qcyield-tick">{{ formatCapaNumber(plot.high) }}%</text><text x="12" :y="chart.bottom" class="qcyield-tick">{{ formatCapaNumber(plot.low) }}%</text>
        <template v-if="comparison.points"><text v-for="limit in plot.limits" :key="limit.x1" :x="limit.x1 + 8" :y="limit.y - 8" class="qcyield-limit-label">수율 하한 {{ formatCapaNumber(limit.value) }}%</text></template>
        <text v-else :x="chart.left + 8" :y="plot.limitY - 8" class="qcyield-limit-label">수율 하한 {{ formatCapaNumber(comparison.yield.limit) }}%</text>
        <line v-for="segment in plot.segments" :key="segment.x1" :x1="segment.x1" :y1="segment.y1" :x2="segment.x2" :y2="segment.y2" class="qcyield-line" :class="{ 'qcyield-after': segment.after }" />
        <g v-for="point in plot.points" :key="point.order_id ?? point.batch" :class="{ 'qcyield-after': point.after }">
          <title>{{ `Batch ${point.batch} ${point.label}: ${point.text}` }}{{ point.work_end ? ` / ${point.work_end}` : '' }}</title>
          <circle v-if="point.after && point.y != null" :cx="point.x" :cy="point.y" r="12" class="qcyield-halo" />
          <circle v-if="point.y != null" :cx="point.x" :cy="point.y" r="5" class="qcyield-point" />
          <text v-if="point.y != null || comparison.points" :x="point.x" :y="point.y != null ? point.y - 16 : chart.top + 20" text-anchor="middle" class="qcyield-value">{{ point.text }}</text>
          <text :x="point.x" :y="chart.batchLabelY" text-anchor="middle">Batch {{ point.batch }} {{ point.label }}</text>
        </g>
      </svg>
    </div>
    <p v-if="!comparison.points || capaQueryYieldGain(comparison) != null" class="qcyield-change">수율 개선 {{ gain }}</p>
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
