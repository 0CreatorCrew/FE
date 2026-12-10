<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { dashboardStages, monitoringAnalysis, dashboardFocusTarget, rcaReportPrimary, QA_STAGE } from '../qaDashboard'
import { submissionPath } from '../submissions'
import { capaContext, capaIdentity, consumeCapaFocus } from '../qaCapa'
import QaCapaSummary from './QaCapaSummary.vue'
import QaCompletionReportLink from './QaCompletionReportLink.vue'
import { qaReportProgress } from '../qaCompletionReport'
import RcaPanel from './RcaPanel.vue'
import SimilarTable from './SimilarTable.vue'
import { similar } from '../similar'
import Sk from './Sk.vue'
import { unknownQaStages, unavailableYieldAction } from '../yieldBatchCard'
import LoadFail from './LoadFail.vue'
import { reportEntryState } from '../qaReportNavigation'
import { cascadeDelays, cascadeFilled, DOT_SECONDS, LINE_SECONDS } from '../timelineCascade'

const props = defineProps({ batch: { type: Object, required: true }, code: String, request: Object, capa: { type: Object, required: true }, loading: Boolean, failed: Boolean, focusRequest: Number, recordState: Object })
const route = useRoute(), router = useRouter()
const capa = props.capa, root = ref(null)
const analysis = computed(() => monitoringAnalysis(props.request, capa.state.record))
const stages = computed(() => props.recordState ? props.recordState.data?.workflow?.stages ?? unknownQaStages() : dashboardStages(props.request, capa.state.record))
const displayCapaState = computed(() => props.recordState ? { ...capa.state, unavailableReason: '연결된 CAPA 분석 자료가 없습니다.' } : capa.state)
const progress = computed(() => qaReportProgress(capa.state.record))
const rcaPrimary = computed(() => rcaReportPrimary(props.request, capa.state.record))
// 왼쪽 표시와 선은 지금 단계까지 채워져 있다. 다른 단계에 마우스를 올리거나 초점이 가면 그 단계까지 차례로 채워지고, 벗어나면 차례로 돌아간다
const reached = computed(() => { const list = stages.value; const now = list.findIndex((s) => s.state === QA_STAGE.CURRENT); return now >= 0 ? now : list.findLastIndex((s) => s.state === QA_STAGE.DONE) })
const lit = ref({ active: null, prev: null })
// 마우스가 올라간 단계와 자판 초점이 있는 단계는 따로 적는다(하나가 떠나도 다른 하나가 남아 있으면 그 단계까지 채운다). 마우스가 먼저다
let over = null, keyed = null
const apply = () => { const active = over ?? keyed ?? (reached.value >= 0 ? reached.value : null); if (lit.value.active !== active) lit.value = { active, prev: lit.value.active } }
const hover = (index) => { over = index; apply() }
// Tab으로 옮겨 온 초점만 센다. 프로그램이 준 초점(보고서에서 돌아왔을 때의 도착 초점)과 마우스로 누른 초점은 채움을 바꾸지 않는다
let tabbedAt = -Infinity
const onKey = (event) => { if (event.key === 'Tab') tabbedAt = performance.now() }
onMounted(() => window.addEventListener('keydown', onKey, true))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey, true))
const focusAt = (index) => { keyed = index != null && performance.now() - tabbedAt < 200 ? index : null; apply() }
watch(reached, apply, { immediate: true })
const cascade = (index) => { const filled = cascadeFilled(index, lit.value.active), late = cascadeDelays(index, lit.value.active, lit.value.prev); return { class: { 'qbatch-dot-on': filled.dot, 'qbatch-line-on': filled.line }, dot: { '--qbatch-dot-late': late.dot + 's' }, line: { '--qbatch-line-late': late.line + 's' } } }
const stageStatus = { [QA_STAGE.CURRENT]: '진행 중', [QA_STAGE.DONE]: '완료', [QA_STAGE.WAIT]: '예정' }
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
  <section ref="root" class="qbatch" :style="{ '--qbatch-dot-time': DOT_SECONDS + 's', '--qbatch-line-time': LINE_SECONDS + 's' }" :aria-label="'Code ' + code + ', Batch ' + batch.no + ' 업무 진행'" @pointerleave="hover(null)" @focusout="!$event.currentTarget.contains($event.relatedTarget) && focusAt(null)">
    <Sk v-if="loading" h="360px" />
    <template v-else-if="!failed">
    <section v-for="(stage, index) in stages" :key="stage.id" class="qbatch-stage" :class="[stage.state, 'qbatch-' + stage.id, cascade(index).class]" :aria-current="stage.state === 'current' ? 'step' : undefined" @pointerenter="hover(index)" @focusin="focusAt(index)">
      <i class="qbatch-fill" :style="cascade(index).line" aria-hidden="true"></i>
      <div class="qbatch-track">
        <span class="qbatch-mark" :style="cascade(index).dot" aria-hidden="true">
          <svg v-if="stage.state === 'done'" class="qbatch-check" width="12" height="10" viewBox="0 0 10 8"><path d="M1 4l3 3 5-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
          <b v-else class="num">{{ index + 1 }}</b>
        </span>
        <div class="qbatch-labels">
          <b>{{ stage.label }}</b>
          <!-- 상태 글은 지금 단계에만 둔다. 끝난 단계는 체크 표시가, 아직 오지 않은 단계는 옅은 색이 알린다 -->
          <small v-if="stage.state === 'current' || !stageStatus[stage.state]">{{ stageStatus[stage.state] ?? '기록 없음' }}</small>
        </div>
      </div>
      <div :id="stage.id === 'complete' ? 'qa-deviation-complete' : stage.id === 'incident' ? 'qa-incident-stage' : undefined" class="qbatch-content" :tabindex="['complete', 'incident'].includes(stage.id) ? -1 : undefined" :aria-label="stage.id === 'complete' ? '일탈 완료' : undefined">
        <template v-if="stage.id === 'incident'">
          <slot />
          <LoadFail v-if="recordState?.data?.workflowError" :error="recordState.data.workflowError" @retry="recordState.reload" />
          <SimilarTable v-if="comparable && comparable.kind !== 'capa' && similar.no != null" :data="comparable" />
        </template>
        <template v-else-if="stage.id === 'rca'">
          <h2 id="qa-rca-analysis" class="qbatch-focus" tabindex="-1">RCA 분석</h2>
          <RcaPanel v-if="analysis" :no="batch.no" :data="analysis.result" :comparison="comparison" selectable :selected="selected" :show-whys="expanded && !!whys.length" :whys="whys" @select="chooseCause">
            <template #actions><div class="qbatch-actions"><button class="btn" type="button" :aria-expanded="expanded" @click="toggleDetails">{{ expanded ? '상세 접기' : '자세히 보기' }}</button><RouterLink class="btn btn-lg" :class="{ primary: rcaPrimary }" :to="target()">RCA 보고서 보기</RouterLink></div></template>
          </RcaPanel>
          <p v-if="analysis && expanded && !whys.length" class="qbatch-note">선택한 후보의 추가 분석 자료가 연결되지 않았습니다.</p>
          <div v-if="!analysis" class="qbatch-note"><p>{{ recordState ? '연결된 RCA 분석 자료가 없습니다.' : request ? '제출본에 연결된 RCA 분석 자료가 없습니다.' : '이 제품과 배치에 연결된 품질 담당자 검토 요청이 없습니다.' }}</p><RouterLink v-if="request" class="btn btn-lg" :class="{ primary: rcaPrimary }" :to="target()">RCA 보고서 보기</RouterLink><button v-else-if="recordState" type="button" class="btn btn-lg" disabled :title="unavailableYieldAction">RCA 보고서 보기</button></div>
        </template>
        <QaCapaSummary v-else-if="stage.id === 'capa'" :request="request" :state="displayCapaState" @action="capa.perform" @reload="capa.load()" />
        <div v-else class="qbatch-complete-actions"><button v-if="recordState && !request" type="button" class="btn btn-lg" disabled :title="unavailableYieldAction">완료 보고서 보기</button><QaCompletionReportLink v-else-if="stage.state !== QA_STAGE.WAIT" :record="capa.state.record" :request="request" :loading="capa.state.loading" /></div>
      </div>
    </section>
    </template>
  </section>
</template>

<style scoped>
.qbatch { --qbatch-marker-size: 24px; --qbatch-marker-gap: calc(var(--space-12) / 2); --qbatch-stage-border: 1px; --qbatch-stage-gap: var(--space-12); --qbatch-marker-offset: calc(var(--space-16) + var(--space-12) + var(--qbatch-marker-size) / 2); grid-column: 1 / -1; min-width: 0; isolation: isolate; }
.qbatch-actions { display: flex; flex-wrap: wrap; gap: var(--space-8); align-items: center; margin-left: auto; }
.qbatch-complete-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--space-8); min-width: 0; }
.qbatch-actions .btn:not(.btn-lg) { height: var(--btn-h-md); border-radius: var(--radius-12); font-size: var(--font-14); padding: 0 var(--space-16); white-space: nowrap; }
.qbatch-stage { display: grid; grid-template-columns: 124px minmax(0, 1fr); gap: 0; position: relative; padding: var(--space-16); margin-top: var(--qbatch-stage-gap); border: var(--qbatch-stage-border) solid var(--border-line); border-radius: var(--radius-16); background: var(--surface-sub); }
.qbatch-stage:first-child { margin-top: 0; }
.qbatch-stage.current { border-color: var(--action-primary); background: var(--action-primary-tint); }
/* 아이콘 아래부터 다음 카드 상단까지만 잇고, 카드 상단과 아이콘 사이는 비운다. */
.qbatch-stage::after { content: ''; position: absolute; left: calc(var(--space-16) + var(--qbatch-marker-size) / 2 - 0.5px); top: calc(var(--qbatch-marker-offset) + var(--qbatch-marker-size) / 2); bottom: calc(-1 * var(--qbatch-stage-gap) - var(--qbatch-stage-border)); border-left: 1px solid var(--border-qa-timeline); z-index: 1; pointer-events: none; }
.qbatch-stage.wait::after { border-left-style: dashed; border-color: var(--border-line); }
.qbatch-complete::after { display: none; }
/* 차례로 채워지는 선: 바탕 선과 같은 자리에 겹쳐 두고 위에서부터 편다 */
.qbatch-fill { position: absolute; left: calc(var(--space-16) + var(--qbatch-marker-size) / 2 - 1px); top: calc(var(--qbatch-marker-offset) + var(--qbatch-marker-size) / 2); bottom: calc(-1 * var(--qbatch-stage-gap) - var(--qbatch-stage-border)); width: 2px; border-radius: 1px; background: var(--action-primary); transform: scaleY(0); transform-origin: top; transition: transform var(--qbatch-line-time) ease-in-out var(--qbatch-line-late, 0s); z-index: 2; pointer-events: none; }
.qbatch-line-on > .qbatch-fill { transform: scaleY(1); }
.qbatch-complete > .qbatch-fill { display: none; }
.qbatch-track { position: relative; display: flex; gap: var(--qbatch-marker-gap); align-items: flex-start; padding-top: var(--space-12); }
.qbatch-labels { display: grid; flex: 1; align-content: start; gap: calc(var(--space-4) / 2); min-width: 0; padding-right: var(--space-12); }
.qbatch-labels > b { font-size: var(--font-17); font-weight: 500; line-height: normal; white-space: nowrap; }
.qbatch-labels small { display: block; font-size: var(--font-12); font-weight: 500; line-height: normal; white-space: nowrap; color: var(--text-sub-strong); }
.qbatch-stage.current .qbatch-labels > b { font-weight: 700; }
.qbatch-stage.current .qbatch-labels small { color: var(--action-primary-pressed); }
.qbatch-stage.current .qbatch-track { color: var(--action-primary-pressed); }
.qbatch-mark { position: relative; z-index: 2; width: var(--qbatch-marker-size); height: var(--qbatch-marker-size); flex: none; color: var(--text-on-accent); border-radius: 50%; transition: transform var(--qbatch-dot-time) ease var(--qbatch-dot-late, 0s), box-shadow var(--qbatch-dot-time) ease var(--qbatch-dot-late, 0s); }
.qbatch-dot-on .qbatch-mark { transform: scale(1.1); box-shadow: 0 0 0 2px var(--action-primary); }
.qbatch-mark { display: grid; place-items: center; background: var(--action-primary); font-size: var(--font-13); }
.qbatch-mark b { font-weight: 700; line-height: 1; }
.qbatch-stage.wait .qbatch-mark { background: var(--border-line); color: var(--text-secondary); }
/* 단계가 위에서부터 0.1초 간격으로 차례로 들어온다 */
.qbatch-stage { animation: qbatch-in 0.4s var(--ease-out) both; }
.qbatch-stage:nth-child(2) { animation-delay: 0.1s; } .qbatch-stage:nth-child(3) { animation-delay: 0.2s; } .qbatch-stage:nth-child(4) { animation-delay: 0.3s; } .qbatch-stage:nth-child(n + 5) { animation-delay: 0.4s; }
@keyframes qbatch-in { from { opacity: 0; } }
.qbatch-stage.current .qbatch-mark::after { content: ''; position: absolute; inset: -1px; border: 1px solid var(--action-primary); border-radius: 50%; pointer-events: none; animation: qbatch-current-ring 2.6s var(--ease-out) infinite; }
@keyframes qbatch-current-ring { 0% { transform: scale(0.85); opacity: 0.6; } 85%, 100% { transform: scale(1.6); opacity: 0; } }
.qbatch-content { min-width: 0; border: 1px solid var(--border-line); border-radius: var(--radius-14); background: var(--surface-card); padding: var(--space-20); display: grid; gap: var(--space-24); }
.qbatch-stage.wait { color: var(--text-secondary); }
.qbatch-stage.wait .qbatch-labels small { color: var(--text-secondary); }
.qbatch-stage.wait { padding-block: var(--space-8); --qbatch-marker-offset: calc(var(--space-8) + var(--space-12) + var(--space-4) / 2 + var(--qbatch-marker-size) / 2); }
.qbatch-stage.wait .qbatch-track { padding-top: calc(var(--space-12) + var(--space-4) / 2); }
.qbatch-stage.wait .qbatch-content { min-height: 44px; padding: var(--space-12) var(--space-16); align-content: center; }
.qbatch-note { margin: 0; color: var(--text-sub-strong); font-size: var(--font-14); line-height: 1.6; }
.qbatch-focus { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.qbatch-focus:focus-visible { position: static; width: auto; height: auto; clip-path: none; font-size: var(--font-18); }
.qbatch-content :deep(.rp) { padding: 0; border: 0; background: var(--surface-card); animation: none; }
@media (max-width: 760px) { .qbatch-stage { grid-template-columns: 1fr; gap: var(--space-16); } .qbatch-content { padding: var(--space-12); margin-left: calc(var(--qbatch-marker-size) + var(--qbatch-marker-gap)); } }
@media (prefers-reduced-motion: reduce) { .qbatch-stage { animation: none; } .qbatch-stage.current .qbatch-mark::after { animation: none; opacity: 0; } .qbatch-fill, .qbatch-mark { transition: none; } }
/* 단계마다 옅은 틀로 영역을 나눈다. 지금 단계의 틀만 키 컬러의 옅은 파랑으로 켠다(번쩍이는 색은 쓰지 않는다) */
.qbatch { --qbatch-marker-size: 28px; --qbatch-stage-gap: var(--space-12); }
.qbatch .qbatch-stage { --stage-bg: var(--surface-sub); --gauge-bg: var(--stage-bg); }
.qbatch .qbatch-stage.current { --stage-bg: color-mix(in srgb, var(--action-primary) 2.5%, var(--surface-card)); border-color: color-mix(in srgb, var(--action-primary) 18%, var(--border-line)); background: var(--stage-bg); }
/* 틀 안쪽 좌우를 넉넉히 두고, 왼쪽 단계 칸을 넓혀 제목과 내용이 붙지 않게 한다 */
.qbatch .qbatch-stage { padding-inline: var(--space-24); }
@media (min-width: 761px) { .qbatch .qbatch-stage { grid-template-columns: 184px minmax(0, 1fr); } }
.qbatch .qbatch-stage::after { border-color: var(--border-line); border-left-width: 2px; left: calc(var(--space-24) + var(--qbatch-marker-size) / 2 - 1px); }
.qbatch .qbatch-fill { left: calc(var(--space-24) + var(--qbatch-marker-size) / 2 - 1px); }
.qbatch .qbatch-track { gap: var(--space-8); }
/* 표시와 제목을 조금 내려 오른쪽 내용의 첫 줄과 높이를 맞춘다(예정 단계는 틀이 낮아 그대로 둔다) */
.qbatch .qbatch-stage:not(.wait) { --qbatch-marker-offset: calc(var(--space-16) + var(--space-24) + var(--space-16) + var(--qbatch-marker-size) / 2); }
.qbatch .qbatch-stage:not(.wait) .qbatch-track { padding-top: calc(var(--space-24) + var(--space-16)); }
.qbatch .qbatch-labels { padding-top: calc(var(--space-4) / 2); }
.qbatch .qbatch-labels > b { font-size: var(--font-17); font-weight: 700; color: var(--text-primary); }
.qbatch .qbatch-labels small { font-size: var(--font-13); color: var(--text-secondary); }
.qbatch .qbatch-stage.current .qbatch-labels small { color: var(--action-primary); font-weight: 600; }
.qbatch .qbatch-stage.wait .qbatch-labels > b { color: var(--text-tertiary); font-weight: 500; }
.qbatch .qbatch-mark { font-size: var(--font-14); }
/* 지금 단계는 번지는 고리를 되풀이하지 않고, 번호 원 둘레에 옅은 테를 한 겹 두르는 것으로 알린다 */
.qbatch .qbatch-stage.current .qbatch-mark::after { animation: none; inset: -4px; border: 0; background: none; box-shadow: 0 0 0 4px var(--action-primary-tint); opacity: 1; transform: none; }
</style>
