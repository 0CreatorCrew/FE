<script setup>
// 배치 하나의 RCA 분석. 분석 중이면 여섯 단계가 어디까지 갔는지, 끝났으면 결과(원인 후보, 영향을 준 인자, 6M, 5 Whys)를 보여 준다.
// 결과 화면이 없는 배치(Batch 850)는 분석 기록만 보여 준다.
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, useLoad } from '../api'
import TopBar from '../components/TopBar.vue'
import AgentOrb from '../components/AgentOrb.vue'
import { agent, STEPS } from '../agent'
import { flow } from '../flow'
import RcaPanel from '../components/RcaPanel.vue'
import RcaSk from '../components/RcaSk.vue'
import RcaThread from '../components/RcaThread.vue'
import LoadFail from '../components/LoadFail.vue'
import { runs } from '../runs'

const route = useRoute()
const router = useRouter()
const batch = Number(route.params.batch)
const { data: bc, loading: bcLoading, error: bcError, reload: reloadBc } = useLoad(() => api.batchCase(batch))
const { data, loading, error, reload } = useLoad(() => api.rca(batch))
runs.load()
const run = computed(() => runs.of(batch)[0])
const busy = computed(() => loading.value || bcLoading.value || runs.loading)
const failed = computed(() => error.value || bcError.value)
// 결과 화면은 없고 기록만 남은 배치. 기록도 없으면 목록으로 돌려보낸다
const recordOnly = computed(() => !busy.value && !failed.value && !data.value && Boolean(run.value))
watch([busy, failed, data, run, () => runs.loaded], () => {
  if (!busy.value && !failed.value && runs.loaded && !data.value && !run.value) router.replace('/rca')
})

// 승인은 했는데 분석이 끝나지 않았고 돌고 있지도 않으면(분석 중에 새로 고침) 다시 돌린다
watch(data, (d) => {
  if (d && flow.confirmed && !flow.analysed && !agent.running) agent.start(batch)
})
const analysing = computed(() => agent.running && Number(agent.batch) === batch)
// 끝난 단계 옆에 붙는 결과 한 줄
const notes = computed(() => {
  const hs = data.value?.hypotheses ?? []
  return [data.value?.compare ?? '', `${hs.length}개 남김`, `${agent.whyDone} / ${agent.total}`, '', '', '']
})
const stepNote = (i) => (i < agent.step || (i === 2 && agent.step === 2) ? notes.value[i] : '')
</script>

<template>
  <TopBar :crumbs="[{ label: 'RCA 분석', to: '/rca' }, { label: 'Batch ' + batch }]">
    <template v-if="data && bc && flow.analysed && !analysing">
      <button v-if="!flow.sent" class="btn btn-lg" type="button" @click="agent.start(batch)">다시 분석</button>
      <RouterLink class="btn btn-lg primary" :to="`/reports/${batch}/rca`">조사 보고서 열기</RouterLink>
    </template>
  </TopBar>

  <div class="body">
    <!-- 분석 중: 여섯 단계가 어디까지 갔는지 -->
    <template v-if="analysing">
      <section class="card rca-run">
        <header><AgentOrb :size="32" :state="agent.orb" /><h2>RCA Agent가 분석하는 중</h2></header>
        <ol class="rca-steps">
          <li v-for="(s, i) in STEPS" :key="s.name" :class="{ done: i < agent.step, now: i === agent.step }" :aria-current="i === agent.step ? 'step' : undefined">
            <span class="rca-state">
              <svg v-if="i < agent.step" width="10" height="8" viewBox="0 0 10 8" fill="none" stroke="#fff" stroke-width="2" aria-hidden="true"><path d="M1 4l3 3 5-6" /></svg>
              <span v-else-if="i === agent.step" class="spin"></span>
              <template v-else>{{ i + 1 }}</template>
            </span>
            <p class="rca-what"><b>{{ s.name }}</b><span>{{ s.desc }}</span></p>
            <small class="num">{{ stepNote(i) }}</small>
          </li>
        </ol>
      </section>
      <RcaSk />
    </template>

    <LoadFail v-else-if="failed" @retry="reload(); reloadBc()" />
    <RcaSk v-else-if="busy" />

    <!-- 결과 화면이 없는 배치: 분석 기록만 -->
    <template v-else-if="recordOnly">
      <RcaThread :key="run.id" :run="run" />
      <p class="rca-closed">이 분석은 완료되어 기록만 남아 있습니다</p>
    </template>

    <RcaPanel v-else-if="data && bc && flow.analysed" detail :no="batch" :data="bc.result" :whys="data.causes" :six="bc.six" />
    <!-- 분석이 시작되지 못한 채 멈췄을 때: 다시 돌린다 -->
    <LoadFail v-else @retry="agent.start(batch)" />
  </div>
</template>

<style scoped>
.rca-run header { padding-bottom: 4px; }
.rca-steps { list-style: none; margin: 0; padding: 8px 24px 24px; display: grid; gap: 6px; }
.rca-steps li { display: grid; grid-template-columns: 26px minmax(0, 1fr) auto; align-items: center; gap: 14px; min-height: 52px; padding: 6px 14px 6px 8px; border-radius: 14px; color: var(--text-secondary); }
.rca-steps li.done, .rca-steps li.now { color: var(--text-primary); }
.rca-steps li.now { background: #f3f6ff; }
.rca-state { width: 26px; height: 26px; border-radius: 50%; border: 1.5px solid var(--border-line); background: var(--surface-card); display: grid; place-items: center; font-size: 14px; font-weight: 500; }
.rca-steps li.done .rca-state { background: var(--primary); border-color: var(--primary); }
.rca-steps li.now .rca-state { border-color: var(--primary); }
.rca-state .spin { width: 14px; height: 14px; }
.rca-what { margin: 0; display: grid; gap: 2px; }
.rca-what b { font-size: 16px; font-weight: 500; }
.rca-steps li.now .rca-what b { font-weight: 700; }
.rca-what span { font-size: 14px; color: var(--text-secondary); }
.rca-steps small { font-size: 14px; color: var(--text-sub-strong); white-space: nowrap; }
.rca-closed { margin: 0 0 0 44px; font-size: var(--font-14); color: var(--text-secondary); }
</style>
