<script setup>
import { formatCapaActionText } from '../capaActionText'
import CapaPlanDecision from './CapaPlanDecision.vue'
import CapaGenerationPending from './CapaGenerationPending.vue'
import { capaCauseHeading } from '../capaCauseHeading'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { auth, AUTH_STATE } from '../auth'
import { consumeProcessCapaFocus, PROCESS_CAPA_FOCUS_EVENT } from '../processCapaFocus'
import { useRoute, useRouter } from 'vue-router'
import { CAPA_STATE, CAPA_ACTION } from '../qaCapa'
import { QA_REVIEW } from '../reviews'
import QaCapaState from './QaCapaState.vue'
import QaCapaProgress from './QaCapaProgress.vue'
import { capaCauses, capaActionGroups, capaApprovalButton } from '../qaCapaView'
import { capaDetailTarget } from '../qaDashboard'
import { processCapaDashboardTargets } from '../processCapaDashboardTargets'
import { readQaCapaDashboard, pendingCapaReportPrimary, pendingCapaEvaluationPrimary } from '../qaCapaDashboard'
import LoadFail from './LoadFail.vue'
import Sk from './Sk.vue'
import RcaCauseBadge from './RcaCauseBadge.vue'
import { hasCapaResult, capaEvaluationTarget } from '../qaCapaResult'
import { isCapaEvaluationCompleted } from '../qaCapaEvaluation'
import QaCapaReportLink from './QaCapaReportLink.vue'
import { qaReportProgress } from '../qaCompletionReport'
const props = defineProps({ request: Object, state: { type: Object, required: true }, rcaContext: Object, rcaResult: Object, serverTargets: Object, server: Object, documentTo: [Object, String] })
const emit = defineEmits(['action', 'reload'])
const live = computed(() => {
  if (props.state.real || !props.server) return props.state
  try { return { real: true, data: readQaCapaDashboard(props.server, { incidentId: props.server.incident_id, code: props.server.report?.code, batch: props.server.report?.batch }), loading: false, error: null, phase: 'ready' } }
  catch (error) { return { real: true, data: null, loading: false, error, phase: 'error' } }
})
const capaElement = ref(null)
async function focusProcessCapa() {
  if (!props.server || live.value.loading || live.value.error) return
  await nextTick()
  if (auth.status !== AUTH_STATE.READY || auth.pending || auth.reloading || auth.recoverable || !props.server || live.value.error) return
  consumeProcessCapaFocus(window.history, auth.user, { code: props.server.report?.code, batch: props.server.report?.batch }, props.server.incident_id, capaElement.value)
}
watch(() => [props.server, live.value.loading, auth.user, auth.status, auth.version()], focusProcessCapa, { flush: 'post' })
onMounted(() => { window.addEventListener(PROCESS_CAPA_FOCUS_EVENT, focusProcessCapa); focusProcessCapa() })
onBeforeUnmount(() => window.removeEventListener(PROCESS_CAPA_FOCUS_EVENT, focusProcessCapa))
const evaluationReady = computed(() => {
  const report = live.value.data?.report, actions = report?.sections?.tracking?.actions
  return !!actions?.length && actions.every(action => action.actual_done_date || action.status === '완료') && !!report.sections.effectiveness?.overall_judgment
})
const liveTargets = computed(() => props.server ? processCapaDashboardTargets(props.server, props.documentTo, auth.user, route) : props.serverTargets)
const route = useRoute(), router = useRouter()
function choose(cause) { router.replace({ query: { ...route.query, capaCause: route.query.capaCause === cause ? undefined : cause } }) }
const approved = computed(() => props.request?.review.status === QA_REVIEW.APPROVED)
const ready = computed(() => props.state.record?.status === CAPA_STATE.READY)
const running = computed(() => approved.value && [CAPA_STATE.STARTING, CAPA_STATE.RUNNING].includes(props.state.record?.status))
const approval = computed(() => capaApprovalButton(props.state))
const visiblePlan = computed(() => [CAPA_STATE.READY, CAPA_STATE.ACTIVE].includes(props.state.record?.status))
const showState = computed(() => !approved.value || !!props.state.error || (!visiblePlan.value && !running.value))
const target = computed(() => capaDetailTarget(props.request, route, window.history.state))
const causes = computed(() => capaCauses(props.state.record).map(cause => ({ ...cause, groups: capaActionGroups(cause) })))
const received = computed(() => hasCapaResult(props.state.record))
const completed = computed(() => isCapaEvaluationCompleted(props.state.record))
const progress = computed(() => qaReportProgress(props.state.record))
const evaluationTarget = computed(() => received.value ? capaEvaluationTarget(props.state.record, route.query, target.value.state) : null)
function approve() {
  if (live.value.real || approval.value.disabled) return
  if (received.value) router.push(capaEvaluationTarget(props.state.record, route.query, target.value.state))
  else emit('action', CAPA_ACTION.APPROVE)
}
</script>

<template>
  <section class="ccsummary" :inert="live.real && live.loading && !!live.data" :aria-busy="live.real && live.loading" aria-label="CAPA 분석과 조치 계획">
    <template v-if="live.real">
      <header><h3 id="qa-capa-analysis" ref="capaElement" tabindex="-1">CAPA 분석</h3><div class="ccsummary-actions"><RouterLink v-if="liveTargets?.report" class="btn btn-lg" :to="{ ...liveTargets.report, path: `${auth.user?.role === 'quality' ? '/qa' : ''}/capa/incidents/${live.data.report.incident_id}/analysis` }">자세히 보기</RouterLink><RouterLink v-if="liveTargets?.evaluation && evaluationReady" class="btn btn-lg" :class="{ primary: pendingCapaEvaluationPrimary(live.data?.report) }" :to="liveTargets.evaluation">유효성 평가 보기</RouterLink><CapaPlanDecision v-if="auth.user?.role === 'quality' && live.data?.report.status === 'CAPA 보고서 작성 중'" large :report="live.data.report" @changed="$emit('reload')" /><RouterLink v-else-if="liveTargets?.report && (live.data?.report.report_approved_at || live.data?.report.sections.effectiveness?.approved_at)" class="btn btn-lg" :class="{ primary: pendingCapaReportPrimary(live.data?.report) }" :to="liveTargets.report">CAPA 보고서 보기</RouterLink><button v-else-if="liveTargets?.evaluation && !evaluationReady" class="btn btn-lg" type="button" disabled>조치 중</button></div></header>
      <Sk v-if="live.loading && !live.data" h="140px" />
      <LoadFail v-else-if="live.error" :error="live.error" @retry="$emit('reload')" />
      <template v-else-if="live.data">
        <p v-if="!['품질 담당자 작성 중', '승인 완료'].includes(live.data.report.status_label)" class="ccsummary-empty" role="status">{{ live.data.report.status_label }}</p>
        <section v-for="cause in live.data.causes" :key="cause.id" class="ccsummary-group">
          <header class="ccsummary-group-head"><RcaCauseBadge :label="cause.id" /><h4>{{ capaCauseHeading(cause.id, live.data.report, rcaResult, rcaContext) }}</h4></header>
          <div class="ccsummary-group-body"><div class="ccsummary-types" :class="{ 'ccsummary-two-types': cause.groups.length === 2 }"><section v-for="group in cause.groups" :key="group.type" class="ccsummary-cards"><article v-for="action in group.actions" :key="action.id"><header class="ccsummary-card-head"><h5>{{ group.type }} · {{ action.id }}</h5></header><div class="ccsummary-card-body"><p class="ccsummary-text">{{ formatCapaActionText(action.content) || '기록 없음' }}</p></div></article></section></div></div>
        </section>
      </template>
      <CapaGenerationPending v-else-if="live.phase === 'writing' && rcaContext?.incident?.incident_id" :incident-id="rcaContext.incident.incident_id" @reload="$emit('reload')" />
      <p v-else class="ccsummary-empty" role="status">{{ live.phase === 'writing' ? 'CAPA 보고서 생성 대기 · 아직 실제 진행 정보가 제공되지 않았습니다.' : live.phase === 'waiting' ? 'RCA 승인 후 CAPA 계획을 확인할 수 있습니다.' : 'CAPA 계획을 확인하지 못했습니다.' }} <button v-if="live.phase !== 'waiting'" class="btn small" type="button" @click="$emit('reload')">다시 불러오기</button></p>
    </template>
    <template v-else>
    <header v-if="!running"><h3 id="qa-capa-analysis" tabindex="-1">CAPA 분석</h3><div class="ccsummary-actions"><button v-if="ready" class="btn btn-lg ccsummary-reanalyze" type="button" aria-label="다시 분석" title="다시 분석" :disabled="state.processing || state.loading || !!state.error" @click="$emit('action', CAPA_ACTION.REANALYZE)"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 0 1 15.4-6.4L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.4 6.4L3 16M3 21v-5h5" /></svg></button><button v-if="state.unavailableReason" type="button" class="btn btn-lg" disabled :title="state.unavailableReason">자세히 보기</button><RouterLink v-else-if="approved" class="btn btn-lg" :to="target">자세히 보기</RouterLink><RouterLink v-if="progress.showEvaluation" class="btn primary btn-lg" :to="evaluationTarget">유효성 평가 보기</RouterLink><button v-if="approval.visible && !progress.showEvaluation" class="btn btn-lg" :class="{ primary: approval.primary }" type="button" :disabled="approval.disabled" @click="approve">{{ approval.label }}</button><QaCapaReportLink v-if="completed" class="btn-lg" :record="state.record" /></div></header>
    <QaCapaState v-if="showState" :state="state" :approved="approved" :selected="route.query.capaCause" :show-progress="false" @select="choose" @retry="$emit('action', CAPA_ACTION.RETRY)" @reload="$emit('reload')" />
    <QaCapaProgress v-if="running" id="qa-capa-analysis" tabindex="-1" :record="state.record" :selected="route.query.capaCause" embedded @select="choose" />
    <section v-for="cause in visiblePlan ? causes : []" :key="cause.id" class="ccsummary-group">
      <header class="ccsummary-group-head"><RcaCauseBadge :label="cause.id" /><h4>{{ cause.title }}</h4></header>
      <div class="ccsummary-group-body">
        <div v-if="cause.groups.length" class="ccsummary-types" :class="{ 'ccsummary-two-types': cause.groups.length === 2 }">
          <section v-for="group in cause.groups" :key="group.type" class="ccsummary-cards" :aria-label="group.type + ' 조치'">
            <article v-for="action in group.actions" :key="action.key"><header class="ccsummary-card-head"><h5>{{ group.type }}</h5></header><div class="ccsummary-card-body"><p v-if="action.summary || action.content" class="ccsummary-text">{{ formatCapaActionText(action.summary ?? action.content) }}</p><p v-else class="ccsummary-empty">연결된 조치 자료 없음</p></div></article>
          </section>
        </div>
        <CapaGenerationPending v-else-if="live.phase === 'writing' && rcaContext?.incident?.incident_id" :incident-id="rcaContext.incident.incident_id" @reload="$emit('reload')" />
      <p v-else class="ccsummary-empty">연결된 조치 자료가 없습니다.</p>
      </div>
    </section>
    <p v-if="visiblePlan && !causes.length" class="ccsummary-empty">연결된 확정 근본원인 자료가 없습니다.</p>
    </template>
  </section>
</template>

<style scoped>
.ccsummary { grid-column: 1 / -1; display: grid; gap: var(--space-12); min-width: 0; }
.ccsummary header { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-12); }
.ccsummary h3 { margin: 0; font-size: var(--font-20); font-weight: 600; scroll-margin-top: calc(var(--btn-h-lg) + var(--space-24)); }
.ccsummary-group { min-width: 0; overflow: hidden; border: 1px solid var(--border-line); border-radius: var(--radius-14); background: var(--surface-sub); }
.ccsummary-group-head { padding: var(--space-16); }
.ccsummary-group h4 { flex: 1; min-width: 0; margin: 0; font-size: var(--font-16); font-weight: 700; overflow-wrap: anywhere; }
.ccsummary-group-body { padding: 0 var(--space-16) var(--space-16); }
.ccsummary-empty { margin: 0; color: var(--text-secondary); font-size: var(--font-14); }
.ccsummary-actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-8); margin-left: auto; }
.ccsummary-actions .btn.ccsummary-reanalyze { flex: none; width: var(--btn-h-lg); padding: 0; }
.ccsummary-types { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--space-12); align-items: stretch; }
.ccsummary-two-types { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.ccsummary-cards { display: grid; gap: var(--space-12); min-width: 0; }
.ccsummary-cards article { overflow: hidden; border: 1px solid var(--border-line); border-radius: var(--radius-20); background: var(--surface-card); }
.ccsummary-cards h5 { margin: 0; font-size: var(--font-18); font-weight: 700; }
.ccsummary-card-head { padding: var(--space-20) var(--space-24); border-bottom: 1px solid var(--border-line); background: var(--surface-sub); }
.ccsummary-card-body { padding: var(--space-24); }
.ccsummary-text { white-space: pre-line; font-size: var(--font-16); font-weight: 400; line-height: 1.7; word-break: keep-all; }
.ccsummary-cards p { margin: 0; color: var(--text-primary); overflow-wrap: anywhere; }
.ccsummary-cards .ccsummary-empty { color: var(--text-secondary); }
@media (max-width: 760px) { .ccsummary-two-types { grid-template-columns: minmax(0, 1fr); } }
</style>
