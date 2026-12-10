<script setup>
import { computed, onBeforeUnmount, reactive, watch } from 'vue'
import { auth, AUTH_STATE } from '../auth'
import { api } from '../api'
import { role } from '../role'
import { createServerIncidentState, emptyIncidentState } from '../incidentReportState'
import { canApproveServerIncident } from '../incidentReportData'
import { incidentApprovalNotice } from '../incidentApproval'
const props = defineProps({ card: { type: Object, required: true } })
const emit = defineEmits(['approved'])
const state = reactive(emptyIncidentState())
const session = () => ({ key: JSON.stringify([auth.user?.personId, auth.user?.role, auth.version(), auth.status, auth.pending, auth.reloading, auth.recoverable, role.value]), actor: role.value,
  ready: role.value === 'process' && auth.user?.role === role.value && !!auth.user.personId && auth.status === AUTH_STATE.READY && !auth.pending && !auth.reloading && !auth.recoverable })
const actions = createServerIncidentState(state, api, session)
const identity = computed(() => {
  const card = props.card, incident = card.incident
  return card.real && Number.isSafeInteger(incident?.incident_id) && incident.incident_id > 0 && card.code && card.no && incident.incident_no
    ? { incidentId: incident.incident_id, code: card.code, batch: card.no, docNo: incident.incident_no } : null
})
let active = true
watch(() => JSON.stringify([identity.value, session().key]), () => {
  if (identity.value && session().ready) void actions.open(identity.value)
  else actions.dispose()
}, { immediate: true, flush: 'sync' })
onBeforeUnmount(() => { active = false; actions.dispose() })
const canApprove = computed(() => session().ready && !state.approvalBlocked && canApproveServerIncident(state.report, role.value))
const notice = computed(() => incidentApprovalNotice(state))
async function approve() {
  if (!canApprove.value || state.loading || state.approving) return
  const key = JSON.stringify([identity.value, session().key])
  const result = await actions.approve()
  if (result && active && key === JSON.stringify([identity.value, session().key])) emit('approved')
}
</script>
<template>
  <div class="dincident-approval">
    <button v-if="!state.report?.incidentApproved && (canApprove || state.loading)" class="btn primary btn-lg" type="button" :disabled="!canApprove || state.approving || state.loading" @click="approve">{{ state.approving ? '승인 중' : '승인하기' }}</button>
    <span v-if="notice" role="status">{{ notice }}</span>
    <span v-if="state.error || state.loadError" role="alert">{{ state.error || state.loadError.message }} <button class="btn" type="button" :disabled="state.approving" @click="actions.reload()">다시 불러오기</button></span>
  </div>
</template>
<style scoped>
.dincident-approval { display: flex; align-items: center; flex-wrap: wrap; gap: var(--space-8); }
.dincident-approval [role='alert'] { color: var(--status-danger-strong); }
</style>
