<script setup>
import { computed } from 'vue'
import { api } from '../api'
import { useCapaQueryLoad } from '../useCapaQuery'
import { capaEvidenceIdentity, capaEvidenceDocument } from '../capaEvidence'
import QaCapaPreview from './QaCapaPreview.vue'
const props = defineProps({ result: { type: Object, required: true }, evidence: { type: Object, required: true } })
defineEmits(['close'])
const selected = computed(() => [props.result.incident_id, props.evidence.ref])
const load = useCapaQueryLoad(selected, async signal => {
  const identity = capaEvidenceIdentity(props.result, props.evidence)
  if (identity.kind === 'rca') {
    const report = await api.serverRcaReport(identity, { signal })
    if (!report?.realRcaReport || report.incidentId !== identity.incidentId || report.code !== identity.code || report.batch !== identity.batch) throw new Error('근거 RCA의 사건·제품·배치가 일치하지 않습니다')
    return { report }
  }
  const card = await api.yieldBatchCard({ code: identity.code, batch: identity.batch, signal })
  if (!card || card.code !== identity.code || card.no !== identity.batch) throw new Error('해당 배치의 실제 기록을 확인하지 못했습니다')
  return { card }
})
const document = computed(() => capaEvidenceDocument(props.result, props.evidence))
</script>
<template>
  <QaCapaPreview :report="load.data.value?.report" :document="document" :subtitle="document.subtitle" compact :query-loading="load.loading.value" :query-error="load.error.value" :report-status="load.data.value?.report?.status" report-notice="동일 사건의 실제 RCA 보고서를 읽기 전용으로 확인합니다." @retry="load.reload" @close="$emit('close')" />
</template>
