<script setup>
import { computed, reactive, watch, onBeforeUnmount } from 'vue'
import { useRoute, useRouter, onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { api, useLoad } from '../api'
import { flow } from '../flow'
import { agent } from '../agent'
import { ROLE, role } from '../role'
import { toast } from '../toast'
import { createIncidentActions } from '../incidentReport'
import { processReportBackLink, processReportFromDashboard, processDashboardTarget } from '../processReportNavigation'
import TopBar from '../components/TopBar.vue'
import ReportEditor from '../components/ReportEditor.vue'

const route = useRoute(), router = useRouter()
const batch = computed(() => Number(route.params.batch))
const { data, loading, error, reload } = useLoad(() => api.incidentReport(batch.value))
const state = reactive({ report: null, dirty: false, editVersion: 0, processing: false, error: '' })
watch(batch, () => { state.report = null; reload() })
let mounted = true, actions
onBeforeUnmount(() => { mounted = false })
watch(data, report => {
  state.report = report ? JSON.parse(JSON.stringify(report)) : null
  state.dirty = false; state.processing = false; state.error = ''; state.editVersion = 0
  const selectedBatch = batch.value
  actions = createIncidentActions(state, api, () => mounted && selectedBatch === batch.value && role.value === ROLE.PROCESS, async result => {
    flow.confirmed = true
    toast.show('ok', result.doneToast)
    if (result.startAgent) agent.start(result.startAgent)
    await router.push(processReportBackLink(result, window.history.state, 'incident').to)
  })
})
const back = computed(() => processReportBackLink(state.report, window.history.state, 'incident'))
const fromDashboard = computed(() => processReportFromDashboard(state.report, window.history.state))
const dashboard = computed(() => processDashboardTarget(state.report, 'incident', route.query))
async function save() {
  try { await actions?.save() } catch { /* 입력과 저장 오류를 남겨 재시도한다. */ }
}
async function leaveReport() {
  if (state.processing && !state.report?.incidentApproved) return false
  try { await actions?.save(); return true } catch { return false }
}
onBeforeRouteLeave(leaveReport)
onBeforeRouteUpdate(leaveReport)
</script>

<template>
  <TopBar :crumbs="[back, { label: 'Batch ' + batch }, { label: '발생 보고서' }]"><RouterLink v-if="state.report && !fromDashboard" class="btn btn-lg" :to="dashboard">수율 대시보드에서 보기</RouterLink></TopBar>
  <ReportEditor :key="batch" :report="state.report" :actor="ROLE.PROCESS" review-type="incident" managed :read-only="!!state.report?.incidentApproved || role.value !== ROLE.PROCESS" :busy="state.processing" :failed="Boolean(error) || (!loading && !data)" :error="error" @retry="reload" @edit-row="actions?.edit($event)" @save-row="save">
    <template #header-actions>
      <button v-if="state.report && !state.report.incidentApproved && role.value === ROLE.PROCESS" class="btn primary" type="button" :disabled="state.processing" @click="actions?.approve()">{{ state.processing ? '승인 중' : '승인하기' }}</button>
    </template>
    <template #feedback>
      <p v-if="state.error" class="incident-save-error" role="alert">{{ state.error }} <button class="btn" type="button" :disabled="state.processing" @click="save">다시 저장</button></p>
    </template>
  </ReportEditor>
</template>

<style scoped>
.incident-save-error { color: var(--status-danger-strong); margin: 0 0 var(--space-16); }
</style>
