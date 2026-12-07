<script setup>
import { computed, reactive, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, useLoad } from '../api'
import { submissionPath } from '../submissions'
import { monitoringTarget, reviewAndReturn } from '../qaDashboard'
import TopBar from '../components/TopBar.vue'
import ReportEditor from '../components/ReportEditor.vue'
import LoadFail from '../components/LoadFail.vue'
import QaReviewPanel from '../components/QaReviewPanel.vue'
import { QA_REVIEW, reviewLabel, createReviewActions } from '../reviews'
import { toast } from '../toast'
import { qaNotify } from '../qaNotify'
import { reportBackLink, reportNavigationState } from '../qaReportNavigation'
import { capaIdentity, QA_FOCUS_STAGE } from '../qaCapa'

const route = useRoute()
const router = useRouter()
const { data, loading, error, reload } = useLoad(() => api.qaSubmission(route.params))
const incident = computed(() => route.meta.incident)
const evidence = computed(() => route.meta.evidence)
const report = computed(() => incident.value ? data.value?.incident : data.value?.report)
const label = computed(() => evidence.value ? '연결된 근거' : incident.value ? '발생보고서' : 'RCA 보고서')
const base = computed(() => data.value ? submissionPath(data.value) : '')
const back = computed(() => reportBackLink(data.value ? capaIdentity(data.value) : route.params, incident.value ? QA_FOCUS_STAGE.INCIDENT : QA_FOCUS_STAGE.RCA, window.history.state,
  { label: '보고서 관리', to: '/qa/reports' }))
const relatedState = computed(() => reportNavigationState(data.value ? capaIdentity(data.value) : route.params, window.history.state))
const monitoring = computed(() => data.value ? monitoringTarget(data.value.report, { ...route.query, submission: data.value.id }) : '/qa/monitoring')
const notice = computed(() => incident.value ? '공정 엔지니어가 제출한 같은 제품과 배치의 발생보고서입니다. 읽기 전용입니다.' : '공정 엔지니어가 제출한 RCA 보고서입니다. 원인 근거와 미확인 사항을 검토해 주세요.')
const review = reactive({ comment: '', status: QA_REVIEW.PENDING, saving: false, processing: false, error: '' })
let actions = null
watch(data, (request) => {
  if (!request || actions) return
  Object.assign(review, request.review)
  const identity = { ...request.report, submission: request.id }
  actions = createReviewActions(review, identity, api.saveQaReviewComment, api.decideQaReview, (kind, text) => toast.show(kind, text))
})
const approvedRca = computed(() => !incident.value && !evidence.value && review.status === QA_REVIEW.APPROVED)
const locked = computed(() => review.status !== QA_REVIEW.PENDING)
async function performReview(status) {
  const done = await reviewAndReturn(actions, status, monitoring.value, (target) => router.push(target))
  if (done) await qaNotify.load()
  return done
}
</script>

<template>
  <TopBar :crumbs="[back, { label: 'Batch ' + route.params.batch }, { label }]">
    <RouterLink v-if="data" class="btn btn-lg" :to="monitoring">수율 대시보드에서 보기</RouterLink>
  </TopBar>
  <div v-if="error || (!loading && (!data || !report || evidence))" class="body">
    <LoadFail v-if="error" @retry="reload" />
    <section v-else class="card qar-empty" role="status">
      <h2>{{ !data ? '보관된 제출본이 없습니다' : evidence ? '연결된 분석 실행과 근거 정보가 없습니다' : '연결된 발생보고서가 없습니다' }}</h2>
      <p v-if="!data">이 주소의 제품, 배치, 문서, 제출 건을 확인해 주세요. 전송 완료 표시만 있는 보고서는 제출 당시 내용을 확인할 수 없습니다.</p>
      <p v-else-if="evidence">다른 실행이나 현재 최신 근거로 대신 연결하지 않습니다.</p>
      <RouterLink class="btn" :to="{ path: data ? base : '/qa/reports', query: route.query }">{{ data ? 'RCA 제출본으로 돌아가기' : '보고서 관리로 돌아가기' }}</RouterLink>
    </section>
  </div>
  <template v-else>
    <ReportEditor :report="report" :review-type="incident ? 'incident' : 'rca'" :review-context="route.params.submission" :review-open="!incident && !locked" read-only :show-completeness="!approvedRca" :notice="notice" :status-label="incident ? '읽기 전용' : reviewLabel(review)">
      <template v-if="data && !incident" #header-actions>
        <button class="btn primary" type="button" :disabled="locked || review.processing || review.saving" @click="performReview(QA_REVIEW.APPROVED)">{{ review.processing ? '처리 중' : '승인하기' }}</button>
      </template>
      <template v-if="data && !incident" #toc-footer>
        <QaReviewPanel :state="review" @edit="actions?.edit($event)" @request-changes="performReview(QA_REVIEW.CHANGES)" />
      </template>
      <template v-if="data" #related>
        <RouterLink v-if="incident" class="qar-related" :to="{ path: base, query: route.query, state: relatedState }">RCA 제출본</RouterLink>
        <RouterLink v-else class="qar-related" :to="{ path: base + '/incident', query: route.query, state: relatedState }">발생보고서</RouterLink>
        <RouterLink class="qar-related" :to="{ path: base + '/evidence', query: route.query, state: relatedState }">연결된 근거</RouterLink>
      </template>
    </ReportEditor>
  </template>
</template>

<style scoped>
.qar-related { color: var(--action-primary); text-decoration: underline; text-underline-offset: 3px; }
.qar-empty { padding: var(--space-24); display: grid; justify-items: start; gap: var(--space-16); color: var(--text-sub-strong); }
.qar-empty h2 { font-size: var(--font-18); color: var(--text-primary); }
</style>
