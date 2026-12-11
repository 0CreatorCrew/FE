<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, useLoad } from '../api'
import { useQaCapa } from '../useQaCapa'
import { capaBackLink } from '../qaDashboard'
import { CAPA_STATE, CAPA_ACTION, capaIdentity, capaPath } from '../qaCapa'
import { REAL_YIELD } from '../yieldConfig'
import EmptyState from '../components/EmptyState.vue'
import AssetIcon from '../components/AssetIcon.vue'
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
watch([loading, () => state.loading], async ([first, second]) => { if (first || second) return; await nextTick(); skSeen(heightKey(), Math.round(body.value?.querySelector('.ccapav-panel')?.offsetHeight ?? 0), 4000) }, { immediate: true, flush: 'post' })
</script>

<template>
  <TopBar :crumbs="request || route.params.submission ? [{ label: back.label, to: back.to }, { label: request ? 'Batch ' + request.report.batch : '연결된 RCA 확인' }] : [{ label: 'CAPA 관리' }]">
    <RouterLink v-if="progress.showEvaluation" class="btn btn-lg" :to="evaluationTarget">평가 내용 보기</RouterLink>
    <button v-if="ready" class="btn btn-lg" type="button" :disabled="state.processing || state.loading || !!state.error" @click="perform(CAPA_ACTION.REANALYZE)">다시 분석</button><button v-if="approval.visible" class="btn btn-lg" :class="{ primary: approval.primary }" type="button" :disabled="approval.disabled" @click="approve">{{ approval.label }}</button>
    <QaCapaReportLink v-if="completed" :record="state.record" />
  </TopBar>
  <div ref="body" class="body">
    <LoadFail v-if="error" :error="error" @retry="reload" />
    <Sk v-else-if="loading || (!!request && state.loading && !state.record && !state.error)" :h="skCount(heightKey(), narrow() ? 157 : 134, 4000) + 'px'" role="status" aria-label="CAPA 분석 불러오는 중" :aria-hidden="false" />
    <template v-else-if="!request">
      <LoadFail v-if="cases.error.value" :error="cases.error.value" @retry="cases.reload" />
      <Sk v-else-if="cases.loading.value" h="134px" role="status" aria-label="CAPA 사건 불러오는 중" :aria-hidden="false" />
      <section v-else-if="cases.data.value?.length" class="card ccapav-cases">
        <h2>CAPA 사건 <span class="num">{{ cases.data.value.length }}</span></h2>
        <ul>
          <li v-for="item in cases.data.value" :key="item.key">
            <RouterLink class="ccapav-case" :to="item.to">
              <span class="ccapav-case-icon"><AssetIcon name="shield" :size="22" bare /></span>
              <span class="ccapav-case-text"><b>Batch {{ item.batch }} {{ item.type }}</b><small><span class="num">Code {{ item.code }}</span><i aria-hidden="true"></i><span class="num">{{ item.docNo }}</span><i aria-hidden="true"></i><span :class="{ 'ccapav-case-done': item.done }">{{ item.status }}</span></small></span>
              <span class="ccapav-case-go">{{ item.action }}</span>
            </RouterLink>
          </li>
        </ul>
      </section>
      <section v-else class="card"><EmptyState title="아직 CAPA로 넘어온 사건이 없어요" text="RCA 보고서를 승인하면 그 사건의 CAPA가 여기에 보여요"><RouterLink class="btn" to="/qa/reports">보고서 관리에서 승인하기</RouterLink></EmptyState></section>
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
.ccapav-cases ul { margin: 0; padding: 0; list-style: none; display: grid; }
.ccapav-case { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: var(--space-16); padding: var(--space-12) var(--space-8); border-radius: var(--radius-12); color: inherit; text-decoration: none; }
.ccapav-case:hover { background: var(--surface-muted); }
.ccapav-case-icon { width: calc(var(--space-24) * 2); height: calc(var(--space-24) * 2); display: grid; place-items: center; border-radius: 50%; background: var(--action-primary-tint); }
.ccapav-case-text { display: grid; gap: var(--space-4); min-width: 0; }
.ccapav-case-text b { font-size: var(--font-17); font-weight: 700; color: var(--text-primary); }
.ccapav-case-text small { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-8); font-size: var(--font-14); color: var(--text-sub-strong); }
.ccapav-case-text i { width: 1px; height: var(--space-12); background: var(--border-control); }
.ccapav-case-done { color: var(--action-primary-pressed); font-weight: 600; }
.ccapav-case-go { padding: var(--space-8) var(--space-12); border-radius: var(--radius-8); background: var(--action-primary-tint); color: var(--action-primary-pressed); font-size: var(--font-14); font-weight: 600; white-space: nowrap; }
</style>
