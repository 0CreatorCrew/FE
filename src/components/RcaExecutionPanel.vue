<script setup>
import { computed, defineAsyncComponent, ref } from 'vue'
import RcaPanel from './RcaPanel.vue'
import RcaSk from './RcaSk.vue'
import LoadFail from './LoadFail.vue'
import { rcaResultNotice, RCA_RUN_STATUS } from '../rcaReadContract'
import { RCA_CONNECTION, rcaProgressTitle, rcaProgressMessage } from '../rcaProgressContract'

const props = defineProps({ remote: { type: Object, required: true }, dashboard: Boolean, quality: Boolean, reportTo: Object })
const AgentOrb = defineAsyncComponent(() => import('./AgentOrb.vue'))
const openLog = ref(false)
const progress = computed(() => props.remote.progress)
const snapshot = computed(() => progress.value.snapshot)
const running = computed(() => snapshot.value?.run.status === RCA_RUN_STATUS.RUNNING)
const result = computed(() => props.remote.data?.result)
const showResult = computed(() => !snapshot.value || snapshot.value.run.status === RCA_RUN_STATUS.DONE)
const notice = computed(() => rcaResultNotice(result.value))
const message = computed(() => rcaProgressMessage(progress.value))
</script>

<template>
  <div class="rca-execution">
    <section v-if="snapshot" class="rca-run" :class="{ card: running }" aria-label="RCA 실행 진행">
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
          <div v-for="cell in snapshot.six_m" :key="cell.category_6m"><dt>{{ cell.category_6m }}</dt><dd>{{ cell.status }}<template v-if="cell.title"> / {{ cell.title }}</template><template v-if="cell.detail"> / {{ cell.detail }}</template></dd></div>
        </dl>
      </template>
    </section>
    <p v-if="message" class="rca-closed" role="status">{{ message }}<button v-if="progress.connection === RCA_CONNECTION.ERROR" type="button" class="btn small" @click="progress.reconnect">진행 다시 연결</button></p>
    <template v-if="showResult">
      <LoadFail v-if="remote.error" :error="remote.error" @retry="remote.reload" />
      <RcaSk v-else-if="remote.loading" />
      <p v-else-if="notice" class="rca-closed" role="status">{{ notice }}<button type="button" class="btn small" @click="remote.reload">다시 불러오기</button></p>
      <template v-else-if="result">
        <RcaPanel detail :dashboard="dashboard" :no="result.batch" :data="result" :whys="result.whys" :six="result.six" :quality="quality" :report-to="reportTo" />
        <p v-if="!result.run && progress.connection !== RCA_CONNECTION.MISSING" class="rca-closed">실행 기록 없음</p>
      </template>
    </template>
  </div>
</template>

<style scoped>
.rca-execution { display: grid; gap: var(--space-16); }
.rca-run header { padding-bottom: var(--space-4); }
.rca-run-title { display: flex; align-items: center; gap: var(--space-12); border: 0; background: transparent; color: inherit; padding: 0; text-align: left; }
.rca-run-title { font: inherit; font-size: 16px; font-weight: 500; color: #6b7280; gap: 8px; }
.rca-orb { flex: none; width: 32px; height: 32px; }
.rca-steps { list-style: none; margin: 0; padding: var(--space-8) var(--space-24) var(--space-24); display: grid; gap: var(--space-8); }
.rca-steps li { display: grid; grid-template-columns: 26px minmax(0, 1fr); align-items: center; gap: var(--space-12); }
.rca-state { width: 26px; height: 26px; border-radius: 50%; border: 1px solid var(--border-line); display: grid; place-items: center; }
.rca-what { margin: 0; }
.rca-progress-six { margin: 0; padding: var(--space-16) var(--space-24); display: grid; gap: var(--space-8); font-size: var(--font-14); color: var(--text-secondary); }
.rca-progress-six > div { display: flex; gap: var(--space-12); }
.rca-progress-six dd { margin: 0; }
.rca-closed { margin: 0; font-size: var(--font-14); color: var(--text-sub-strong); }
</style>
