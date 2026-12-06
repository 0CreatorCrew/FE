<script setup>
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { dashboardStages, linkedAnalysis } from '../qaDashboard'
import { submissionPath } from '../submissions'
import RcaPanel from './RcaPanel.vue'
import SimilarTable from './SimilarTable.vue'
import { similar } from '../similar'
import Sk from './Sk.vue'
import { QA_REVIEW, reviewLabel } from '../reviews'
import currentIcon from '../assets/qa-stage-current.svg'
import doneIcon from '../assets/qa-stage-done.svg'
import waitIcon from '../assets/qa-stage-wait.svg'

const props = defineProps({ batch: { type: Object, required: true }, code: String, request: Object, loading: Boolean, failed: Boolean })
const route = useRoute(), router = useRouter()
const analysis = computed(() => linkedAnalysis(props.request))
const stages = computed(() => dashboardStages(props.request))
const selected = computed(() => analysis.value?.result.cards.some((c) => c.id === route.query.cause) ? route.query.cause : '')
const expanded = computed(() => route.query.analysis === '1')
const context = computed(() => ({ submission: props.request?.id, cause: selected.value || undefined, analysis: expanded.value ? '1' : undefined }))
const target = (suffix = '') => ({ path: submissionPath(props.request) + suffix, query: context.value })
const comparable = computed(() => analysis.value?.result.similar)
const whys = computed(() => (analysis.value?.causes ?? []).filter((c) => !selected.value || c.id === selected.value))
const pendingReview = computed(() => (props.request?.review?.status ?? QA_REVIEW.PENDING) === QA_REVIEW.PENDING)
function stageTitle(stage) {
  return stage.id === 'rca' && stage.state === 'current' && pendingReview.value ? 'RCA 진행 중' : stage.label
}
function chooseCause(cause) { router.replace({ query: { ...route.query, cause: cause || undefined } }) }
function toggleDetails() { router.replace({ query: { ...route.query, analysis: expanded.value ? undefined : '1' } }) }
</script>

<template>
  <section class="qbatch" :aria-label="'Code ' + code + ', Batch ' + batch.no + ' 업무 진행'">
    <Sk v-if="loading" h="360px" />
    <template v-else-if="!failed">
    <section v-for="stage in stages" :key="stage.id" class="qbatch-stage" :class="[stage.state, 'qbatch-' + stage.id]" :aria-current="stage.state === 'current' ? 'step' : undefined">
      <div class="qbatch-track">
        <span class="qbatch-mark" aria-hidden="true">
          <img v-if="stage.state === 'current'" class="qbatch-icon" :src="currentIcon" alt="" />
          <template v-else-if="stage.state === 'done'"><img class="qbatch-icon" :src="doneIcon" alt="" /><svg class="qbatch-check" width="10" height="8" viewBox="0 0 10 8"><path d="M1 4l3 3 5-6" fill="none" stroke="currentColor" stroke-width="2" /></svg></template>
          <img v-else class="qbatch-icon" :src="waitIcon" alt="" />
        </span>
        <div class="qbatch-labels">
          <b>{{ stageTitle(stage) }}</b>
          <small v-if="stage.id === 'rca' && analysis">Agent 분석 완료</small>
          <small v-if="stage.id === 'rca' && request && !pendingReview">{{ reviewLabel(request.review) }}</small>
          <small v-if="stage.id !== 'incident' && stage.state === 'wait'">미시작</small>
        </div>
      </div>
      <div class="qbatch-content">
        <template v-if="stage.id === 'incident'">
          <slot />
          <SimilarTable v-if="comparable && similar.no != null" :data="comparable" />
        </template>
        <template v-else-if="stage.id === 'rca'">
          <h2 id="qa-rca-analysis" class="qbatch-focus" tabindex="-1">RCA 분석</h2>
          <RcaPanel v-if="analysis" :no="batch.no" :data="analysis.result" selectable :selected="selected" :show-whys="expanded && !!whys.length" :whys="whys" @select="chooseCause">
            <template #actions><div class="qbatch-actions"><button class="btn" type="button" :aria-expanded="expanded" @click="toggleDetails">{{ expanded ? '상세 접기' : '자세히 보기' }}</button><RouterLink class="btn btn-lg" :to="target()">RCA 보고서 열기</RouterLink></div></template>
          </RcaPanel>
          <p v-if="analysis && expanded && !whys.length" class="qbatch-note">선택한 후보의 추가 분석 자료가 연결되지 않았습니다.</p>
          <div v-if="!analysis" class="qbatch-note"><p>{{ request ? '제출본에 연결된 RCA 분석 자료가 없습니다.' : '이 제품과 배치에 연결된 QA 검토 요청이 없습니다.' }}</p><RouterLink v-if="request" class="btn btn-lg" :to="target()">RCA 보고서 열기</RouterLink></div>
        </template>
        <p v-else-if="stage.id === 'capa'" class="qbatch-note">RCA 승인 이후의 시정조치와 예방조치 단계입니다.</p>
        <p v-else class="qbatch-note">조치 이행과 유효성 평가 후 일탈 완료를 확인합니다.</p>
      </div>
    </section>
    </template>
  </section>
</template>

<style scoped>
.qbatch { --qbatch-marker-size: 22px; --qbatch-marker-gap: calc(var(--space-12) / 2); --qbatch-stage-border: 1px; --qbatch-stage-gap: var(--space-12); --qbatch-marker-offset: calc(var(--space-16) + var(--space-12) + var(--qbatch-marker-size) / 2); grid-column: 1 / -1; min-width: 0; isolation: isolate; }
.qbatch-actions { display: flex; flex-wrap: wrap; gap: var(--space-8); align-items: center; margin-left: auto; }
.qbatch-actions .btn:not(.btn-lg) { height: var(--btn-h-md); border-radius: var(--radius-12); font-size: var(--font-14); padding: 0 var(--space-16); white-space: nowrap; }
.qbatch-stage { display: grid; grid-template-columns: 124px minmax(0, 1fr); gap: 0; position: relative; padding: var(--space-16); margin-top: var(--qbatch-stage-gap); border: var(--qbatch-stage-border) solid var(--border-line); border-radius: var(--radius-16); background: var(--surface-sub); }
.qbatch-stage.current { border-color: var(--action-primary); background: var(--action-primary-tint); }
/* 아이콘 아래부터 다음 카드 상단까지만 잇고, 카드 상단과 아이콘 사이는 비운다. */
.qbatch-stage::after { content: ''; position: absolute; left: calc(var(--space-16) + var(--qbatch-marker-size) / 2 - 0.5px); top: calc(var(--qbatch-marker-offset) + var(--qbatch-marker-size) / 2); bottom: calc(-1 * var(--qbatch-stage-gap) - var(--qbatch-stage-border)); border-left: 1px solid var(--border-qa-timeline); z-index: 1; pointer-events: none; }
.qbatch-stage.wait::after { border-left-style: dashed; border-color: var(--border-line); }
.qbatch-complete::after { display: none; }
.qbatch-track { position: relative; display: flex; gap: var(--qbatch-marker-gap); align-items: flex-start; padding-top: var(--space-12); }
.qbatch-labels { display: grid; align-content: start; gap: calc(var(--space-4) / 2); min-width: 0; }
.qbatch-labels > b { font-size: var(--font-16); font-weight: 500; line-height: normal; white-space: nowrap; }
.qbatch-labels small { display: block; font-size: var(--font-12); font-weight: 500; line-height: normal; white-space: nowrap; color: var(--text-sub-strong); }
.qbatch-stage.current .qbatch-labels > b { font-weight: 700; }
.qbatch-stage.current .qbatch-labels small { color: var(--action-primary-pressed); }
.qbatch-stage.current .qbatch-track { color: var(--action-primary-pressed); }
.qbatch-mark { position: relative; z-index: 2; width: var(--qbatch-marker-size); height: var(--qbatch-marker-size); flex: none; color: var(--text-on-accent); }
.qbatch-icon, .qbatch-check { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); pointer-events: none; }
.current .qbatch-mark::after { content: ''; position: absolute; inset: -1px; border: 1px solid var(--action-primary); border-radius: 50%; pointer-events: none; animation: qbatch-current-ring 2.6s var(--ease-out) infinite; }
@keyframes qbatch-current-ring { 0% { transform: scale(0.85); opacity: 0.6; } 85%, 100% { transform: scale(1.6); opacity: 0; } }
.qbatch-content { min-width: 0; border: 1px solid var(--border-line); border-radius: var(--radius-14); background: var(--surface-card); padding: var(--space-20); display: grid; gap: var(--space-24); }
.wait { color: var(--text-secondary); }
.qbatch-stage.wait .qbatch-labels small { color: var(--text-secondary); }
.qbatch-stage.wait { padding-block: var(--space-8); --qbatch-marker-offset: calc(var(--space-8) + var(--space-12) + var(--space-4) / 2 + var(--qbatch-marker-size) / 2); }
.qbatch-stage.wait .qbatch-track { padding-top: calc(var(--space-12) + var(--space-4) / 2); }
.wait .qbatch-content { min-height: 44px; padding: var(--space-12) var(--space-16); align-content: center; }
.qbatch-note { margin: 0; color: var(--text-sub-strong); font-size: var(--font-14); line-height: 1.6; }
.qbatch-focus { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.qbatch-focus:focus-visible { position: static; width: auto; height: auto; clip-path: none; font-size: var(--font-18); }
.qbatch-content :deep(.rp) { padding: 0; border: 0; background: var(--surface-card); animation: none; }
@media (max-width: 760px) { .qbatch-stage { grid-template-columns: 1fr; gap: var(--space-16); } .qbatch-content { padding: var(--space-12); margin-left: calc(var(--qbatch-marker-size) + var(--qbatch-marker-gap)); } }
@media (prefers-reduced-motion: reduce) { .current .qbatch-mark::after { animation: none; opacity: 0; } }
</style>
