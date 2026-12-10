<script setup>
import { computed, ref } from 'vue'
import { rcaSeriesPlot } from '../rcaSeries'
import { useRise } from '../useRise'
import { useSeen } from '../useSeen'
const props = defineProps({ chart: { type: Object, required: true } })
const plot = computed(() => rcaSeriesPlot(props.chart))
// 눈금이 먼저 보이고, 가운데의 한 줄에서 시작해 점이 왼쪽부터 차례로 제 값으로 간다(수율 대시보드의 차트와 같은 움직임).
// 차트가 화면에 들어왔을 때 시작한다(아래쪽에 있어 안 보이는 동안 미리 끝나 버리지 않게)
const rise = useRise({ auto: false })
const root = ref(null)
useSeen(root, () => rise.play())
const MID = 93
const lift = (y, i) => MID + (y - MID) * rise(i, plot.value.points.length)
// 선의 꼭짓점은 가로 자리로 어느 점인지 찾아, 그 점과 같은 때에 움직이게 한다
const indexAt = x => plot.value.points.findIndex(point => String(point.x) === x)
const liftPath = d => d.replace(/([ML])(\S+) (\S+)/g, (_, kind, x, y) => kind + x + ' ' + lift(Number(y), Math.max(0, indexAt(x))).toFixed(1))
const hot = point => point.focus && (!props.chart.real || props.chart.used.length > 0)
const valueText = value => value == null ? '기록 없음' : value.toLocaleString('ko-KR', { maximumFractionDigits: 20 })
</script>

<template>
  <p v-if="!plot.points.some(point => point.y !== null)" ref="root" class="rp-plot-empty">기록 없음</p>
  <svg v-else ref="root" viewBox="0 0 352 136" preserveAspectRatio="xMidYMid meet" role="img" :aria-label="`${chart.name}: ${plot.points.map(point => `Batch ${point.batch} ${valueText(point.value)}`).join(', ')} ${chart.unit ?? ''}`">
    <text x="16" y="14" class="rp-unit">{{ chart.unit }}</text>
    <g class="rp-grid"><line x1="39" x2="319" y1="22" y2="22" /><line x1="39" x2="319" y1="61" y2="61" /><line x1="39" x2="319" y1="100" y2="100" /></g>
    <g transform="translate(0 -32)">
      <path :d="liftPath(plot.base)" class="rp-line" />
      <path :d="liftPath(plot.focus)" class="rp-line hot" />
      <template v-for="(point, i) in plot.points" :key="i">
        <circle v-if="point.y !== null" class="rp-dot" :cx="point.x" :cy="lift(point.y, i)" :r="point.focus ? 4 : 3.5" :class="{ hot: hot(point) }"><title>Batch {{ point.batch }}: {{ valueText(point.value) }} {{ chart.unit }}</title></circle>
      </template>
    </g>
    <text v-for="(point, i) in plot.points" :key="i" :x="point.x" y="124" text-anchor="middle" class="rp-bx" :class="{ hot: hot(point) }">{{ point.batch }}</text>
  </svg>
</template>

<style scoped>
svg { display: block; width: 100%; height: auto; margin-top: 6px; }
.rp-unit { font-size: 13px; fill: var(--text-secondary); }
.rp-grid line { stroke: var(--border-line); stroke-width: 1; }
.rp-line { fill: none; stroke: var(--action-primary); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.rp-line.hot { stroke: var(--status-danger); }
.rp-dot { fill: var(--surface-card); stroke: var(--action-primary); stroke-width: 2; }
.rp-dot.hot { fill: var(--status-danger); stroke: rgba(240, 68, 82, 0.18); stroke-width: 9; paint-order: stroke; }
.rp-bx { font-size: 13px; fill: var(--text-secondary); }
.rp-bx.hot { fill: var(--status-danger-strong); }
.rp-plot-empty { padding: var(--space-24); color: var(--text-secondary); font-size: var(--font-14); }
</style>
