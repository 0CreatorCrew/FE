import { computed, watch } from 'vue'
import { useRcaRead } from './useRcaRead'
import { REAL_RCA_READ } from './rcaReadContract'
import { yieldRcaIncident, withYieldRca, yieldRcaExternal } from './yieldRcaCard'

export function useYieldRca(card, refreshCard = () => {}, { externalOnly = false, external = () => null, owner = () => null } = {}) {
  const incident = computed(() => REAL_RCA_READ ? yieldRcaIncident(card.value) : null)
  // QA는 부모가 아직 준비되지 않았어도 자식 구독을 만들지 않는다.
  const local = externalOnly ? null : useRcaRead(() => incident.value, () => null, { awaitingRun: () => card.value?.incident?.status === 'RCA 진행 중' })
  const reader = computed(() => local ?? yieldRcaExternal(card.value, external(), owner()))
  watch(() => reader.value.progress.snapshot, (next, before) => {
    if (before?.run.status === 'running' && next?.run.status !== 'running' && next?.incident_id === incident.value) refreshCard()
  }, { flush: 'sync' })
  watch(card, (_next, before) => {
    if (!incident.value || yieldRcaIncident(before) !== incident.value) return
    if (!local) { reader.value.reload?.(); return }
    local.progress.reconnect()
    void local.reload()
  }, { flush: 'sync' })
  return computed(() => withYieldRca(card.value, reader.value, REAL_RCA_READ))
}
