<script setup>
import { computed, defineAsyncComponent, ref } from 'vue'
import RcaPanel from './RcaPanel.vue'
import RcaSk from './RcaSk.vue'
import LoadFail from './LoadFail.vue'
import AgentBeam from './AgentBeam.vue'
import { rcaResultNotice, rcaResultPath, RCA_CATEGORIES, RCA_RUN_STATUS } from '../rcaReadContract'
import { RCA_CONNECTION, rcaCellView, rcaProgressTitle, rcaProgressMessage } from '../rcaProgressContract'

const props = defineProps({ remote: { type: Object, required: true }, dashboard: Boolean, reportPrimary: { type: Boolean, default: true }, quality: Boolean, reportTo: [String, Object], analysisTo: [String, Object] })
const AgentOrb = defineAsyncComponent(() => import('./AgentOrb.vue'))
const openLog = ref(false), resultPanel = ref(null)
defineExpose({ titleElement: computed(() => resultPanel.value?.titleElement) })
const progress = computed(() => props.remote.progress)
const snapshot = computed(() => progress.value.snapshot)
const running = computed(() => snapshot.value?.run.status === RCA_RUN_STATUS.RUNNING)
const result = computed(() => props.remote.data?.result)
const analysisDestination = computed(() => props.analysisTo ?? (props.dashboard && result.value?.real && Number.isSafeInteger(result.value.incident_id) && result.value.incident_id > 0 ? { path: rcaResultPath(result.value.incident_id, props.quality), query: { ...props.reportTo?.query, batch: String(result.value.batch) } } : null))
const showResult = computed(() => !snapshot.value && !props.remote.awaitingRun || snapshot.value?.run.status === RCA_RUN_STATUS.DONE)
const notice = computed(() => rcaResultNotice(result.value))
// 승인 직후, 서버의 첫 진행을 받기 전에도 같은 자리에 분석 중 모양을 먼저 보인다(연결이 끊겼거나 실행 기록이 없을 때는 아래 안내가 대신 나온다)
const starting = computed(() => !!props.remote.awaitingRun && !snapshot.value && ![RCA_CONNECTION.MISSING, RCA_CONNECTION.DENIED, RCA_CONNECTION.ERROR].includes(progress.value.connection))
const message = computed(() => starting.value ? '' : props.remote.awaitingRun && !snapshot.value ? 'RCA 진행 정보를 아직 받지 못했습니다.' : rcaProgressMessage(progress.value))
// 도는 동안에는 방금 한 일 네 줄만, 끝난 뒤 펼치면 전부(배치 카드의 Agent 진행 줄과 같다)
const lines = computed(() => { const steps = snapshot.value?.steps ?? []; return running.value ? steps.slice(-4) : steps })
const cells = computed(() => (snapshot.value?.six_m ?? RCA_CATEGORIES.map(item => ({ category_6m: item.name, status: '대기' }))).map(cell => ({ ...cell, view: rcaCellView(cell) })))
</script>

<template>
  <div class="rca-execution" :inert="remote.loading && !!result" :aria-busy="remote.loading">
    <section v-if="starting || snapshot && (snapshot.run.status !== RCA_RUN_STATUS.DONE || !result || remote.error || notice)" class="rca-run" :class="{ card: running || starting }" aria-label="RCA 실행 진행">
      <div class="rca-think" :class="{ 'rca-think-run': running || starting }">
        <button class="rca-run-title" :class="{ on: running || starting }" type="button" :disabled="running || starting" :aria-expanded="running || starting || openLog" @click="openLog = !openLog">
          <span class="rca-orb"><AgentOrb :size="32" :state="running || starting ? 'solving' : 'working'" :still="!starting && (!running || progress.connection !== RCA_CONNECTION.CONNECTED)" /></span>
          <span>{{ starting ? 'RCA Agent가 분석하는 중' : rcaProgressTitle(snapshot) }}</span>
          <svg v-if="!running && !starting" class="rca-chev" :class="{ up: openLog }" width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M3 5l4 4 4-4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
        </button>
        <template v-if="running || starting || openLog">
          <p v-if="snapshot" class="rca-meta num">실행 {{ snapshot.run.run_no }}, 5 Why {{ snapshot.five_why_done }} / {{ snapshot.five_why_total }}</p>
          <ol class="rca-lines" role="log" aria-live="polite">
            <li v-for="(step, i) in lines" :key="i" class="num">{{ step.text }}</li>
            <li v-if="running || starting" class="now num" aria-current="step">{{ starting ? '분석을 시작하는 중' : snapshot.stage_label }}</li>
          </ol>
        </template>
      </div>
      <dl v-if="running || starting || openLog" class="rca-progress-six">
        <div v-for="cell in cells" :key="cell.category_6m" class="rca-progress-cell" :class="cell.view.tone">
          <AgentBeam v-if="cell.view.beam" />
          <dt>{{ cell.category_6m }}</dt>
          <dd><b v-if="cell.title" class="num">{{ cell.title }}</b><p v-if="cell.detail" class="num">{{ cell.detail }}</p><span v-if="cell.view.text" class="rca-progress-status"><i v-if="cell.view.spin" class="spin"></i>{{ cell.view.text }}</span></dd>
        </div>
      </dl>
    </section>
    <p v-if="message" class="rca-closed" role="status">{{ message }}<button v-if="progress.connection === RCA_CONNECTION.ERROR || remote.awaitingRun && !snapshot" type="button" class="btn small" @click="remote.reload">진행 다시 연결</button></p>
    <template v-if="showResult">
      <LoadFail v-if="remote.error" :error="remote.error" @retry="remote.reload" />
      <RcaSk v-else-if="remote.loading && !result" />
      <p v-else-if="notice" class="rca-closed" role="status">{{ notice }}<button type="button" class="btn small" @click="remote.reload">다시 불러오기</button></p>
      <template v-else-if="result">
        <RcaPanel ref="resultPanel" detail :dashboard="dashboard" :no="result.batch" :data="result" :whys="result.whys" :six="result.six" :quality="quality" :report-to="reportTo"><template v-if="dashboard" #actions><p class="execution-actions"><RouterLink v-if="analysisDestination" class="btn btn-lg" :to="analysisDestination">자세히 보기</RouterLink><RouterLink v-if="reportTo" class="btn btn-lg" :class="{ primary: reportPrimary }" :to="reportTo">RCA 보고서 보기</RouterLink></p></template></RcaPanel>
        <p v-if="!result.run && progress.connection !== RCA_CONNECTION.MISSING" class="rca-closed">실행 기록 없음</p>
      </template>
    </template>
  </div>
</template>

<style scoped>
/* 진행 모양은 배치 카드(BatchCase)의 Agent 구역과 맞춘다: 도는 동안 옅은 파란 바탕, 한 일은 점이 찍힌 줄, 지금 하는 일은 파랗게 */
.execution-actions { display: flex; gap: 8px; margin: 0; flex-wrap: wrap; }
.rca-execution { display: grid; gap: var(--space-16); }
.rca-run { min-width: 0; display: grid; gap: var(--space-12); }
.rca-run.card { padding: var(--space-16); border: 0; border-radius: var(--radius-20); background: linear-gradient(180deg, color-mix(in srgb, var(--action-primary) 5%, var(--surface-card)), var(--surface-card) 60%); box-shadow: none; }
.rca-think { display: grid; gap: var(--space-8); padding: var(--space-12) var(--space-16); border: 1px solid var(--border-line); border-radius: var(--radius-14); background: var(--surface-card); }
.rca-think.rca-think-run { border-radius: var(--radius-16); border-color: color-mix(in srgb, var(--action-primary) 14%, var(--border-line)); }
.rca-run-title { display: inline-flex; align-items: center; justify-self: start; gap: var(--space-8); border: 0; background: transparent; padding: 0; text-align: left; font: inherit; font-size: var(--font-16); font-weight: 500; color: var(--text-secondary); cursor: pointer; }
.rca-run-title:disabled { cursor: default; }
.rca-run-title.on { color: var(--action-primary-pressed); }
.rca-run-title:not(:disabled):hover { color: var(--text-primary); }
.rca-chev { transition: transform 0.2s; }
.rca-chev.up { transform: rotate(180deg); }
.rca-orb { flex: none; width: 32px; height: 32px; }
.rca-meta { margin: 0; font-size: var(--font-13); color: var(--text-tertiary); }
.rca-lines { list-style: none; margin: 0 0 0 7px; padding: 2px 0 2px 18px; border-left: 1.5px solid var(--border-line); display: grid; gap: var(--space-8); }
.rca-lines li { position: relative; font-size: var(--font-14); line-height: 1.45; color: var(--text-secondary); }
.rca-lines li::before { content: ''; position: absolute; left: -22.5px; top: 7px; width: 7px; height: 7px; border-radius: 50%; background: var(--border-control); box-shadow: 0 0 0 3px var(--surface-card); }
.rca-lines li.now { font-weight: 500; color: var(--action-primary-pressed); }
.rca-lines li.now::before { background: var(--action-primary); }
.rca-progress-six { margin: 0; padding: 0; display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: var(--space-12); }
.rca-progress-cell { position: relative; min-width: 0; padding: var(--space-12); border: 1px solid var(--border-line); border-radius: var(--radius-16); background: var(--surface-muted); display: grid; gap: var(--space-4); align-content: start; word-break: keep-all; overflow-wrap: anywhere; transition: background 0.3s, box-shadow 0.3s, opacity 0.3s; }
.rca-progress-cell dt { margin-bottom: var(--space-4); font-size: var(--font-13); font-weight: 600; color: var(--text-sub-strong); }
.rca-progress-cell dd { display: grid; gap: var(--space-4); margin: 0; }
.rca-progress-cell dd b { font-size: var(--font-16); font-weight: 600; line-height: 22px; }
.rca-progress-cell dd p { margin: 0; font-size: var(--font-13); color: var(--text-sub-strong); line-height: 18px; }
.rca-progress-status { justify-self: start; margin-top: var(--space-8); max-width: 100%; min-height: 26px; padding: var(--space-4) var(--space-12); border-radius: var(--radius-14); background: var(--border-line); color: var(--text-sub-strong); font-size: var(--font-13); font-weight: 600; display: inline-flex; align-items: center; gap: var(--space-4); }
.rca-progress-status .spin { width: 11px; height: 11px; border-width: 2px; }
.rca-progress-cell.wait { opacity: 0.55; }
/* 지금 보는 칸만 떠오른다 */
.rca-progress-cell.busy { border-color: transparent; background: var(--surface-card); box-shadow: inset 0 0 0 1.5px var(--status-warn), 0 10px 24px -14px color-mix(in srgb, var(--action-primary) 55%, transparent); }
.rca-progress-cell.busy .rca-progress-status { background: var(--status-warn-surface); color: var(--status-warn-text); }
/* 결과: 원인으로 채택된 칸만 도드라지고, 채택되지 않은 칸은 그림자 없이 평평하다 */
.rca-progress-cell.cause { border-color: transparent; background: var(--surface-card); box-shadow: inset 0 0 0 1.5px var(--action-primary), 0 10px 24px -14px color-mix(in srgb, var(--action-primary) 55%, transparent); }
.rca-progress-cell.cause .rca-progress-status { background: var(--action-primary); color: var(--text-on-accent); }
.rca-progress-cell.flat { background: transparent; box-shadow: none; }
.rca-progress-cell.flat dd b { font-weight: 500; color: var(--text-sub-strong); }
.rca-progress-cell.flat .rca-progress-status { padding: 0; min-height: 0; background: none; font-weight: 500; color: var(--text-secondary); }
@media (max-width: 1100px) { .rca-progress-six { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 600px) { .rca-progress-six { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (prefers-reduced-motion: reduce) { .rca-progress-cell, .rca-chev { transition: none; } }
.rca-closed { margin: 0; font-size: var(--font-14); color: var(--text-sub-strong); }
</style>
