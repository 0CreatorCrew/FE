<script setup>
import { useSidebarCaseDisplayed } from '../useSidebarHistory'
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, useLoad } from '../api'
import { useQaCapa } from '../useQaCapa'
import { capaBackLink } from '../qaDashboard'
import { CAPA_STATE, CAPA_ACTION } from '../qaCapa'
import { QA_REVIEW } from '../reviews'
import { capaApprovalButton } from '../qaCapaView'
import TopBar from '../components/TopBar.vue'
import LoadFail from '../components/LoadFail.vue'
import Sk from '../components/Sk.vue'
import { skCount, skSeen } from '../skCount'
import QaCapaState from '../components/QaCapaState.vue'
import QaCapaDetail from '../components/QaCapaDetail.vue'
import '../styles/rcaAnalysis.css'
import { hasCapaResult, capaEvaluationTarget } from '../qaCapaResult'
import { isCapaEvaluationCompleted } from '../qaCapaEvaluation'
import QaCapaReportLink from '../components/QaCapaReportLink.vue'
import { qaReportProgress } from '../qaCompletionReport'

const route = useRoute(), router = useRouter()
function choose(cause) { router.replace({ query: { ...route.query, capaCause: route.query.capaCause === cause ? undefined : cause } }) }
const { data: request, loading, error, reload } = useLoad(() => route.params.submission ? api.qaSubmission(route.params) : Promise.resolve(null))
const { state, load, perform } = useQaCapa(request)
useSidebarCaseDisplayed(() => state.record, () => loading.value || state.loading, () => error.value || state.error, () => false)
const approved = computed(() => request.value?.review.status === QA_REVIEW.APPROVED)
const ready = computed(() => state.record?.status === CAPA_STATE.READY)
const approval = computed(() => capaApprovalButton(state))
const visible = computed(() => [CAPA_STATE.READY, CAPA_STATE.ACTIVE].includes(state.record?.status))
const showState = computed(() => !approved.value || !!state.error || !visible.value)
const back = computed(() => capaBackLink(request.value, route.query, window.history.state))
const completed = computed(() => isCapaEvaluationCompleted(state.record))
const progress = computed(() => qaReportProgress(state.record))
const evaluationTarget = computed(() => completed.value ? capaEvaluationTarget(state.record, route.query, window.history.state) : null)
function approve() {
  if (approval.value.disabled) return
  if (hasCapaResult(state.record)) router.push(capaEvaluationTarget(state.record, route.query, window.history.state))
  else perform(CAPA_ACTION.APPROVE)
}
// 이 화면은 CAPA 상태에 따라 높이가 크게 다르다. 다음에 같은 높이의 스켈레톤을 그리려고, 다 그려진 뒤의 높이를 적어 둔다
// 빈 화면(고른 건 없음)은 스켈레톤을 띄우지 않으므로 적지 않는다. 좁은 폭에서는 글이 두 줄이 되어 높이가 다르므로 폭마다 따로 적는다
const body = ref(null)
const heightKey = () => 'qcapa-height:' + window.innerWidth
// 폭 360 이하에서만 글이 두 줄이 된다(폭 390에서 480 사이는 넓은 폭과 같은 134)
const narrow = () => window.innerWidth <= 375
watch([loading, () => state.loading], async ([first, second]) => { if (first || second) return; await nextTick(); skSeen(heightKey(), Math.round(body.value?.querySelector('.ccapav-panel')?.offsetHeight ?? 0), 4000) }, { immediate: true, flush: 'post' })
</script>

<template>
  <TopBar :crumbs="[{ label: back.label, to: back.to }, { label: request ? 'Batch ' + request.report.batch : '연결된 RCA 확인' }]">
    <RouterLink v-if="progress.showEvaluation" class="btn btn-lg" :to="evaluationTarget">평가 내용 보기</RouterLink>
    <button v-if="ready" class="btn btn-lg" type="button" :disabled="state.processing || state.loading || !!state.error" @click="perform(CAPA_ACTION.REANALYZE)">다시 분석</button><button v-if="approval.visible" class="btn btn-lg" :class="{ primary: approval.primary }" type="button" :disabled="approval.disabled" @click="approve">{{ approval.label }}</button>
    <QaCapaReportLink v-if="completed" :record="state.record" />
  </TopBar>
  <div ref="body" class="body">
    <LoadFail v-if="error" :error="error" @retry="reload" />
    <Sk v-else-if="loading || (!!request && state.loading && !state.record && !state.error)" :h="skCount(heightKey(), narrow() ? 157 : 134, 4000) + 'px'" role="status" aria-label="CAPA 분석 불러오는 중" :aria-hidden="false" />
    <section v-else-if="!request" class="card ccapav-empty"><h2>연결된 RCA 제출 건을 선택해 주세요</h2><p>수율 대시보드에서 같은 사건의 승인된 RCA와 CAPA를 확인할 수 있습니다.</p><RouterLink class="btn" to="/qa/monitoring">수율 대시보드</RouterLink></section>
    <section v-else class="ccapav-panel rca-analysis-panel"><header class="ccapav-title"><h2 class="rca-analysis-title">CAPA 분석</h2></header><div class="ccapav-content"><QaCapaState v-if="showState" :state="state" :approved="approved" :selected="route.query.capaCause" @select="choose" @retry="perform(CAPA_ACTION.RETRY)" @reload="load()" /><QaCapaDetail v-if="visible" :record="state.record" /></div></section>
  </div>
</template>

<style scoped>
.ccapav-panel { min-width: 0; }
/* 공정 RCA의 제목 헤더와 첫 섹션 간격을 따른다. 빈 상태 행은 렌더링하지 않는다. */
.ccapav-title { display: flex; align-items: center; min-height: 44px; }
.ccapav-content { display: grid; gap: var(--space-24); min-width: 0; margin-top: 14px; }
.ccapav-empty { display: grid; gap: var(--space-16); justify-items: start; padding: var(--space-24); }
.ccapav-empty h2 { margin: 0; font-size: var(--font-20); }
.ccapav-empty p { color: var(--text-sub-strong); }
</style>
