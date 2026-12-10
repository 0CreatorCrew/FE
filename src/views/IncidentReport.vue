<script setup>
import { computed, reactive, watch, onBeforeUnmount } from 'vue'
import { useRoute, useRouter, onBeforeRouteLeave, onBeforeRouteUpdate } from 'vue-router'
import { api, useLoad } from '../api'
import { flow } from '../flow'
import { agent } from '../agent'
import { ROLE, role } from '../role'
import { toast } from '../toast'
import { createIncidentActions } from '../incidentReport'
import { REAL_INCIDENT_REPORT } from '../incidentReportConfig'
import { canApproveServerIncident, canEditServerIncident } from '../incidentReportData'
import { incidentApprovalNotice, incidentApprovalDestination } from '../incidentApproval'
import { useServerIncidentReport } from '../useServerIncidentReport'
import { serverIncidentBack, serverIncidentDashboard } from '../incidentReportNavigation'
import { auth } from '../auth'
import { processReportBackLink, processReportFromDashboard, processDashboardTarget } from '../processReportNavigation'
import TopBar from '../components/TopBar.vue'
import ReportEditor from '../components/ReportEditor.vue'

const route = useRoute(), router = useRouter()
const realMode = REAL_INCIDENT_REPORT || route.meta.serverIncident === true
const server = realMode ? useServerIncidentReport(route) : null
const batch = computed(() => realMode ? server.state.report?.batch ?? route.query.batch ?? '' : Number(route.params.batch))
const mock = useLoad(() => realMode ? Promise.resolve(null) : api.incidentReport(batch.value))
const data = computed(() => realMode ? server.state.report : mock.data.value)
const loading = computed(() => realMode ? server.state.loading : mock.loading.value)
const error = computed(() => realMode ? server.state.loadError : mock.error.value)
const reload = () => realMode ? server.actions.reload() : mock.reload()
const state = server?.state ?? reactive({ report: null, dirty: false, editVersion: 0, processing: false, error: '' })
watch(batch, () => { if (!realMode) { state.report = null; reload() } })
let mounted = true, actions = server?.actions
onBeforeUnmount(() => { mounted = false })
watch(data, report => {
  if (realMode) return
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
const back = computed(() => realMode ? serverIncidentBack(state.report, route, window.history.state, auth.user?.personId) : processReportBackLink(state.report, window.history.state, 'incident'))
const fromDashboard = computed(() => realMode ? back.value.to.path.includes('monitoring') : processReportFromDashboard(state.report, window.history.state))
const dashboard = computed(() => realMode ? state.report && serverIncidentDashboard(state.report, route.meta.qa) : processDashboardTarget(state.report, 'incident', route.query))
const readOnly = computed(() => realMode ? !canEditServerIncident(state.report, role.value) : !!state.report?.incidentApproved || role.value !== ROLE.PROCESS)
const canApprove = computed(() => !realMode || (!state.approvalBlocked && canApproveServerIncident(state.report, role.value)))
const approvalNotice = computed(() => realMode ? incidentApprovalNotice(state) : '')
const retryRead = computed(() => state.approvalBlocked || state.needsRefresh || readOnly.value || (state.approvalFailed && !state.dirty))
async function approveReport() {
  if (!realMode) return actions?.approve()
  const owner = JSON.stringify([auth.user?.personId, auth.version(), role.value]), path = route.fullPath
  const current = () => mounted && path === route.fullPath && owner === JSON.stringify([auth.user?.personId, auth.version(), role.value])
  const result = await actions.approve()
  if (!result || !current()) return
  const target = incidentApprovalDestination(state, role.value)
  if (!target) return
  try {
    const failure = await router.push(target)
    if (failure && current()) state.error = '승인은 반영됐지만 대시보드로 이동하지 못했습니다.'
  } catch { if (current()) state.error = '승인은 반영됐지만 대시보드로 이동하지 못했습니다.' }
}
async function save() {
  try { await actions?.save() } catch { /* 입력과 저장 오류를 남겨 재시도한다. */ }
}
async function leaveReport() {
  if (realMode) return actions.leave()
  if (state.processing && !state.report?.incidentApproved) return false
  try { await actions?.save(); return true } catch { return false }
}
onBeforeRouteLeave(leaveReport)
onBeforeRouteUpdate(leaveReport)
</script>

<template>
  <TopBar :crumbs="[back, { label: 'Batch ' + batch }, { label: '발생 보고서' }]"><RouterLink v-if="state.report && !fromDashboard" class="btn btn-lg" :to="dashboard">수율 대시보드에서 보기</RouterLink></TopBar>
  <ReportEditor :key="realMode ? route.params.incidentId ?? route.params.batch : batch" :report="state.report" :actor="realMode ? role.value : ROLE.PROCESS" review-type="incident" managed :read-only="readOnly" :status-label="realMode ? state.report?.status : undefined" :busy="realMode ? state.approvalPosting || state.approvalBlocked : state.processing" :failed="Boolean(error) || (!loading && !data)" :error="error" @retry="reload" @edit-row="actions?.edit($event)" @save-row="save">
    <template #header-actions>
      <button v-if="state.report && !state.report.incidentApproved && role.value === ROLE.PROCESS && canApprove" class="btn primary" type="button" :disabled="!canApprove || state.approving || (!realMode && state.processing)" :title="realMode && !canApprove ? '서버의 최초 승인 권한이 필요합니다. 승인된 사건의 RCA 재시작은 지원하지 않습니다.' : undefined" @click="approveReport">{{ state.approving || (!realMode && state.processing) ? '승인 중' : '승인하기' }}</button>
    </template>
    <template #feedback>
      <p v-if="approvalNotice" role="status">{{ approvalNotice }}</p>
      <p v-if="state.error" class="incident-save-error" role="alert">{{ state.error }} <button class="btn" type="button" :disabled="state.processing || state.approving" @click="retryRead ? reload() : save()">{{ retryRead ? '다시 불러오기' : '다시 저장' }}</button></p>
    </template>
  </ReportEditor>
</template>

<style scoped>
.incident-save-error { color: var(--status-danger-strong); margin: 0 0 var(--space-16); }
</style>
