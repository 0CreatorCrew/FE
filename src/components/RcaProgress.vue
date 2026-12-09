<script setup>
import { computed, defineAsyncComponent } from 'vue'
import { STEPS } from '../agent'
import { RCA_RUN_STATUS } from '../rcaReadContract'
import { rcaProgressTitle } from '../rcaProgressContract'
import { rcaStepGroups } from '../rcaUiPresentation'
import RcaThread from './RcaThread.vue'

const AgentOrb = defineAsyncComponent(() => import('./AgentOrb.vue'))
const props = defineProps({ snapshot: { type: Object, required: true } })
const running = computed(() => props.snapshot.run.status === RCA_RUN_STATUS.RUNNING)
const groups = computed(() => rcaStepGroups(props.snapshot, STEPS))
const title = computed(() => `${rcaProgressTitle(props.snapshot)} / 실행 ${props.snapshot.run.run_no}`)
const wrapper = computed(() => running.value ? { class: 'card rcaprogress-running', 'aria-label': 'RCA 실행 진행' }
  : { run: { at: props.snapshot.run.finished_at, log: [] }, title: title.value, initiallyOpen: false })
</script>

<template>
  <component :is="running ? 'section' : RcaThread" v-bind="wrapper">
    <header v-if="running" class="rcaprogress-header"><AgentOrb :size="32" /><h2>{{ title }}</h2></header>
    <div class="rcaprogress-detail">
      <p class="rcaprogress-meta">{{ snapshot.stage_label }} / 5 Why {{ snapshot.five_why_done }} / {{ snapshot.five_why_total }}</p>
      <ol class="rcaprogress-steps">
        <li v-for="group in groups" :key="group.stage" :class="{ 'rcaprogress-current': group.current }" :aria-current="group.current ? 'step' : undefined">
          <span class="rcaprogress-number">{{ group.stage }}</span>
          <div class="rcaprogress-group"><b>{{ group.label }}</b><ul><li v-for="(step, i) in group.steps" :key="i"><p>{{ step.text }}</p><time v-if="step.at" class="num">{{ step.at }}</time></li></ul></div>
        </li>
      </ol>
      <dl class="rcaprogress-six"><div v-for="cell in snapshot.six_m" :key="cell.category_6m"><dt>{{ cell.category_6m }}</dt><dd>{{ cell.status }}<template v-if="cell.title"> / {{ cell.title }}</template><template v-if="cell.detail"> / {{ cell.detail }}</template></dd></div></dl>
    </div>
  </component>
</template>

<style scoped>
.rcaprogress-header { display: flex; align-items: center; gap: var(--space-12); }
.rcaprogress-header h2 { margin: 0; font-size: var(--font-20); font-weight: 600; }
.rcaprogress-detail { display: grid; gap: var(--space-16); min-width: 0; overflow-wrap: anywhere; }
.rcaprogress-meta { margin: 0; font-size: var(--font-14); color: var(--text-sub-strong); }
.rcaprogress-steps { list-style: none; display: grid; gap: var(--space-8); margin: 0; padding: 0; }
.rcaprogress-steps > li { display: grid; grid-template-columns: 26px minmax(0, 1fr); align-items: start; gap: var(--space-12); padding: var(--space-8); border-radius: var(--radius-12); }
.rcaprogress-current { background: var(--surface-muted); }
.rcaprogress-number { display: grid; place-items: center; width: 26px; height: 26px; border: 1.5px solid var(--border-line); border-radius: 50%; font-size: var(--font-14); }
.rcaprogress-current .rcaprogress-number { border-color: var(--action-primary); }
.rcaprogress-group { min-width: 0; font-size: var(--font-16); }
.rcaprogress-group > b { font-weight: 500; }
.rcaprogress-group ul { list-style: none; display: grid; gap: var(--space-8); padding: var(--space-8) 0 0 var(--space-16); margin: 0; border-left: 2px solid var(--border-line); }
.rcaprogress-group p { margin: 0; font-size: var(--font-14); color: var(--text-sub-strong); }
.rcaprogress-group time { font-size: var(--font-12); color: var(--text-secondary); }
.rcaprogress-six { display: grid; gap: var(--space-8); margin: 0; font-size: var(--font-14); color: var(--text-sub-strong); }
.rcaprogress-six > div { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-12); }
.rcaprogress-six dd { margin: 0; }
</style>
