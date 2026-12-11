<script setup>
// 수율 대시보드의 배치 카드 안쪽. 위: 알람 직후에 보는 것(타정 수율과 하한의 차이, 모자란 양품 수, 설비와 타정 시각, 원료 번호)과 유사 사례 표. 셋업 값은 유사 사례 표에 나온다.
// 아래: 발생 보고서를 승인하면 같은 카드에 이어지는 RCA Agent 분석(진행 줄, 6M 여섯 칸, 원인 후보).
import { computed, defineAsyncComponent, nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { firstEntrance, entranceOnce } from '../entrance'
import { useRoute } from 'vue-router'
import { auth } from '../auth'
import { api, useLoad } from '../api'
import Sk from './Sk.vue'
import LoadFail from './LoadFail.vue'
import { agent } from '../agent'
import { flow } from '../flow'
import RcaPanel from './RcaPanel.vue'
import { rcaDashboardReportPrimary } from '../rcaReportPresentation'
import RcaExecutionPanel from './RcaExecutionPanel.vue'
import { qaTimelineRca } from '../qaTimelineRca'
import QaCapaSummary from './QaCapaSummary.vue'
import CapaGenerationPending from './CapaGenerationPending.vue'
import { yieldCapaTarget } from '../yieldDocumentTargets'
import BatchTimeline from './BatchTimeline.vue'
import TimelineCompletionSummary from './TimelineCompletionSummary.vue'
import SimilarTable from './SimilarTable.vue'
import { yieldGaugePosition, yieldSummaryGlance } from '../yieldBatchCard'
import { yieldAnalysisState } from '../yieldPresentation'
import { similar } from '../similar'

// 구슬을 그리는 엔진(13 kB)은 분석이 시작될 때 받는다. 승인하지 않는 사람은 받지 않는다
const AgentOrb = defineAsyncComponent(() => import('./AgentOrb.vue'))
const props = defineProps({ currentProcess: Boolean, readOnly: Boolean, timelineStages: Array, code: String, reportTo: [String, Object], analysisTo: [String, Object], recordState: Object, summary: Object, extraInfo: { type: Array, default: () => [] }, no: { type: [Number, String], required: true } })
// 배치 카드의 값은 api로 받는다. 받는 동안에는 같은 자리에 같은 모양의 스켈레톤을 보여 준다
const PlainBatchContent = (_, { slots }) => slots.default?.({ stage: null })
const emit = defineEmits(['loaded', 'settled', 'rca-ready', 'incident-ready'])
const route = useRoute()
const local = useLoad(() => props.recordState || props.currentProcess ? Promise.resolve(null) : props.readOnly ? api.qaBatchCase(props.code, props.no) : api.batchCase(props.no))
const got = computed(() => props.recordState ? props.recordState.data : local.data.value)
const loading = computed(() => props.recordState ? props.recordState.loading : local.loading.value)
const error = computed(() => props.recordState ? props.recordState.error : local.error.value)
const reload = () => props.recordState ? props.recordState.reload() : local.reload()
watch(() => [props.no, props.code], () => { if (!props.recordState) local.reload() })
// 받은 값을 화면(Monitoring)에도 올린다. 받는 동안과 실패했을 때는 null을 올려 유사 사례 고르기를 숨긴다
watch([got, loading], () => emit('loaded', loading.value ? null : got.value), { immediate: true })
// develop의 최초 로딩 대기와 연결하되 기존 배치 카드 UI는 유지한다.
watch(loading, waiting => { if (!waiting) emit('settled', props.no) }, { immediate: true })
const c = computed(() => (loading.value ? null : got.value))
const analysisState = computed(() => yieldAnalysisState(c.value, { real: !!props.recordState, analysed: flow.analysed, agentRunning: agent.running && Number(agent.batch) === props.no }))
const actualRca = computed(() => props.recordState ? qaTimelineRca(props.recordState, route.query) : null)
const capaTo = computed(() => yieldCapaTarget(c.value, route, auth.user, false))
const running = computed(() => analysisState.value.running)
const done = computed(() => analysisState.value.done)
const analysisMissing = computed(() => !!c.value?.actions && !c.value.result && !c.value?.rca?.running)
const analysisVisible = computed(() => props.recordState ? !props.readOnly && !!c.value?.rca?.expected : !props.summary && !props.readOnly && (running.value || done.value || analysisMissing.value))
// 분석 구역이 실제로 나타나는 때에 이번 방문의 첫 등장인지 정한다. 자료가 늦게 와도 움직임이 끊기지 않고, 다시 불러와 새로 그려질 때는 움직이지 않는다
const rcaEntering = ref(false)
// 6M 칸이 끝날 때 스치는 빛도 이번 방문에서 처음일 때만 돈다
const waveOnce = entranceOnce('bcase-wave:' + props.no + ':')
watch(analysisVisible, visible => { if (visible) rcaEntering.value = firstEntrance('bcase-rca:' + props.no) }, { immediate: true })
const analysisLabel = computed(() => props.recordState ? c.value?.rca?.snapshot?.stage_label ?? 'RCA 분석' : agent.label)
const incidentTitle = ref(null), incidentFocusRequest = ref(0)
const repeatIncidentFocus = () => { incidentFocusRequest.value++ }
onMounted(() => window.addEventListener('process-incident-focus', repeatIncidentFocus))
onBeforeUnmount(() => window.removeEventListener('process-incident-focus', repeatIncidentFocus))
watch([c, incidentTitle, incidentFocusRequest], async () => {
  const source = c.value
  await nextTick()
  const element = incidentTitle.value, identity = source?.incidentIdentity
  if (props.readOnly || source !== c.value || !element?.isConnected || String(identity?.code) !== props.code || String(identity?.batch) !== String(props.no)) return
  emit('incident-ready', { identity, element })
}, { flush: 'post' })
const rcaPanel = ref(null), approvalRcaAnchor = ref(null)
watch([c, approvalRcaAnchor], async () => {
  const card = c.value
  await nextTick()
  const focus = window.history.state?.processApprovalRcaFocus, element = approvalRcaAnchor.value
  if (props.readOnly || !focus || card !== c.value || !element?.isConnected || auth.user?.role !== 'process' ||
      focus.incidentId !== card?.incident?.incident_id || focus.code !== card.code || focus.batch !== card.no) return
  element.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
  element.focus({ preventScroll: true })
  const state = { ...window.history.state }; delete state.processApprovalRcaFocus
  window.history.replaceState(state, '')
}, { flush: 'post' })
watch([c, done, rcaPanel], async () => {
  const source = c.value
  await nextTick()
  const element = rcaPanel.value?.titleElement, identity = source?.reportIdentity
  if (props.readOnly || !done.value || source !== c.value || !element?.isConnected || String(identity?.code) !== props.code || String(identity?.batch) !== String(props.no)) return
  emit('rca-ready', { identity, element })
}, { flush: 'post' })
const openLog = ref(false)
const lines = computed(() => props.recordState ? (c.value?.rca?.steps ?? []).map((step, index) => ({ id: index, text: step.text })) : (Number(agent.batch) === props.no ? [...agent.log].reverse() : []))
// 도는 동안에는 방금 한 일 네 줄만, 끝난 뒤 펼치면 전부
const shown = computed(() => (running.value ? lines.value.slice(-4) : lines.value))
const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
const g = computed(() => yieldSummaryGlance(c.value, props.summary))
const valueText = value => value == null ? '기록 없음' : value.toFixed(3)
const quantityText = value => value == null ? '기록 없음' : fmt(value) + (g.value.qtyUnit === undefined ? '정' : g.value.qtyUnit ?? '')
const measured = computed(() => g.value?.y != null && g.value?.limit != null)
const difference = computed(() => measured.value ? Math.abs(g.value.limit - g.value.y) : null)
const differenceText = computed(() => difference.value == null ? '기록 없음' : `${difference.value.toFixed(3)}%p ${g.value.y < g.value.limit ? '부족' : '높음'}`)
const currentLimitLabel = computed(() => Number.isFinite(g.value.limit) ? `하한 ${g.value.limit.toFixed(3)}` : '수율 하한')
const processName = computed(() => g.value?.process ?? '타정')
// 하한을 채우는 데 필요한 가장 적은 양품 수: 배치 크기 x 하한
const need = computed(() => g.value.minGoodQty !== undefined ? g.value.minGoodQty : Math.round((g.value.theory * g.value.limit) / 100))
// 하한을 채우는 데 모자란 정 수: 배치 크기 x (하한 - 이번 수율)
const short = computed(() => g.value.shortQty !== undefined ? g.value.shortQty : Math.round((g.value.theory * (g.value.limit - g.value.y)) / 100))
// 수율 자: 이번 값과 하한 사이가 가운데 넓게 오도록 양쪽에 같은 여유를 둔다
const gp = v => yieldGaugePosition(g.value.y, g.value.limit, v)
// 6M 한 칸의 지금 상태. Agent가 나아간 만큼 바뀐다(자료 모으기, 가설, 5 Why, 수율과의 관계, 겹침 확인, 번호 매기기)
function cell(h, i) {
  if (props.recordState) return { text: h.status ?? h.result ?? '대기', tone: 'plain' }
  // 마지막 단계(원인 번호 매기기)에서는 원인으로 남은 칸만 아직 도는 중이다. 번호는 끝난 뒤 아래 결과에 나온다
  if (agent.step >= 5) return h.tone === 'cause' ? { text: '번호 매기는 중', tone: 'busy', busy: true } : { text: h.result, tone: h.tone }
  if (agent.step < 2 || i > agent.whyDone) return { text: '대기', tone: 'wait' }
  // 기록이 없어 확인하지 못하는 칸은 차례가 지나면 바로 그 결과를 보인다
  if (h.tone === 'none') return { text: h.result, tone: 'none' }
  if (agent.step === 2) return i < agent.whyDone ? { text: '5 Why 끝', tone: 'plain' } : { text: '5 Why 중', tone: 'busy', busy: true, beam: true }
  return { text: agent.step === 3 ? '수율과 견주는 중' : '겹치는지 확인 중', tone: 'busy', busy: true }
}
// 여섯 칸을 한 번에 계산한다. 빛 테두리(beam)는 5 Why를 하는 한 칸에만 돈다
const cells = computed(() => (c.value?.six ?? []).map((h, i) => ({ ...h, ...cell(h, i) })))
</script>

<template>
  <component :is="timelineStages?.length ? BatchTimeline : PlainBatchContent" :class="{ 'bcase-timeline': timelineStages?.length }" :stages="timelineStages">
    <template #default="{ stage }">
      <template v-if="!stage || stage.id === 'incident'">
        <slot />
  <div v-if="loading" class="glance bcase-sk" aria-hidden="true">
    <div class="bcase-now"><Sk w="72px" h="18px" /><Sk w="210px" h="52px" /><Sk h="12px" /><Sk w="56%" h="14px" /></div>
    <div class="side2"><p v-for="i in 6" :key="i"><Sk w="84px" h="16px" /><Sk w="120px" h="20px" /></p></div>
  </div>
  <LoadFail v-else-if="error" class="bcase-fail" :error="error" @retry="reload" />
        <template v-else>
    <p v-if="!c && !currentProcess" class="bcase-empty" role="status">연결된 수율 상세 기록이 없습니다.</p>
    <!-- 알람 직후: 얼마나 낮은가, 얼마나 잃었나, 어느 설비에서 언제 어떤 원료로 찍었나 -->
    <h3 v-if="!currentProcess && !readOnly && (!recordState || c?.incident?.incident_id != null) && (!summary || summary.verdict)" ref="incidentTitle" class="bcase-incident-title" tabindex="-1">일탈 발생</h3>
    <div class="glance" :class="{ 'current-process': currentProcess }">
      <div class="bcase-now">
        <p class="q">{{ processName }} 수율</p>
        <strong class="num" :class="{ red: !summary || measured && g.y < g.limit }"><template v-if="!currentProcess">{{ valueText(g.y) }}<i v-if="g.y != null">%</i></template></strong>
        <div class="gauge" :class="{ 'gauge-ok': measured && g.y >= g.limit }" role="img" :aria-label="currentProcess ? '타정 수율 미확정, ' + currentLimitLabel : processName + ' 수율 ' + valueText(g.y) + ', 하한 ' + valueText(g.limit) + ', ' + differenceText">
          <template v-if="currentProcess">
            <div class="track"><i class="okz" style="left: 50%"></i><i class="lim" style="left: 50%"></i></div>
            <p class="lab num"><span style="left: 50%">{{ currentLimitLabel }}</span></p>
          </template>
          <p v-else-if="!measured">기록 없음</p>
          <template v-else>
          <p class="gap num" :style="{ left: Math.min(gp(g.y), gp(g.limit)) + '%', width: Math.abs(gp(g.limit) - gp(g.y)) + '%' }"><b>{{ differenceText }}</b></p>
          <div class="track"><i class="lack" :style="{ left: Math.min(gp(g.y), gp(g.limit)) + '%', width: Math.abs(gp(g.limit) - gp(g.y)) + '%' }"></i><i class="okz" :style="{ left: gp(g.limit) + '%' }"></i><i class="me" :style="{ left: gp(g.y) + '%' }"></i><i class="lim" :style="{ left: gp(g.limit) + '%' }"></i></div>
          <p class="lab num"><span :style="{ left: gp(g.y) + '%' }">이번 <b>{{ g.y.toFixed(3) }}</b></span><span :style="{ left: gp(g.limit) + '%' }">하한 <b>{{ g.limit.toFixed(3) }}</b></span></p>
          </template>
        </div>
      </div>
      <div class="side2 num">
        <dl class="kv">
          <dt>최소 양품 수</dt><dd><template v-if="!currentProcess"><b>{{ quantityText(need) }}</b></template></dd>
          <dt>부족한 양품 수</dt><dd><template v-if="!currentProcess"><b :class="{ red: !summary || short > 0 }">{{ quantityText(short) }}</b></template></dd>
          <dt>설비</dt><dd><template v-if="!currentProcess">{{ g.press ?? '기록 없음' }}</template></dd>
          <dt>{{ processName }} 시작</dt><dd><template v-if="!currentProcess">{{ g.start[0] }}<i>{{ g.start[1] }}</i></template></dd>
          <dt>{{ processName }} 종료</dt><dd><template v-if="!currentProcess">{{ g.end[0] }}<i>{{ g.end[1] }}</i></template></dd>
          <dt>원료 번호</dt><dd><template v-if="!currentProcess">{{ g.lot ?? '기록 없음' }}</template></dd>
          <template v-for="item in extraInfo" :key="item.label">
            <dt>{{ item.label }}</dt><dd :title="currentProcess ? undefined : item.title"><template v-if="!currentProcess">{{ item.value }}<i v-if="item.note">{{ item.note }}</i></template></dd>
          </template>
        </dl>
      </div>
    </div>

    <SimilarTable v-if="!readOnly && c?.result?.similar && similar.no != null" class="simrow" :data="c.result.similar" />

        </template>
      </template>
      <template v-if="(!stage || stage.id === 'rca') && !loading && !error">
    <!-- 승인하면 Agent가 돈다. 6M 여섯 칸이 차례로 채워지고, 끝나면 그 아래에 원인 후보와 조치가 붙는다 -->
    <span v-if="!currentProcess && recordState && actualRca && !readOnly" ref="approvalRcaAnchor" tabindex="-1" aria-label="RCA 영역" class="bcase-rca-anchor"></span>
    <RcaExecutionPanel v-if="!currentProcess && recordState && actualRca && !readOnly" ref="rcaPanel" :remote="actualRca.remote" :report-primary="rcaDashboardReportPrimary(c)" dashboard :quality="readOnly" :report-to="reportTo" :analysis-to="analysisTo" />
    <section v-else-if="!currentProcess && !recordState && analysisVisible" class="bcase-rca" :class="{ 'bcase-run': running, 'bcase-entered': !rcaEntering }">
      <div class="bcase-think" :class="{ 'bcase-think-run': running }">
        <button class="bcase-th" type="button" :disabled="running || !lines.length" :aria-expanded="running || openLog" @click="openLog = !openLog">
          <span v-if="!analysisMissing" class="bcase-orb"><AgentOrb :size="32" :state="running ? (recordState ? 'working' : agent.orb) : 'working'" :still="!running" /></span>
          <span v-if="running">RCA Agent가 분석하는 중</span>
          <span v-else-if="analysisMissing">연결된 RCA 분석 자료가 없습니다.</span>
          <span v-else>{{ !recordState && agent.took ? `RCA Agent가 ${agent.took}초 동안 분석함` : 'RCA Agent 분석 끝' }}</span>
          <svg v-if="!running && lines.length" class="bcase-chev" :class="{ up: openLog }" width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M3 5l4 4 4-4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
        </button>
        <TransitionGroup v-if="running || (openLog && lines.length)" name="bcase-ln" tag="ol" class="bcase-lines">
          <li v-for="l in shown" :key="l.id" class="num">{{ l.text }}</li>
          <li v-if="running" key="now" class="now num">{{ analysisLabel }}</li>
        </TransitionGroup>
      </div>

      <LoadFail v-if="c.rca?.error" :error="c.rca.error" @retry="reload" />
      <p v-else-if="c.rca?.notice" role="status">{{ c.rca.notice }}</p>
      <Sk v-else-if="c.rca?.loading && !running && !c.result" h="56px" />
      <div v-if="running" class="bcase-six">
        <div v-for="h in cells" :key="h.m" class="bcase-m6" :class="[h.tone, { 'wave-once': h.tone !== 'wait' && !h.busy && waveOnce(h.m) }]">
          <span v-if="h.beam" class="bcase-beam" aria-hidden="true"><i></i></span>
          <p class="m">{{ h.m }}</p>
          <b class="num">{{ h.v }}</b>
          <small class="num">{{ h.sub }}</small>
          <span class="bcase-st"><i v-if="h.busy && !h.beam" class="spin"></i>{{ h.text }}</span>
        </div>
      </div>

      <p v-if="c.rcaWorkflow?.status" class="bcase-revision-status" role="status">{{ c.rcaWorkflow.status }}</p>
      <RcaPanel v-if="done" ref="rcaPanel" :inert="c.rca?.loading" :aria-busy="c.rca?.loading" :quality="readOnly" :report-primary="rcaDashboardReportPrimary(c)" :six="c.six" :no="no" :data="c.rcaWorkflow?.status ? c.rcaWorkflow.analysis?.result ?? c.result : c.result" :report-to="c.rcaWorkflow?.status ? c.rcaWorkflow.to : reportTo"  :analysis-to="analysisTo">
        <template v-if="recordState" #actions>
          <p class="rp-acts"><RouterLink v-if="analysisTo" class="btn btn-lg" :to="analysisTo">자세히 보기</RouterLink><RouterLink v-if="reportTo" class="btn btn-lg" :class="{ primary: rcaDashboardReportPrimary(c) }" :to="reportTo">RCA 보고서 보기</RouterLink></p>
        </template>
      </RcaPanel>
    </section>
      </template>
      <template v-if="(!stage || stage.id === 'capa') && recordState && !readOnly && c?.capaExpected">
        <section v-if="c.capaPending" class="bcase-capa-pending"><h3>CAPA 분석</h3><CapaGenerationPending :incident-id="c.incident.incident_id" @reload="reload" /></section>
        <LoadFail v-else-if="c.capaError" :error="c.capaError" @retry="reload" />
        <p v-else-if="c.capaNotice" role="status">{{ c.capaNotice }}</p>
        <QaCapaSummary v-else-if="c.capa" :state="{}" :server="c.capa" :rca-result="c.result" :rca-context="c" :document-to="capaTo" />
      </template>
      <p v-if="stage?.id === 'capa' && recordState && !c?.capaExpected">발급된 CAPA 보고서가 없습니다.</p>
      <TimelineCompletionSummary v-if="stage?.id === 'complete' && recordState && !readOnly" :card="c" />
    </template>
  </component>
</template>

<style scoped>
.bcase-revision-status { color: var(--text-sub-strong); font-size: var(--font-14); margin: var(--space-12) 0; }
.bcase-incident-title { grid-column: 1 / -1; margin: 0; font-size: var(--font-18); color: var(--text-primary); scroll-margin-top: var(--space-24); }
.bcase-timeline :deep(.rp) { padding: 0; border: 0; background: var(--surface-card); animation: none; }
.bcase-timeline :deep(.bcase-incident-title) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.bcase-timeline :deep(.bcase-incident-title:focus-visible) { position: static; width: auto; height: auto; clip-path: none; }
.bcase-empty { grid-column: 1 / -1; color: var(--text-sub-strong); font-size: var(--font-14); }
.glance { grid-column: 1 / -1; display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 0; align-items: start; }
.current-process .bcase-now > strong { min-height: 60px; }
.current-process .gauge { padding-top: 40px; }
.current-process .track { background: var(--danger-soft); }
.bcase-now { padding: 0 56px 0 0; }
.side2 { padding-left: 56px; border-left: 1px solid var(--line); }
.q { margin: 0 0 12px; font-size: 20px; font-weight: 500; line-height: 28px; letter-spacing: -0.01em; color: var(--ink); display: flex; align-items: baseline; gap: 12px; }
.bcase-now strong { display: flex; align-items: baseline; gap: 6px; font-size: 54px; line-height: 60px; font-weight: 300; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
.bcase-now strong i { font-style: normal; font-size: 22px; line-height: 28px; font-weight: 400; letter-spacing: 0; }
.red { color: var(--danger); }
.gauge { position: relative; margin: 40px 0 0; }
.gauge .gap { position: relative; margin: 0 0 10px; height: 30px; border: solid var(--danger); border-width: 0 1.5px; box-sizing: border-box; text-align: center; }
.gauge .gap::before { content: ''; position: absolute; left: 0; right: 0; top: 50%; border-top: 1.5px solid var(--danger); }
.gauge .gap b { position: relative; padding: 0 12px; background: var(--card, #fff); font-size: 22px; font-weight: 500; letter-spacing: -0.01em; color: var(--danger); line-height: 30px; white-space: nowrap; font-variant-numeric: tabular-nums; }
.track { position: relative; height: 14px; border-radius: 7px; background: var(--danger-soft); }
.track .lack { position: absolute; top: 0; bottom: 0; background: var(--danger); }
.track .okz { position: absolute; top: 0; bottom: 0; right: 0; border-radius: 0 7px 7px 0; background: var(--primary-tint, #e8f3ff); }
.track .lim { position: absolute; top: -7px; bottom: -7px; width: 3px; margin-left: -1.5px; border-radius: 2px; background: var(--ink); }
.track .me { position: absolute; top: 50%; width: 24px; height: 24px; border-radius: 50%; background: var(--danger); border: 4px solid #fff; box-shadow: 0 0 0 1.5px var(--danger); transform: translate(-50%, -50%); z-index: 1; box-sizing: border-box; }
.lab { position: relative; height: 24px; margin: 16px 0 0; font-size: 14px; line-height: 24px; color: var(--gray); font-variant-numeric: tabular-nums; }
.lab span { position: absolute; transform: translateX(-50%); white-space: nowrap; }
.lab b { margin-left: 5px; font-size: 16px; font-weight: 500; color: var(--ink); }
.kv { margin: 0; display: grid; grid-template-columns: 132px minmax(0, 1fr); font-variant-numeric: tabular-nums; }
.kv dt, .kv dd { margin: 0; padding: 12px 0; border-top: 1px solid var(--line); display: flex; align-items: baseline; line-height: 28px; }
.kv dt:first-of-type, .kv dt:first-of-type + dd { border-top: 0; padding-top: 0; }
.kv dt { font-size: 16px; color: var(--gray); }
.kv dd { gap: 10px; font-size: 20px; font-weight: 400; color: var(--ink); white-space: nowrap; }
.kv dd b { font-weight: 500; }
.kv dd b.red { color: var(--danger); }
/* 하한 이상인 정상 배치: 같은 자를 빨강 대신 파랑으로 그린다 */
.gauge.gauge-ok .gap, .gauge.gauge-ok .gap::before { border-color: var(--action-primary); }
.gauge.gauge-ok .gap b { color: var(--action-primary-pressed); }
.gauge.gauge-ok .track .lack { background: color-mix(in srgb, var(--action-primary) 45%, var(--surface-card)); }
.gauge.gauge-ok .track .me { background: var(--action-primary); box-shadow: 0 0 0 1.5px var(--action-primary); }
.kv dd i { font-style: normal; color: var(--gray); }
.kv dd { flex-wrap: wrap; }
@media (max-width: 1100px) { .glance { grid-template-columns: 1fr; } .bcase-now { padding: 0 0 24px; } .side2 { padding: 0; border-left: 0; } }

.bcase-fail { grid-column: 1 / -1; }
.bcase-rca-anchor { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); scroll-margin-top: 24px; outline: none; }
.bcase-rca { grid-column: 1 / -1; padding-top: 4px; display: grid; gap: 14px; animation: bcase-in 0.4s ease both; }
/* 같은 화면에서 자료를 다시 불러와 구역이 새로 그려질 때는 들어오는 움직임을 다시 하지 않는다 */
.bcase-rca.bcase-entered { animation: none; }
.bcase-think { display: grid; gap: 10px; padding: 4px 0 2px; }
.bcase-rca.bcase-run { padding: 16px; border-radius: 22px; background: linear-gradient(180deg, #f7f9ff, #fff 60%); }
.bcase-think.bcase-think-run { padding: 14px 18px; border-radius: 16px; background: #fff; border: 1px solid #e3e9f3; }
.bcase-th { display: inline-flex; align-items: center; gap: 8px; justify-self: start; padding: 0; border: 0; background: none; color: #6b7280; font: inherit; font-size: 16px; font-weight: 500; cursor: pointer; }
/* 구슬은 늦게 받는다. 받는 동안에도 자리를 잡아 두어 글자와 아래 줄이 밀리지 않게 한다 */
.bcase-orb { flex: none; width: 32px; height: 32px; }
.bcase-th:disabled { cursor: default; }
.bcase-run .bcase-th { color: #1b64da; }
.bcase-th:not(:disabled):hover { color: var(--ink); }
.bcase-chev { transition: transform 0.2s; }
.bcase-chev.up { transform: rotate(180deg); }
.bcase-lines { list-style: none; margin: 0 0 0 7px; padding: 2px 0 2px 18px; border-left: 1.5px solid #e5e8eb; display: grid; gap: 8px; position: relative; }
.bcase-lines li { position: relative; font-size: 14px; line-height: 1.45; color: #6b7684; }
.bcase-lines li::before { content: ''; position: absolute; left: -22.5px; top: 7px; width: 7px; height: 7px; border-radius: 50%; background: #c9cdd5; box-shadow: 0 0 0 3px #fff; }
.bcase-lines li.now { font-weight: 500; color: #1b64da; }
.bcase-lines li.now::before { background: #3182f6; }
.bcase-six { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 10px; }
.bcase-m6 { word-break: keep-all; overflow-wrap: anywhere; position: relative; padding: 14px 14px 12px; border-radius: 16px; border: 1px solid #e3e9f3; background: var(--soft, #f2f4f6); display: grid; gap: 3px; align-content: start; transition: background 0.3s, box-shadow 0.3s, opacity 0.3s; }
.bcase-m6 .m { margin: 0 0 4px; font-size: 13px; font-weight: 600; color: #4e5968; }
.bcase-m6 > b { font-size: 16px; font-weight: 600; line-height: 22px; }
.bcase-m6 > small { font-size: 13px; line-height: 18px; color: #4e5968; min-height: 18px; }
.bcase-st { justify-self: start; margin-top: 8px; max-width: 100%; min-height: 26px; padding: 3px 10px; border-radius: 13px; background: #e5e8eb; color: #4e5968; font-size: 13px; font-weight: 600; display: inline-flex; align-items: center; gap: 6px; }
.bcase-st .spin { width: 11px; height: 11px; border-width: 2px; }
.bcase-m6.wait { opacity: 0.55; }
.bcase-m6.busy { border-color: transparent; background: #fff; box-shadow: inset 0 0 0 1.5px #ffc342, 0 10px 24px -14px rgba(49, 130, 246, 0.55); }
.bcase-m6.busy .bcase-st { background: #fff9e7; color: #8f4a00; }
.bcase-m6.none > b { color: #4e5968; font-weight: 500; }
/* 5 Why를 하는 칸의 테두리를 따라 도는 빛. 큰 원뿔 그라데이션을 transform으로만 돌리고, 바깥 틀이 테두리 2px만 남기고 가린다 */
.bcase-beam { position: absolute; inset: 0; border-radius: inherit; padding: 2px; overflow: hidden; pointer-events: none; -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); -webkit-mask-composite: xor; mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0); }
.bcase-beam i { position: absolute; inset: -100%; background: conic-gradient(transparent 0 58%, #00b3ff 70%, #00f5d4 80%, #b6ff00 88%, #ff2bd6 95%, transparent 100%); animation: bcase-beam 2.6s linear infinite; }
@keyframes bcase-beam { to { transform: rotate(360deg); } }
@keyframes bcase-in { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
@media (max-width: 1100px) { .bcase-six { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
.simrow { grid-column: 1 / -1; margin-top: 20px; }
.bcase-sk .bcase-now { display: grid; gap: 18px; align-content: start; }
.bcase-sk .side2 { display: grid; gap: 0; }
.bcase-sk .side2 p { margin: 0; height: 53px; display: flex; align-items: center; gap: 48px; border-top: 1px solid #f2f4f6; }
.bcase-sk .side2 p:first-child { border-top: 0; }
/* 자료에서 오는 상태 이름에 걸리는 규칙 */
.bcase-m6.hold .bcase-st { background: #fff9e7; color: #8f4a00; }
/* 진행 줄이 나타나고 사라지는 움직임. 이름이 템플릿의 name에만 나오므로 지울 때 조심한다 */
.bcase-ln-enter-from { opacity: 0; transform: translateY(8px); }
.bcase-ln-leave-to { opacity: 0; transform: translateY(-8px); }
.bcase-ln-enter-active, .bcase-ln-leave-active, .bcase-ln-move { transition: opacity 0.3s, transform 0.3s; }
.bcase-ln-leave-active { position: absolute; }
/* 움직임 줄이기: 켜는 규칙과 같은 무게로, 그 뒤에 둔다 */
@media (prefers-reduced-motion: reduce) {
  .bcase-rca { animation: none; }
  .bcase-beam i { animation: none; background: var(--action-primary, #3182f6); opacity: 0.5; }
  .bcase-m6, .bcase-chev, .bcase-ln-enter-active, .bcase-ln-leave-active, .bcase-ln-move { transition: none; }
  .bcase-ln-enter-from, .bcase-ln-leave-to { transform: none; }
}
</style>
