<script setup>
import { computed, nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { dashboardStages, monitoringAnalysis, dashboardFocusTarget, rcaReportPrimary, QA_STAGE } from '../qaDashboard'
import { submissionPath } from '../submissions'
import { capaContext, capaIdentity, consumeCapaFocus } from '../qaCapa'
import QaCapaSummary from './QaCapaSummary.vue'
import QaCompletionReportLink from './QaCompletionReportLink.vue'
import { qaReportProgress } from '../qaCompletionReport'
import RcaPanel from './RcaPanel.vue'
import { rcaDashboardReportPrimary } from '../rcaReportPresentation'
import RcaExecutionPanel from './RcaExecutionPanel.vue'
import { qaTimelineRca } from '../qaTimelineRca'
import { serverRcaReportTarget } from '../rcaReportNavigation'
import SimilarTable from './SimilarTable.vue'
import { similar } from '../similar'
import Sk from './Sk.vue'
import BatchTimeline from './BatchTimeline.vue'
import TimelineCompletionSummary from './TimelineCompletionSummary.vue'
import { unknownQaStages, unavailableYieldAction } from '../yieldBatchCard'
import LoadFail from './LoadFail.vue'
import { useQaCapaDashboard } from '../useQaCapaDashboard'
import { auth } from '../auth'
import { qaServerWorkflowFocus, consumeQaServerWorkflowFocus, QA_SERVER_FOCUS_EVENT } from '../qaServerWorkflowNavigation'
import { reportEntryState } from '../qaReportNavigation'

const props = defineProps({ batch: { type: Object, required: true }, code: String, request: Object, capa: { type: Object, required: true }, loading: Boolean, failed: Boolean, focusRequest: Number, recordState: Object })
const route = useRoute(), router = useRouter()
const capa = props.capa, root = ref(null), notificationFocus = ref(0)
const repeatFocus = () => { notificationFocus.value++ }
onMounted(() => window.addEventListener(QA_SERVER_FOCUS_EVENT, repeatFocus))
onBeforeUnmount(() => window.removeEventListener(QA_SERVER_FOCUS_EVENT, repeatFocus))
const server = useQaCapaDashboard(() => props.recordState, route)
const serverRca = computed(() => qaTimelineRca(props.recordState, route.query))
const serverRcaReport = computed(() => ['RCA 보고서 검토 중', 'CAPA 보고서 작성 중', 'CAPA 진행 중', '완료보고서 작성 중', '완료'].includes(props.recordState?.data?.incident?.status) ? serverRcaReportTarget(serverRca.value?.result, true, auth.user?.personId, route) : null)
const analysis = computed(() => monitoringAnalysis(props.request, capa.state.record))
const stages = computed(() => props.recordState ? props.recordState.data?.workflow?.stages ?? unknownQaStages() : dashboardStages(props.request, capa.state.record))
const displayCapaState = computed(() => props.recordState ? server.state : capa.state)
const progress = computed(() => qaReportProgress(capa.state.record))
const rcaPrimary = computed(() => rcaReportPrimary(props.request, capa.state.record))
watch([notificationFocus, () => props.recordState?.data, () => props.recordState?.loading, () => server.state.loading, () => props.focusRequest, () => route.fullPath, () => auth.user, () => auth.status, () => auth.pending, () => auth.reloading, () => auth.recoverable], async () => {
  const card = props.recordState?.data, user = auth.user
  if (props.recordState?.loading || props.recordState?.error || server.state.loading || auth.status !== 'ready' || auth.recoverable || auth.pending || auth.reloading) return
  const focus = qaServerWorkflowFocus(window.history.state, card, user)
  if (!focus) return
  await nextTick()
  if (card !== props.recordState?.data || user !== auth.user || auth.status !== 'ready' || auth.recoverable || auth.pending || auth.reloading) return
  const title = root.value?.querySelector(focus.selector)
  if (!title || !consumeQaServerWorkflowFocus(window.history, card, user, focus)) return
  title.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  title.focus({ preventScroll: true })
}, { immediate: true, flush: 'post' })
const contentAttrs = { incident: { id: 'qa-incident-stage', tabindex: -1 }, complete: { id: 'qa-deviation-complete', tabindex: -1, 'aria-label': '일탈 완료' } }
const selected = computed(() => analysis.value?.result.cards.some((c) => c.id === route.query.cause) ? route.query.cause : '')
const expanded = computed(() => route.query.analysis === '1')
const context = computed(() => ({ ...capaContext(route.query), submission: props.request?.id, cause: selected.value || undefined, analysis: expanded.value ? '1' : undefined }))
const target = (suffix = '') => ({ path: submissionPath(props.request) + suffix, query: context.value, state: reportEntryState(capaIdentity(props.request), route) })
const comparable = computed(() => analysis.value?.result.similar)
const comparison = computed(() => comparable.value?.cases.find(c => String(c.no) === route.query.capaSimilar))
const whys = computed(() => (analysis.value?.causes ?? []).filter((c) => !selected.value || c.id === selected.value))
function chooseCause(cause) { router.replace({ query: { ...route.query, cause: cause || undefined } }) }
function toggleDetails() { router.replace({ query: { ...route.query, analysis: expanded.value ? undefined : '1' } }) }
watch([() => props.loading, () => props.failed, () => props.request, () => capa.state.loading, () => capa.state.record, () => progress.value.completed, () => props.focusRequest], async () => {
  if (props.loading || props.failed || !props.request || capa.state.loading) return
  const request = props.request, record = capa.state.record
  const target = dashboardFocusTarget(window.history.state, request, record)
  if (!target) return
  await nextTick()
  if (props.loading || props.failed || capa.state.loading || props.request !== request || capa.state.record !== record) return
  const ready = dashboardFocusTarget(window.history.state, request, record)
  if (!ready) return
  const title = root.value?.querySelector(ready.selector)
  if (!title || !consumeCapaFocus(window.history, capaIdentity(request), ready.stage, ready.scope)) return
  title.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  title.focus({ preventScroll: true })
}, { immediate: true, flush: 'post' })
</script>

<template>
  <section ref="root" class="qbatch" :aria-label="'Code ' + code + ', Batch ' + batch.no + ' 업무 진행'">
    <Sk v-if="loading" h="360px" />
    <template v-else-if="!failed">
    <BatchTimeline :stages="stages" :content-attrs="contentAttrs">
      <template #default="{ stage }">
        <template v-if="stage.id === 'incident'">
          <slot />
          <LoadFail v-if="recordState?.data?.workflowError" :error="recordState.data.workflowError" @retry="recordState.reload" />
          <SimilarTable v-if="comparable && comparable.kind !== 'capa' && similar.no != null" :data="comparable" />
        </template>
        <template v-else-if="stage.id === 'rca'">
          <h2 id="qa-rca-analysis" class="qbatch-focus" tabindex="-1">RCA 분석</h2>
          <RcaExecutionPanel v-if="recordState && serverRca" :remote="serverRca.remote" :report-primary="rcaDashboardReportPrimary(recordState?.data)" dashboard quality :report-to="serverRcaReport" />
          <template v-else-if="!recordState">
          <RcaPanel v-if="analysis" :no="batch.no" :data="analysis.result" :comparison="comparison" selectable :selected="selected" :show-whys="expanded && !!whys.length" :whys="whys" @select="chooseCause">
            <template #actions><div class="qbatch-actions"><button class="btn btn-lg" type="button" :aria-expanded="expanded" @click="toggleDetails">{{ expanded ? '상세 접기' : '자세히 보기' }}</button><RouterLink class="btn btn-lg" :class="{ primary: rcaPrimary }" :to="target()">RCA 보고서 보기</RouterLink></div></template>
          </RcaPanel>
          <p v-if="analysis && expanded && !whys.length" class="qbatch-note">선택한 후보의 추가 분석 자료가 연결되지 않았습니다.</p>
          <div v-if="!analysis" class="qbatch-note"><p>{{ recordState ? '연결된 RCA 분석 자료가 없습니다.' : request ? '제출본에 연결된 RCA 분석 자료가 없습니다.' : '이 제품과 배치에 연결된 품질 담당자 검토 요청이 없습니다.' }}</p><RouterLink v-if="request" class="btn btn-lg" :class="{ primary: rcaPrimary }" :to="target()">RCA 보고서 보기</RouterLink><button v-else-if="recordState" type="button" class="btn btn-lg" disabled :title="unavailableYieldAction">RCA 보고서 보기</button></div>
          </template>
        </template>
        <QaCapaSummary v-else-if="stage.id === 'capa'" :request="request" :state="displayCapaState" :server-targets="server.targets.value" :rca-result="recordState?.data?.result" :rca-context="recordState?.data" @action="!recordState && capa.perform($event)" @reload="recordState ? server.reload() : capa.load()" />
        <TimelineCompletionSummary v-else-if="recordState && stage.id === 'complete'" :card="recordState.data" />
        <div v-else class="qbatch-complete-actions"><QaCompletionReportLink v-if="stage.state !== QA_STAGE.WAIT" :record="capa.state.record" :request="request" :loading="capa.state.loading" /></div>
      </template>
    </BatchTimeline>
    </template>
  </section>
</template>

<style scoped>
.qbatch { grid-column: 1 / -1; min-width: 0; isolation: isolate; }
.qbatch-actions { display: flex; flex-wrap: wrap; gap: var(--space-8); align-items: center; margin-left: auto; }
.qbatch-complete-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--space-8); min-width: 0; }
.qbatch-actions .btn:not(.btn-lg) { height: var(--btn-h-md); border-radius: var(--radius-12); font-size: var(--font-14); padding: 0 var(--space-16); white-space: nowrap; }
.qbatch-note { margin: 0; color: var(--text-sub-strong); font-size: var(--font-14); line-height: 1.6; }
.qbatch-focus { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.qbatch-focus:focus-visible { position: static; width: auto; height: auto; clip-path: none; font-size: var(--font-18); }
.qbatch :deep(.rp) { padding: 0; border: 0; background: var(--surface-card); animation: none; }
</style>
