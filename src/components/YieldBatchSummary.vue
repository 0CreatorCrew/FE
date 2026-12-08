<script setup>
import { computed } from 'vue'
import { batchLowerLimit } from '../yieldDashboardApi'
const props = defineProps({ batch: { type: Object, required: true }, code: { type: String, required: true } })
const limit = computed(() => batchLowerLimit(props.batch))
const number = value => value == null ? '기록 없음' : `${value.toFixed(3)} %`
</script>

<template>
  <section class="card yieldsummary-card" aria-label="선택한 배치 수율">
    <h3>Code {{ code }} Batch {{ batch.no }}</h3>
    <dl class="yieldsummary-values">
      <dt>타정 수율</dt><dd>{{ number(batch.yield) }}</dd>
      <dt>{{ batch.history ? '연속 생산 하한' : '배치 하한' }}</dt><dd>{{ number(limit) }}</dd>
      <dt>상태</dt><dd>{{ batch.serverState ?? '기록 없음' }}</dd>
      <dt>시작 시각</dt><dd>{{ batch.start ?? '기록 없음' }}</dd>
      <dt>타정 완료 시각</dt><dd>{{ batch.end ?? '기록 없음' }}</dd>
    </dl>
  </section>
</template>

<style scoped>
.yieldsummary-card { border-radius: var(--radius-24); order: 4; padding: var(--space-24); }
.yieldsummary-values { display: grid; grid-template-columns: auto 1fr; gap: var(--space-12) var(--space-24); margin-top: var(--space-16); font-size: var(--font-14); }
.yieldsummary-values dt { color: var(--text-sub-strong); }
.yieldsummary-values dd { margin: 0; color: var(--text-primary); }
</style>
