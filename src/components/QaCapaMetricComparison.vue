<script setup>
import { computed } from 'vue'
import { capaQueryMetricRows } from '../capaQueryPresentation'
import { formatCapaMetric, capaMetricRows } from '../qaCapaResult'
import { useEntrance } from '../entrance'
const props = defineProps({ metric: { type: Object, required: true }, comparison: { type: Object, required: true } })
// 화면에 들어왔을 때 한 번만 막대가 0에서 제 길이로 자란다
const entering = useEntrance('capa-metric:' + props.metric.causeId + ':' + props.metric.label)
const rows = computed(() => props.comparison.points ? capaQueryMetricRows(props.metric, props.comparison) : capaMetricRows(props.metric, props.comparison))
const afterText = computed(() => props.comparison.points ? formatCapaMetric(props.metric.after, props.metric.unit) : rows.value[1].text)
// 조치 전과 후의 차이. 숫자가 둘 다 있을 때만 보인다
const delta = computed(() => {
  if (!Number.isFinite(props.metric.before) || !Number.isFinite(props.metric.after)) return null
  const change = Number((props.metric.after - props.metric.before).toFixed(3)) || 0
  return `${change > 0 ? '+' : ''}${formatCapaMetric(change, props.metric.unit)}`
})
// 좋아졌는지 나빠졌는지. 서버가 기준 충족 여부(met)를 주면 그것을 따르고, 없으면 값이 줄어든 쪽을 좋아진 것으로 본다(원인 지표는 클수록 나쁘다). higherIsBetter가 참이면 반대다
const verdict = computed(() => {
  if (typeof props.metric.met === 'boolean') return props.metric.met ? 'better' : 'worse'
  const { before, after } = props.metric
  if (!Number.isFinite(before) || !Number.isFinite(after) || before === after) return 'same'
  return (after < before) !== !!props.metric.higherIsBetter ? 'better' : 'worse'
})
const criteria = computed(() => props.comparison.points ? [...props.metric.acceptance_criteria, props.metric.met == null ? '미판정' : props.metric.met ? '기준 충족' : '기준 미충족'].join(' / ') : undefined)
</script>

<template>
  <section class="card qcmetric" :class="['qcmetric-' + verdict, { 'qcmetric-enter': entering }]" :title="criteria">
    <h3>{{ metric.causeId }} {{ metric.label }}<span v-if="delta" class="qcmetric-delta num">{{ delta }}</span></h3>
    <p class="qcmetric-values"><span>{{ rows[0].text }}</span><svg width="16" height="12" viewBox="0 0 16 12" fill="none" aria-label="조치 후"><path d="M1 6h13M10 2l4 4-4 4" stroke="currentColor" stroke-width="1.6" /></svg><span>{{ afterText }}</span></p>
    <div class="qcmetric-bars" :aria-label="metric.label + ' 비교'">
      <div v-for="(row, index) in rows" :key="row.key ?? row.batch" class="qcmetric-row"><span class="qcmetric-batch">Batch {{ row.batch }} {{ row.label }}</span><span class="qcmetric-track"><i :class="{ 'qcmetric-after': comparison.points ? row.after : index === 1 }" :style="{ width: row.width + '%', '--qc-step': index }"></i></span><span class="qcmetric-number">{{ row.text }}</span></div>
    </div>
  </section>
</template>

<style scoped>
.qcmetric { container: qcmetric / inline-size; min-width: 0; padding: var(--space-16); border-radius: var(--radius-16); display: flex; flex-direction: column; gap: var(--space-16); }
.qcmetric h3 { margin: 0; display: flex; align-items: center; justify-content: space-between; gap: var(--space-8); overflow-wrap: anywhere; font-size: var(--font-15); line-height: 1.5; font-weight: 700; }
.qcmetric { --qcm-tone: var(--text-sub-strong); --qcm-soft: var(--surface-muted); --qcm-before: var(--border-control); --qcm-after: var(--text-secondary); }
.qcmetric-better { --qcm-tone: var(--action-primary-pressed); --qcm-soft: var(--action-primary-tint); --qcm-before: var(--status-danger); --qcm-after: var(--action-primary); }
.qcmetric-worse { --qcm-tone: var(--status-danger-strong); --qcm-soft: var(--status-danger-surface); --qcm-before: var(--action-primary); --qcm-after: var(--status-danger); }
.qcmetric-delta { flex: none; padding: var(--space-4) var(--space-8); border-radius: var(--radius-8); background: var(--qcm-soft); color: var(--qcm-tone); font-size: var(--font-13); }
.qcmetric-values { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-4); margin: 0; color: var(--qcm-tone); font-size: var(--font-20); font-weight: 700; line-height: 1.3; }
.qcmetric-values span { min-width: 0; max-width: 100%; overflow-wrap: anywhere; }
.qcmetric-values svg { flex: none; }
.qcmetric-bars { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) fit-content(45%); gap: var(--space-16) var(--space-8); }
.qcmetric-row { display: grid; grid-column: 1 / -1; grid-template-columns: subgrid; align-items: center; row-gap: var(--space-8); font-size: var(--font-11); }
.qcmetric-batch { min-width: 0; line-height: 1.5; overflow-wrap: anywhere; word-break: keep-all; }
.qcmetric-track { min-width: 0; height: var(--space-24); display: block; border-radius: var(--radius-8); background: var(--surface-muted); overflow: hidden; }
.qcmetric-track i { height: 100%; display: block; border-radius: var(--radius-8); background: var(--qcm-before); transform-origin: left center; }
/* 추이 그래프(QaCapaPlot)와 같은 시간과 빠르기로 막대가 펴진다 */
.qcmetric-enter .qcmetric-track i { animation: qcmetric-grow 0.8s cubic-bezier(0.2, 0.8, 0.2, 1) both; }
@keyframes qcmetric-grow { from { transform: scaleX(0.02); } }
@media (prefers-reduced-motion: reduce) { .qcmetric-enter .qcmetric-track i { animation: none; transform: none; } }
.qcmetric-track .qcmetric-after { background: var(--qcm-after); }
.qcmetric-number { min-width: 0; text-align: right; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
@container qcmetric (max-width: 280px) {
  .qcmetric-bars { grid-template-columns: minmax(0, 1fr) fit-content(50%); }
  .qcmetric-batch { grid-column: 1; grid-row: 1; }
  .qcmetric-number { grid-column: 2; grid-row: 1; }
  .qcmetric-track { grid-column: 1 / -1; grid-row: 2; }
}
</style>
