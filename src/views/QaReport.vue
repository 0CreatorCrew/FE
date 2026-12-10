<script setup>
import { computed, reactive, watch, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, useLoad } from '../api'
import { submissionPath } from '../submissions'
import { monitoringTarget } from '../qaDashboard'
import TopBar from '../components/TopBar.vue'
import ReportEditor from '../components/ReportEditor.vue'
import LoadFail from '../components/LoadFail.vue'
import QaReviewPanel from '../components/QaReviewPanel.vue'
import { role, ROLE, sessionScope } from '../role'
import { QA_REVIEW, createReviewActions } from '../reviews'
import { toast } from '../toast'
import { qaNotify } from '../qaNotify'
import { reportBackLink, reportNavigationState, qaReportStatus, reportFromDashboard, reportDashboardTarget } from '../qaReportNavigation'
import { createReviewReturn } from '../qaReviewReturn'
import { capaIdentity, QA_FOCUS_STAGE } from '../qaCapa'

const route = useRoute()
const router = useRouter()
const entryState = reportNavigationState(route.params, window.history.state)
const sessionCurrent = sessionScope(role)
let active = true
const isCurrent = () => active && sessionCurrent()
onBeforeUnmount(() => { active = false })
const { data, loading, error, reload } = useLoad(() => api.qaSubmission(route.params))
const incident = computed(() => route.meta.incident)
const evidence = computed(() => route.meta.evidence)
const report = computed(() => incident.value ? data.value?.incident : data.value?.report)
const label = computed(() => evidence.value ? '연결된 근거' : incident.value ? '발생보고서' : 'RCA 보고서')
const base = computed(() => data.value ? submissionPath(data.value) : '')
const back = computed(() => reportBackLink(data.value ? capaIdentity(data.value) : route.params, incident.value ? QA_FOCUS_STAGE.INCIDENT : QA_FOCUS_STAGE.RCA, entryState,
  { label: '보고서 관리', to: '/qa/reports' }))
const monitoring = computed(() => data.value ? monitoringTarget(data.value.report, { ...route.query, submission: data.value.id }) : '/qa/monitoring')
const fromDashboard = computed(() => data.value && reportFromDashboard(capaIdentity(data.value), window.history.state))
const dashboard = computed(() => data.value ? reportDashboardTarget(capaIdentity(data.value), incident.value ? QA_FOCUS_STAGE.INCIDENT : QA_FOCUS_STAGE.RCA, route.query) : monitoring.value)
const review = reactive({ comment: '', status: QA_REVIEW.PENDING, saving: false, processing: false, error: '' })
const returning = reactive({ saved: false, processing: false, returning: false, error: '' })
let actions = null, reviewReturn = null
watch(data, (request) => {
  if (!isCurrent() || !request || actions) return
  Object.assign(review, request.review)
  const identity = { ...request.report, submission: request.id }
  actions = createReviewActions(review, identity, api.saveQaReviewComment, api.decideQaReview, (kind, text) => toast.show(kind, text), isCurrent)
  reviewReturn = createReviewReturn(actions, returning, target => router.push(target), isCurrent)
})
const locked = computed(() => review.status !== QA_REVIEW.PENDING)
async function performReview(status) {
  const target = status === QA_REVIEW.APPROVED ? monitoring.value : back.value.to
  const done = await reviewReturn?.perform(status, target)
  if (isCurrent() && returning.saved) void qaNotify.load()
  return done
}
</script>

<template>
  <TopBar :crumbs="[back, { label: 'Batch ' + route.params.batch }, { label }]">
    <RouterLink v-if="data && !fromDashboard" class="btn btn-lg" :to="dashboard">수율 대시보드에서 보기</RouterLink>
  </TopBar>
  <div v-if="error || (!loading && (!data || !report || evidence))" class="body">
    <LoadFail v-if="error" :error="error" @retry="reload" />
    <section v-else class="card qar-empty" role="status">
      <h2>{{ !data ? '보관된 제출본이 없습니다' : evidence ? '연결된 분석 실행과 근거 정보가 없습니다' : '연결된 발생보고서가 없습니다' }}</h2>
      <p v-if="!data">이 주소의 제품, 배치, 문서, 제출 건을 확인해 주세요. 전송 완료 표시만 있는 보고서는 제출 당시 내용을 확인할 수 없습니다.</p>
      <p v-else-if="evidence">다른 실행이나 현재 최신 근거로 대신 연결하지 않습니다.</p>
      <RouterLink class="btn" :to="{ path: data ? base : '/qa/reports', query: route.query }">{{ data ? 'RCA 제출본으로 돌아가기' : '보고서 관리로 돌아가기' }}</RouterLink>
    </section>
  </div>
  <template v-else>
    <ReportEditor :report="report" :review-type="incident ? 'incident' : 'rca'" :review-context="route.params.submission" :actor="ROLE.QUALITY" :preview-only="!incident" read-only :show-completeness="false" notice="" :status-label="qaReportStatus(data, review, incident)">
      <template v-if="returning.error" #feedback>
        <section class="card qar-return" role="alert"><p>{{ returning.error }}</p><button class="btn" type="button" :disabled="returning.returning" @click="reviewReturn?.retry()">{{ returning.returning ? '돌아가는 중' : '업무 화면으로 돌아가기' }}</button></section>
      </template>
      <template v-if="data && !incident" #header-actions>
        <button class="btn primary" type="button" :disabled="locked || review.processing || review.saving" @click="performReview(QA_REVIEW.APPROVED)">{{ review.processing ? '처리 중' : '승인하기' }}</button>
      </template>
      <template v-if="data && !incident" #toc-footer>
        <QaReviewPanel :state="review" @edit="actions?.edit($event)" @request-changes="performReview(QA_REVIEW.CHANGES)" />
      </template>
    </ReportEditor>
  </template>
</template>

<style scoped>
.qar-return { padding: var(--space-16); display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-12); color: var(--text-primary); }
.qar-empty { padding: var(--space-24); display: grid; justify-items: start; gap: var(--space-16); color: var(--text-sub-strong); }
.qar-empty h2 { font-size: var(--font-18); color: var(--text-primary); }
</style>
