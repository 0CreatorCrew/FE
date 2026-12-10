<script setup>
import { computed, defineAsyncComponent, ref } from 'vue'
import RcaPanel from './RcaPanel.vue'
import RcaSk from './RcaSk.vue'
import LoadFail from './LoadFail.vue'
import { rcaResultNotice, rcaResultPath, RCA_RUN_STATUS } from '../rcaReadContract'
import { RCA_CONNECTION, rcaProgressTitle, rcaProgressMessage } from '../rcaProgressContract'

const props = defineProps({ remote: { type: Object, required: true }, dashboard: Boolean, quality: Boolean, reportTo: [String, Object], analysisTo: [String, Object] })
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
const message = computed(() => props.remote.awaitingRun && !snapshot.value ? 'RCA 진행 정보를 아직 받지 못했습니다.' : rcaProgressMessage(progress.value))
</script>

<template>
  <div class="rca-execution">
    <section v-if="snapshot && (snapshot.run.status !== RCA_RUN_STATUS.DONE || !result || remote.error || notice)" class="rca-run" :class="{ card: running }" aria-label="RCA 실행 진행">
      <header>
        <button class="rca-run-title" type="button" :disabled="running" :aria-expanded="running || openLog" @click="openLog = !openLog">
          <span class="rca-orb"><AgentOrb :size="32" :state="running ? 'solving' : 'working'" :still="!running || progress.connection !== RCA_CONNECTION.CONNECTED" /></span>
          <span>{{ rcaProgressTitle(snapshot) }}</span>
        </button>
      </header>
      <template v-if="running || openLog">
        <p class="rca-closed">실행 {{ snapshot.run.run_no }} / {{ snapshot.stage_label }}</p>
        <p class="rca-closed">5 Why {{ snapshot.five_why_done }} / {{ snapshot.five_why_total }}</p>
        <ol class="rca-steps">
          <li v-for="(step, i) in snapshot.steps" :key="i"><span class="rca-state">{{ step.stage }}</span><p class="rca-what"><b>{{ step.text }}</b></p></li>
        </ol>
        <dl class="rca-progress-six">
          <div v-for="cell in snapshot.six_m" :key="cell.category_6m" class="rca-progress-cell"><dt>{{ cell.category_6m }}</dt><dd><b v-if="cell.title">{{ cell.title }}</b><p v-if="cell.detail">{{ cell.detail }}</p><span class="rca-progress-status">{{ cell.status }}</span></dd></div>
        </dl>
      </template>
    </section>
    <p v-if="message" class="rca-closed" role="status">{{ message }}<button v-if="progress.connection === RCA_CONNECTION.ERROR || remote.awaitingRun && !snapshot" type="button" class="btn small" @click="remote.reload">진행 다시 연결</button></p>
    <template v-if="showResult">
      <LoadFail v-if="remote.error" :error="remote.error" @retry="remote.reload" />
      <RcaSk v-else-if="remote.loading" />
      <p v-else-if="notice" class="rca-closed" role="status">{{ notice }}<button type="button" class="btn small" @click="remote.reload">다시 불러오기</button></p>
      <template v-else-if="result">
        <RcaPanel ref="resultPanel" detail :dashboard="dashboard" :no="result.batch" :data="result" :whys="result.whys" :six="result.six" :quality="quality" :report-to="reportTo"><template v-if="dashboard" #actions><p class="execution-actions"><RouterLink v-if="analysisDestination" class="btn primary" :to="analysisDestination">자세히 보기</RouterLink><RouterLink v-if="reportTo" class="btn" :to="reportTo">RCA 보고서 보기</RouterLink></p></template></RcaPanel>
        <p v-if="!result.run && progress.connection !== RCA_CONNECTION.MISSING" class="rca-closed">실행 기록 없음</p>
      </template>
    </template>
  </div>
</template>

<style scoped>
.execution-actions { display: flex; gap: 8px; margin: 0; flex-wrap: wrap; }
.rca-execution { display: grid; gap: var(--space-16); }
.rca-run header { padding-bottom: var(--space-4); }
.rca-run-title { display: flex; align-items: center; gap: var(--space-12); border: 0; background: transparent; color: inherit; padding: 0; text-align: left; }
.rca-run-title { font: inherit; font-size: var(--font-16); font-weight: 500; color: var(--text-secondary); }
.rca-orb { flex: none; width: 32px; height: 32px; }
.rca-steps { list-style: none; margin: 0; padding: var(--space-8) var(--space-24) var(--space-24); display: grid; gap: var(--space-8); }
.rca-steps li { display: grid; grid-template-columns: 26px minmax(0, 1fr); align-items: center; gap: var(--space-12); }
.rca-state { width: 26px; height: 26px; border-radius: 50%; border: 1px solid var(--border-line); display: grid; place-items: center; }
.rca-what { margin: 0; }
.rca-run { min-width: 0; display: grid; gap: var(--space-12); }
.rca-run.card { padding: var(--space-16); border: 1px solid var(--border-line); border-radius: var(--radius-16); background: var(--surface-sub); box-shadow: none; }
.rca-run > header { padding: var(--space-12) var(--space-16); border: 1px solid var(--border-line); border-radius: var(--radius-14); background: var(--surface-card); }
.rca-steps { padding: var(--space-8) var(--space-16); }
.rca-what { font-size: var(--font-14); color: var(--text-secondary); line-height: 1.6; }
.rca-what b { font-weight: 500; }
.rca-progress-six { margin: 0; padding: 0; display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: var(--space-12); }
.rca-progress-cell { min-width: 0; padding: var(--space-16); border: 1px solid var(--border-line); border-radius: var(--radius-14); background: var(--surface-card); }
.rca-progress-cell dt { margin-bottom: var(--space-12); font-size: var(--font-14); font-weight: 600; }
.rca-progress-cell dd { display: grid; gap: var(--space-8); margin: 0; overflow-wrap: anywhere; }
.rca-progress-cell dd b { font-size: var(--font-14); line-height: 1.5; }
.rca-progress-cell dd p { margin: 0; font-size: var(--font-12); color: var(--text-secondary); line-height: 1.6; }
.rca-progress-status { font-size: var(--font-12); color: var(--action-primary); }
@media (max-width: 1100px) { .rca-progress-six { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (max-width: 600px) { .rca-progress-six { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.rca-closed { margin: 0; font-size: var(--font-14); color: var(--text-sub-strong); }
</style>
