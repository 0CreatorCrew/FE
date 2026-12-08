<script setup>
import { computed, reactive, watch, onBeforeUnmount } from 'vue'
import { processReportBackLink, processReportFromDashboard, processDashboardTarget, processReportTarget } from '../processReportNavigation'
import { ROLE } from '../role'
import { useRoute, useRouter } from 'vue-router'
import { createRevisionActions } from '../rcaRevisionActions'
import { RCA_REVISION_STATUS } from '../status'
import { REVISION_AGENT, revisionStatus } from '../rcaRevision'
import { toast } from '../toast'
import { notify } from '../notify'
import QaReviewPanel from '../components/QaReviewPanel.vue'
import { api, useLoad } from '../api'
import TopBar from '../components/TopBar.vue'
import ReportEditor from '../components/ReportEditor.vue'

// 조사 보고서 초안. 공정 엔지니어가 검토해 품질 담당자에게 보낸다.
const route = useRoute()
const batch = computed(() => Number(route.params.batch))
const router = useRouter()
const { data, loading, error, reload } = useLoad(() => api.processRcaReport(batch.value, route.query))
watch(() => [route.params.batch, route.query.code, route.query.docNo, route.query.revision], () => { actions?.dispose(); state.locked = true; void reload() })
const state = reactive({ record: null, form: null, locked: false, touched: new Set(), running: false, runFailed: false, saving: false, submitting: false, error: '' })
let actions = null
watch(data, value => {
  actions?.dispose()
  actions = null
  if (!value?.revision) return
  Object.assign(state, { record: value.revision, form: JSON.parse(JSON.stringify(value.report)), locked: value.locked,
    touched: new Set(), running: false, runFailed: false, saving: false, submitting: false, error: value.revision.agent.error })
  actions = createRevisionActions(state, api, (kind, message) => toast.show(kind, message), () => { void notify.load(); void router.push(back.value.to) })
  if (!state.locked && [REVISION_AGENT.IDLE, REVISION_AGENT.RUNNING].includes(state.record.agent.status)) void actions.run()
})
onBeforeUnmount(() => actions?.dispose())
const report = computed(() => data.value?.revision ? state.form : data.value?.report)
const busy = computed(() => state.saving || state.submitting)
const status = computed(() => state.locked ? RCA_REVISION_STATUS.SUBMITTED : state.running ? RCA_REVISION_STATUS.GENERATING : state.record ? revisionStatus(state.record) : '')
const back = computed(() => processReportBackLink(report.value, window.history.state))
const fromDashboard = computed(() => processReportFromDashboard(report.value, window.history.state))
const dashboard = computed(() => processDashboardTarget(report.value, 'rca', route.query))
const analysis = computed(() => processReportTarget(report.value, '/rca/' + batch.value, route, window.history.state))
</script>

<template>
  <TopBar :crumbs="[back, { label: 'Batch ' + batch }, { label: 'RCA 보고서' }]">
    <RouterLink v-if="data && !fromDashboard" class="btn btn-lg" :to="dashboard">수율 대시보드에서 보기</RouterLink>
    <RouterLink class="btn btn-lg" :to="analysis">RCA 분석 보기</RouterLink>
  </TopBar>
  <ReportEditor :report="report" :actor="ROLE.PROCESS" review-type="rca" :error="error" :managed="!!data?.revision" :read-only="data?.revision ? state.locked : !!data?.locked" :busy="busy" :status-label="data?.revision ? status : data?.status" :failed="Boolean(error) || (!loading && !report)" @retry="reload" @edit-row="actions?.edit($event)" @save-row="actions?.save()">
    <template v-if="data?.revision" #header-actions>
      <button v-if="!state.locked" class="btn" type="button" :disabled="busy" @click="actions?.save()">{{ state.saving ? '저장 중' : '임시저장' }}</button>
      <button class="btn primary" type="button" :disabled="state.locked || busy || state.running" @click="actions?.submit()">{{ state.submitting ? '보내는 중' : '품질 담당자에게 보내기' }}</button>
    </template>
    <template v-if="data?.revision" #toc-footer>
      <QaReviewPanel :state="state.record.source.review" read-only>
        <span class="rcarevision-status" role="status">{{ status }}</span>
        <span v-if="state.error" class="rcarevision-error" role="alert">{{ state.error }}</span>
        <button v-if="!state.locked && (state.record.agent.status === REVISION_AGENT.FAILED || state.runFailed)" class="btn" type="button" :disabled="busy || state.running" @click="actions?.run()">보완 다시 시도</button>
      </QaReviewPanel>
    </template>
  </ReportEditor>
</template>

<style scoped>
.rcarevision-status { color: var(--text-sub-strong); font-size: var(--font-12); }
.rcarevision-error { color: var(--status-danger-strong); font-size: var(--font-13); white-space: pre-wrap; overflow-wrap: anywhere; }
</style>
