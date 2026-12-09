<script setup>
import { computed } from 'vue'
import { capaQueryMetricRows } from '../capaQueryPresentation'
import { formatCapaMetric, capaMetricRows } from '../qaCapaResult'
const props = defineProps({ metric: { type: Object, required: true }, comparison: { type: Object, required: true } })
const rows = computed(() => props.comparison.points ? capaQueryMetricRows(props.metric, props.comparison) : capaMetricRows(props.metric, props.comparison))
const afterText = computed(() => props.comparison.points ? `조치 후 평균 ${formatCapaMetric(props.metric.after, props.metric.unit)}` : rows.value[1].text)
const criteria = computed(() => props.comparison.points ? [...props.metric.acceptance_criteria, props.metric.met == null ? '미판정' : props.metric.met ? '기준 충족' : '기준 미충족'].join(' / ') : undefined)
</script>

<template>
  <section class="card qcmetric" :title="criteria">
    <h3>{{ metric.causeId }} {{ metric.label }}</h3>
    <p class="qcmetric-values"><span>{{ rows[0].text }}</span><svg width="16" height="12" viewBox="0 0 16 12" fill="none" aria-label="조치 후"><path d="M1 6h13M10 2l4 4-4 4" stroke="currentColor" stroke-width="1.6" /></svg><span>{{ afterText }}</span></p>
    <div class="qcmetric-bars" :aria-label="metric.label + ' 비교'">
      <div v-for="(row, index) in rows" :key="row.key ?? row.batch" class="qcmetric-row"><span class="qcmetric-batch">Batch {{ row.batch }} {{ row.label }}</span><span class="qcmetric-track"><i :class="{ 'qcmetric-after': comparison.points ? row.after : index === 1 }" :style="{ width: row.width + '%' }"></i></span><span class="qcmetric-number">{{ row.text }}</span></div>
    </div>
  </section>
</template>

<style scoped>
.qcmetric { container: qcmetric / inline-size; min-width: 0; padding: var(--space-16); border-radius: var(--radius-16); display: flex; flex-direction: column; gap: var(--space-16); }
.qcmetric h3 { margin: 0; overflow-wrap: anywhere; font-size: var(--font-15); line-height: 1.5; font-weight: 700; }
.qcmetric-values { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-4); margin: 0; color: var(--action-primary-pressed); font-size: var(--font-20); font-weight: 700; line-height: 1.3; }
.qcmetric-values span { min-width: 0; max-width: 100%; overflow-wrap: anywhere; }
.qcmetric-values svg { flex: none; }
.qcmetric-bars { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) fit-content(45%); gap: var(--space-16) var(--space-8); }
.qcmetric-row { display: grid; grid-column: 1 / -1; grid-template-columns: subgrid; align-items: center; row-gap: var(--space-8); font-size: var(--font-11); }
.qcmetric-batch { min-width: 0; line-height: 1.5; overflow-wrap: anywhere; word-break: keep-all; }
.qcmetric-track { min-width: 0; height: 14px; display: block; }
.qcmetric-track i { height: 100%; display: block; background: var(--border-control); }
.qcmetric-track .qcmetric-after { background: var(--action-primary); }
.qcmetric-number { min-width: 0; text-align: right; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
@container qcmetric (max-width: 280px) {
  .qcmetric-bars { grid-template-columns: minmax(0, 1fr) fit-content(50%); }
  .qcmetric-batch { grid-column: 1; grid-row: 1; }
  .qcmetric-number { grid-column: 2; grid-row: 1; }
  .qcmetric-track { grid-column: 1 / -1; grid-row: 2; }
}
</style>
