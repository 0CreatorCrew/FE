<script setup>
import { computed, watchEffect } from 'vue'
import { useRoute } from 'vue-router'
import { auth, AUTH_STATE } from '../auth'
import { REAL_RCA_READ } from '../rcaReadContract'
import { INCIDENT_STATUS } from '../incidentQuery'
import { useRcaRead } from '../useRcaRead'
import { rcaDashboardIdentity, rcaDashboardResult } from '../rcaDashboard'
import { serverRcaReportTarget } from '../rcaReportNavigation'
import RcaExecutionPanel from './RcaExecutionPanel.vue'

const props = defineProps({ recordState: Object, headless: Boolean, context: Object })
const emit = defineEmits(['owner-state'])
const route = useRoute()
const identity = computed(previous => {
  const ctx = props.context, owner = ctx?.owner, id = ctx?.identity
  const valid = auth.status === AUTH_STATE.READY && !auth.pending && !auth.reloading && !auth.recoverable &&
    owner?.personId === auth.user?.personId && owner?.role === 'quality' && auth.user?.role === owner.role && owner.version === auth.version() &&
    Number.isSafeInteger(id?.incidentId) && id.incidentId > 0 && typeof id.code === 'string' && !!id.code && typeof id.batch === 'string' && !!id.batch &&
    (route.query.code == null || route.query.code === id.code) && (route.query.batch == null || route.query.batch === id.batch)
  const next = props.headless ? (REAL_RCA_READ && valid ? id : null) : REAL_RCA_READ ? rcaDashboardIdentity(props.recordState, route.query) : null
  return previous && next && previous.incidentId === next.incidentId && previous.code === next.code && previous.batch === next.batch ? previous : next
})
const awaitingRun = () => (props.context?.status ?? props.recordState?.data?.incident?.status) === INCIDENT_STATUS.RCA_RUNNING
const remote = useRcaRead(() => identity.value?.incidentId ?? null, () => null, { awaitingRun })
const result = computed(() => rcaDashboardResult(remote.data?.result, identity.value))
const waitingForRun = computed(() => awaitingRun() && !remote.progress.snapshot && !result.value?.run)
const presentation = computed(() => ({ ...remote, data: result.value && !waitingForRun.value ? { ...remote.data, result: result.value } : null,
  error: remote.error ?? (remote.data?.result && !result.value ? new Error('선택한 사건·제품·배치와 RCA 결과가 일치하지 않습니다.') : null) }))
const reportTo = computed(() => route.meta.qa && !['RCA 보고서 검토 중', 'CAPA 보고서 작성 중', 'CAPA 진행 중', '완료보고서 작성 중', '완료'].includes(props.context?.status ?? props.recordState?.data?.incident?.status) ? null : serverRcaReportTarget(presentation.value.data?.result, !!route.meta.qa, auth.user?.personId, route))
watchEffect(() => emit('owner-state', identity.value && auth.user ? {
  owner: { personId: auth.user.personId, role: auth.user.role, version: auth.version() },
  identity: identity.value, remote: presentation.value,
} : null))
</script>

<template>
  <RcaExecutionPanel v-if="identity && !headless" :key="identity.incidentId" :remote="presentation" :quality="!!route.meta.qa" :report-to="reportTo" />
</template>
