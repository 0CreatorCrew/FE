<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, useLoad } from '../api'
import { useQaCapa } from '../useQaCapa'
import { capaBackLink } from '../qaDashboard'
import { CAPA_STATE, CAPA_ACTION, capaIdentity, capaPath } from '../qaCapa'
import { REAL_YIELD } from '../yieldConfig'
import EmptyState from '../components/EmptyState.vue'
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
// 고른 사건이 없는 첫 화면: RCA가 승인되어 CAPA로 넘어온 사건을 줄로 보여 준다. 없으면 빈 화면이다
const CASE_STATUS = { [CAPA_STATE.STARTING]: 'CAPA 분석 중', [CAPA_STATE.RUNNING]: 'CAPA 분석 중', [CAPA_STATE.READY]: 'CAPA 계획 승인 대기', [CAPA_STATE.ACTIVE]: '조치 진행 중', [CAPA_STATE.FAILED]: 'CAPA 분석 실패', [CAPA_STATE.EMPTY]: 'CAPA 계획 자료 없음' }
// 지난번 첫 화면의 높이를 적어 두었다가 같은 높이로 스켈레톤을 그린다(빈 화면과 표의 높이가 크게 달라 출렁이지 않게)
const casesHeight = skCount('qcapa-cases-height', 134, 4000)
const cases = useLoad(async () => {
  if (route.params.submission || REAL_YIELD) return []
  const approvedRequests = (await api.qaSubmissions()).filter(item => item.review.status === QA_REVIEW.APPROVED)
  return Promise.all(approvedRequests.map(async item => {
    const identity = capaIdentity(item), record = await api.qaCapa(identity).catch(() => null)
    const done = isCapaEvaluationCompleted(record)
    return { key: item.id, to: capaPath(identity), batch: item.report.batch, type: item.report.type, code: item.report.code, docNo: item.report.displayDocNo ?? item.report.docNo, status: done ? '유효성 평가 완료' : CASE_STATUS[record?.status] ?? 'CAPA 분석 전', done, action: record?.status === CAPA_STATE.READY ? '검토하기' : '보기' }
  }))
})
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
watch(() => cases.loading.value, async busy => { if (busy || route.params.submission) return; await nextTick(); skSeen('qcapa-cases-height', Math.round(body.value?.querySelector('.card')?.offsetHeight ?? 0), 4000) }, { flush: 'post' })
watch([loading, () => state.loading], async ([first, second]) => { if (first || second) return; await nextTick(); skSeen(heightKey(), Math.round(body.value?.querySelector('.ccapav-panel')?.offsetHeight ?? 0), 4000) }, { immediate: true, flush: 'post' })
</script>

<template>
  <TopBar :crumbs="request || route.params.submission ? [{ label: back.label, to: back.to }, { label: request ? 'Batch ' + request.report.batch : '연결된 RCA 확인' }] : [{ label: 'CAPA 관리' }]">
    <RouterLink v-if="progress.showEvaluation" class="btn btn-lg" :to="evaluationTarget">유효성 평가 보기</RouterLink>
    <button v-if="ready" class="btn btn-lg" type="button" :disabled="state.processing || state.loading || !!state.error" @click="perform(CAPA_ACTION.REANALYZE)">다시 분석</button><button v-if="approval.visible" class="btn btn-lg" :class="{ primary: approval.primary }" type="button" :disabled="approval.disabled" @click="approve">{{ approval.label }}</button>
    <QaCapaReportLink v-if="completed" :record="state.record" />
  </TopBar>
  <div ref="body" class="body">
    <LoadFail v-if="error" :error="error" @retry="reload" />
    <Sk v-else-if="loading || (!!request && state.loading && !state.record && !state.error)" :h="skCount(heightKey(), narrow() ? 157 : 134, 4000) + 'px'" role="status" aria-label="CAPA 분석 불러오는 중" :aria-hidden="false" />
    <template v-else-if="!request">
      <LoadFail v-if="cases.error.value" :error="cases.error.value" @retry="cases.reload" />
      <Sk v-else-if="cases.loading.value" :h="casesHeight + 'px'" role="status" aria-label="CAPA 사건 불러오는 중" :aria-hidden="false" />
      <section v-else-if="cases.data.value?.length" class="card ccapav-cases">
        <h2>CAPA 사건 <span class="num">{{ cases.data.value.length }}</span></h2>
        <table>
          <thead><tr><th scope="col">배치</th><th scope="col">사건 유형</th><th scope="col">제품</th><th scope="col">RCA 문서</th><th scope="col">상태</th><th scope="col"><span class="ccapav-hidden">열기</span></th></tr></thead>
          <tbody>
            <tr v-for="item in cases.data.value" :key="item.key" class="ccapav-case">
              <td><RouterLink class="ccapav-case-go" :to="item.to">Batch {{ item.batch }}</RouterLink></td>
              <td>{{ item.type }}</td><td class="num">Code {{ item.code }}</td><td class="num">{{ item.docNo }}</td>
              <td><span class="status" :class="item.done ? 'done' : 'review'">{{ item.status }}</span></td>
              <td class="ccapav-case-end"><span class="ccapav-case-open">{{ item.action }}</span></td>
            </tr>
          </tbody>
        </table>
      </section>
      <section v-else class="card"><EmptyState title="아직 CAPA로 넘어온 사건이 없습니다" text="RCA 보고서를 승인하면 그 사건의 CAPA가 여기에 보입니다."><RouterLink class="btn" to="/qa/reports">보고서 관리에서 승인하기</RouterLink></EmptyState></section>
    </template>
    <section v-else class="ccapav-panel rca-analysis-panel"><header class="ccapav-title"><h2 class="rca-analysis-title">CAPA 분석</h2></header><div class="ccapav-content"><QaCapaState v-if="showState" :state="state" :approved="approved" :selected="route.query.capaCause" @select="choose" @retry="perform(CAPA_ACTION.RETRY)" @reload="load()" /><QaCapaDetail v-if="visible" :record="state.record" /></div></section>
  </div>
</template>

<style scoped>
.ccapav-panel { min-width: 0; }
/* 공정 RCA의 제목 헤더와 첫 섹션 간격을 따른다. 빈 상태 행은 렌더링하지 않는다. */
.ccapav-title { display: flex; align-items: center; min-height: 44px; }
.ccapav-content { display: grid; gap: var(--space-24); min-width: 0; margin-top: 14px; }
.ccapav-cases { padding: var(--space-24); display: grid; gap: var(--space-12); }
.ccapav-cases h2 { margin: 0; font-size: var(--font-18); font-weight: 700; }
.ccapav-cases h2 span { margin-left: var(--space-4); color: var(--text-secondary); font-weight: 500; }
.ccapav-cases { padding: var(--space-20) var(--space-16) var(--space-16); overflow-x: auto; }
.ccapav-cases h2 { padding: 0 var(--space-12); }
.ccapav-cases table { width: 100%; border-collapse: collapse; }
.ccapav-cases th { padding: var(--space-4) var(--space-12); text-align: left; font-size: var(--font-13); font-weight: 500; color: var(--text-secondary); }
.ccapav-cases td { padding: 0 var(--space-12); height: calc(var(--space-24) * 2); font-size: var(--font-15); color: var(--text-sub-strong); white-space: nowrap; }
.ccapav-case { position: relative; }
.ccapav-case:hover { background: var(--surface-muted); }
.ccapav-case > td:first-child { border-radius: var(--radius-12) 0 0 var(--radius-12); }
.ccapav-case > td:last-child { border-radius: 0 var(--radius-12) var(--radius-12) 0; }
.ccapav-case-go { font-weight: 600; color: var(--text-primary); text-decoration: underline; text-underline-offset: var(--space-4); }
/* 줄 어디를 눌러도 열리도록 링크의 누르는 자리를 줄 전체로 넓힌다 */
.ccapav-case-go::after { content: ''; position: absolute; inset: 0; }
.ccapav-case-go:focus-visible { outline: 2px solid var(--action-primary); outline-offset: 2px; border-radius: var(--radius-8); }
.ccapav-case-end { width: 1%; text-align: right; }
.ccapav-case-open { display: inline-block; padding: var(--space-4) var(--space-8); border-radius: var(--radius-8); background: var(--action-neutral); color: var(--text-primary); font-size: var(--font-13); font-weight: 600; }
.ccapav-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
