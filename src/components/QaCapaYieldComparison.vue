<script setup>
import { computed } from 'vue'
import { CAPA_YIELD_CHART, capaYieldPlot, capaYieldGain, formatCapaNumber, formatCapaMetric } from '../qaCapaResult'
import { capaQueryYieldPlot, capaQueryYieldGain } from '../capaQueryChart'
import { useEntrance } from '../entrance'
const props = defineProps({ comparison: { type: Object, required: true } })
const plot = computed(() => props.comparison.points ? capaQueryYieldPlot(props.comparison) : capaYieldPlot(props.comparison))
const chart = computed(() => plot.value.chart ?? CAPA_YIELD_CHART)
const gain = computed(() => formatCapaMetric(props.comparison.points ? capaQueryYieldGain(props.comparison) : capaYieldGain(props.comparison), '%p'))
// 화면에 들어왔을 때 한 번만: 선이 왼쪽부터 그려지고 점과 값이 차례로 나타난다
const entering = useEntrance('capa-yield')
// 수율 대시보드의 가로 그래프와 같은 모양: 선 아래 옅은 면, 하한 아래로 떨어지는 구간과 일탈 점은 빨강
const marks = computed(() => plot.value.points.filter(point => point.y != null))
const deviation = computed(() => marks.value.find(point => point.label === '일탈' || point.phase === '일탈') ?? null)
// 하한선을 기준으로 위는 파랑, 아래는 빨강. 선과 면 모두 세로 그라데이션 하나로 하한선 높이에서 색이 갈린다
const limitY = computed(() => plot.value.limitY ?? plot.value.limits?.[0]?.y ?? null)
const split = computed(() => limitY.value == null ? 1 : Math.min(1, Math.max(0, (limitY.value - chart.value.top) / (chart.value.bottom - chart.value.top))))
const area = computed(() => marks.value.length > 1 && limitY.value != null ? [...marks.value.map(point => `${point.x},${point.y}`), `${marks.value.at(-1).x},${limitY.value}`, `${marks.value[0].x},${limitY.value}`].join(' ') : '')
const grid = computed(() => [0.25, 0.5, 0.75].map(step => chart.value.top + (chart.value.bottom - chart.value.top) * step))
const description = computed(() => plot.value.points.map(point => `Batch ${point.batch} ${point.label}: ${point.text}`).join(', '))
</script>

<template>
  <section class="card qcyield" :class="{ 'qcyield-enter': entering }">
    <h2>{{ comparison.yield.label }}</h2>
    <div class="qcyield-chart-scroll">
      <p v-if="plot.empty">연결된 비교 기록이 없습니다.</p>
      <svg v-else class="qcyield-chart" :style="comparison.points ? { minWidth: Math.max(560, comparison.points.length > 3 ? chart.width : 560) + 'px' } : undefined" :viewBox="`0 0 ${chart.width} ${chart.height}`" role="img" :aria-label="description">
        <desc>세로 점선은 조치 전후 배치의 구분입니다.</desc>
        <defs>
          <linearGradient id="qcyield-tone" gradientUnits="userSpaceOnUse" x1="0" x2="0" :y1="chart.top" :y2="chart.bottom"><stop offset="0" class="qcyield-above" /><stop :offset="split" class="qcyield-above" /><stop :offset="split" class="qcyield-below" /><stop offset="1" class="qcyield-below" /></linearGradient>
          <linearGradient id="qcyield-area" gradientUnits="userSpaceOnUse" x1="0" x2="0" :y1="chart.top" :y2="chart.bottom"><stop offset="0" class="qcyield-above qcyield-strong" /><stop :offset="split" class="qcyield-above qcyield-faint" /><stop :offset="split" class="qcyield-below qcyield-faint" /><stop offset="1" class="qcyield-below qcyield-strong" /></linearGradient>
        </defs>
        <line v-for="y in grid" :key="'grid' + y" :x1="chart.left" :x2="chart.right" :y1="y" :y2="y" class="qcyield-grid" />
        <g v-for="band in plot.bands" :key="band.x" :class="{ 'qcyield-after': band.after }">
          <rect :x="band.x" :y="band.y" :width="band.width" :height="band.height" class="qcyield-band" />
          <text :x="band.labelX" :y="chart.bandTop + 18" text-anchor="middle" class="qcyield-phase">{{ band.label }}</text>
        </g>
        <line v-if="plot.boundaryX != null" :x1="plot.boundaryX" :x2="plot.boundaryX" :y1="chart.bandTop" :y2="chart.bottom" class="qcyield-boundary" />
        <text v-if="comparison.interventionLabel" :x="plot.boundaryX" y="20" text-anchor="middle" class="qcyield-annotation">{{ comparison.interventionLabel }}</text>
        <polygon v-if="area" :points="area" class="qcyield-area" fill="url(#qcyield-area)" />
        <template v-if="comparison.points"><line v-for="limit in plot.limits" :key="limit.x1" :x1="limit.x1" :x2="limit.x2" :y1="limit.y" :y2="limit.y" class="qcyield-limit" /></template>
        <line v-else :x1="chart.left" :x2="chart.right" :y1="plot.limitY" :y2="plot.limitY" class="qcyield-limit" />
        <text x="12" :y="chart.top + 4" class="qcyield-tick">{{ formatCapaNumber(plot.high) }}%</text><text x="12" :y="chart.bottom" class="qcyield-tick">{{ formatCapaNumber(plot.low) }}%</text>
        <template v-if="comparison.points"><text v-for="limit in plot.limits" :key="limit.x1" :x="limit.x1 + 8" :y="limit.y - 8" class="qcyield-limit-label">하한선 {{ formatCapaNumber(limit.value) }}%</text></template>
        <text v-else :x="chart.left + 8" :y="plot.limitY - 8" class="qcyield-limit-label">하한선 {{ formatCapaNumber(comparison.yield.limit) }}%</text>
        <line v-for="(segment, index) in plot.segments" :key="segment.x1" :x1="segment.x1" :y1="segment.y1" :x2="segment.x2" :y2="segment.y2" pathLength="1" class="qcyield-line" :class="{ 'qcyield-after': segment.after }" :style="{ '--qc-step': index }" />
        <g v-for="(point, index) in plot.points" :key="point.order_id ?? point.batch" class="qcyield-mark" :class="{ 'qcyield-after': point.after, 'qcyield-dev': point === deviation }" :style="{ '--qc-step': index }">
          <title>{{ `Batch ${point.batch} ${point.label}: ${point.text}` }}{{ point.work_end ? ` / ${point.work_end}` : '' }}</title>
          <circle v-if="point.after && point.y != null" :cx="point.x" :cy="point.y" r="12" class="qcyield-halo" />
          <circle v-if="point.y != null" :cx="point.x" :cy="point.y" r="5" class="qcyield-point" />
          <text v-if="point.y != null || comparison.points" :x="point.x" :y="point.y != null ? (point === deviation ? point.y + 24 : point.y - 16) : chart.top + 20" text-anchor="middle" class="qcyield-value">{{ point.text }}</text>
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
.qcyield-band { fill: transparent; }
.qcyield-area { stroke: none; }
.qcyield-above { stop-color: var(--action-primary); }
.qcyield-below { stop-color: var(--status-danger); }
.qcyield-strong { stop-opacity: 0.5; }
.qcyield-faint { stop-opacity: 0.06; }
.qcyield-grid { stroke: var(--border-line); stroke-width: 1; }
.qcyield-chart .qcyield-phase { fill: var(--text-sub-strong); font-weight: 600; }
.qcyield-chart .qcyield-after .qcyield-phase, .qcyield-chart .qcyield-annotation { fill: var(--action-primary-pressed); }
.qcyield-limit, .qcyield-boundary { fill: none; stroke: var(--border-control); stroke-width: 1; }
.qcyield-limit { stroke-dasharray: 2 4; stroke: var(--text-secondary); }
.qcyield-boundary { stroke-dasharray: 4 4; }
.qcyield-chart .qcyield-limit-label { fill: var(--text-sub-strong); paint-order: stroke; stroke: var(--surface-muted); stroke-width: 4; stroke-linejoin: round; }
.qcyield-line { fill: none; stroke: url(#qcyield-tone); stroke-width: 3; stroke-linecap: round; }
.qcyield-point { fill: var(--surface-card); stroke: var(--action-primary); stroke-width: 2; }
.qcyield-dev .qcyield-point { fill: var(--status-danger); stroke: var(--surface-card); }
.qcyield-chart .qcyield-dev .qcyield-value { fill: var(--status-danger-strong); }
.qcyield-after .qcyield-point { stroke: var(--action-primary); stroke-width: 2.5; }
.qcyield-halo { fill: var(--action-primary); opacity: 0.12; }
.qcyield-chart .qcyield-value { fill: var(--text-strong); font-size: 14px; font-weight: 700; }
.qcyield-chart .qcyield-after .qcyield-value { fill: var(--action-primary-pressed); }
/* 들어오는 움직임: 선은 구간마다 0.35초씩 이어서 그려지고, 점과 값은 선이 닿는 때에 맞춰 나타난다 */
.qcyield-enter .qcyield-line { stroke-dasharray: 1; stroke-dashoffset: 1; animation: qcyield-draw 0.35s ease-out calc(0.25s + var(--qc-step) * 0.35s) forwards; }
.qcyield-enter .qcyield-mark circle, .qcyield-enter .qcyield-mark .qcyield-value { opacity: 0; animation: qcyield-show 0.3s ease-out calc(0.2s + var(--qc-step) * 0.35s) forwards; }
.qcyield-enter .qcyield-area { opacity: 0; animation: qcyield-band 0.6s ease-out 0.9s forwards; }
.qcyield-enter .qcyield-after .qcyield-band { opacity: 0; animation: qcyield-band 0.5s ease-out 0.1s forwards; }
.qcyield-enter .qcyield-mark .qcyield-halo { animation-name: qcyield-halo; }
@keyframes qcyield-halo { from { opacity: 0; } to { opacity: 0.12; } }
.qcyield-enter .qcyield-change { opacity: 0; animation: qcyield-show 0.3s ease-out 1.2s forwards; }
@keyframes qcyield-draw { to { stroke-dashoffset: 0; } }
@keyframes qcyield-show { from { opacity: 0; transform: translateY(var(--space-4)); } to { opacity: 1; transform: none; } }
@keyframes qcyield-band { to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .qcyield-enter .qcyield-line { animation: none; stroke-dashoffset: 0; } .qcyield-enter .qcyield-mark circle, .qcyield-enter .qcyield-mark .qcyield-value, .qcyield-enter .qcyield-after .qcyield-band, .qcyield-enter .qcyield-area, .qcyield-enter .qcyield-change { animation: none; opacity: 1; } .qcyield-enter .qcyield-halo { opacity: 0.12; } }
.qcyield-change { margin: 0; color: var(--action-primary-pressed); font-size: var(--font-12); line-height: 1.5; }
</style>
