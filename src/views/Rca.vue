<script setup>
// 배치 하나의 RCA 분석. 분석 중이면 여섯 단계가 어디까지 갔는지, 끝났으면 결과(원인 후보, 영향을 준 인자, 6M, 5 Whys)를 보여 준다.
// 결과 화면이 없는 배치(Batch 850)는 분석 기록만 보여 준다.
import { computed, defineAsyncComponent, nextTick, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, useLoad } from '../api'
import TopBar from '../components/TopBar.vue'
import { agent, STEPS } from '../agent'
import { flow } from '../flow'
import RcaPanel from '../components/RcaPanel.vue'
import RcaSk from '../components/RcaSk.vue'
import Sk from '../components/Sk.vue'
import { skCount, skSeen } from '../skCount'
import RcaThread from '../components/RcaThread.vue'
import LoadFail from '../components/LoadFail.vue'
import { processReportTarget, processReportBackLink, processReportFromDashboard } from '../processReportNavigation'
import { runs } from '../runs'
import { useRcaRead } from '../useRcaRead'
import RcaExecutionPanel from '../components/RcaExecutionPanel.vue'
import { serverRcaReportTarget } from '../rcaReportNavigation'
import { toast } from '../toast'
import { INCIDENT_STATUS } from '../incidentQuery'
import { auth, AUTH_STATE } from '../auth'

// 구슬은 그릴 때 받는다(엔진이 따로 떨어진 묶음이다). 받는 동안에도 자리는 잡아 둔다
const AgentOrb = defineAsyncComponent(() => import('../components/AgentOrb.vue'))

const route = useRoute()
const router = useRouter()
const realRoute = !!route.meta.rcaIncident
const remote = useRcaRead(() => realRoute ? route.params.incidentId : null)
const result = computed(() => remote.data?.result)
const reanalysisReport = useLoad(() => realRoute && !route.meta.qa ? api.serverRcaReport({ incidentId: Number(route.params.incidentId) }) : Promise.resolve(null))
const reanalysisAllowed = computed(() => !reanalysisReport.loading.value && !reanalysisReport.error.value && [INCIDENT_STATUS.RCA_RUNNING, INCIDENT_STATUS.RCA_WRITING].includes(reanalysisReport.data.value?.serverRcaReport.status))
const realReportTarget = computed(() => !remote.loading && !remote.error && serverRcaReportTarget(result.value, !!route.meta.qa, auth.user?.personId, route, window.history.state))
const dashboardBack = computed(() => {
  const prefix = route.meta.qa ? '/qa' : '', origin = window.history.state?.rcaAnalysisOrigin
  const focus = !route.meta.qa ? { processApprovalRcaFocus: { incidentId: Number(route.params.incidentId), code: String(route.query.code ?? result.value?.code ?? ''), batch: String(route.query.batch ?? result.value?.batch ?? '') } } : {}
  if (origin?.incidentId === Number(route.params.incidentId) && [prefix + '/monitoring', prefix + '/monitoring/history'].includes(origin.path) && String(origin.query?.batch) === String(route.query.batch) && String(origin.query?.code) === String(route.query.code)) return { path: origin.path, query: { ...origin.query }, state: focus }
  return { path: prefix + '/monitoring', query: { code: route.query.code, batch: route.query.batch ?? result.value?.batch }, state: focus }
})
const crumbs = computed(() => realRoute ? [{ label: '수율 대시보드', to: dashboardBack.value }, { label: result.value ? 'Batch ' + result.value.batch : '사건 ' + route.params.incidentId }] : [mockBack.value, { label: 'Batch ' + batch }])
const batch = Number(route.params.batch)
const { data: bc, loading: bcLoading, error: bcError, reload: reloadBc } = useLoad(() => realRoute ? Promise.resolve(null) : api.batchCase(batch))
const { data, loading, error, reload } = useLoad(() => realRoute ? Promise.resolve(null) : api.rca(batch))
if (!realRoute) runs.load()
const run = computed(() => runs.of(batch)[0])
const mockBack = computed(() => processReportFromDashboard(bc.value?.reportIdentity, window.history.state)
  ? processReportBackLink(bc.value.reportIdentity, window.history.state, 'rca')
  : { label: 'RCA 분석', to: '/rca' })
const reportTarget = computed(() => processReportTarget(bc.value?.reportIdentity, '/reports/' + batch + '/rca', route, window.history.state))
const busy = computed(() => loading.value || bcLoading.value || runs.loading)
const failed = computed(() => error.value || bcError.value)
// 결과 화면은 없고 기록만 남은 배치. 기록도 없으면 목록으로 돌려보낸다
// 결과가 있는 배치와 기록만 있는 배치는 높이가 크게 다르고, 어느 쪽인지는 자료가 와야 안다. 다 그려진 뒤의 본문 높이를 배치와 폭마다 적어 두고 다음 방문의 스켈레톤을 그 높이로 그린다
const bodyEl = ref(null)
const heightKey = () => 'rca-height:' + (realRoute ? route.params.incidentId : batch) + ':' + window.innerWidth
const seenHeight = () => skCount(heightKey(), 0, 20000)
watch(() => busy.value, async (waiting) => {
  if (waiting || failed.value) return
  await nextTick()
  const box = bodyEl.value
  if (!box) return
  const pad = getComputedStyle(box)
  skSeen(heightKey(), Math.round(box.scrollHeight - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom)), 20000)
}, { immediate: true, flush: 'post' })
const recordOnly = computed(() => !busy.value && !failed.value && !data.value && Boolean(run.value))
watch([busy, failed, data, run, () => runs.loaded], () => {
  if (realRoute) return
  if (!busy.value && !failed.value && runs.loaded && !data.value && !run.value) router.replace('/rca')
})

// 분석은 사람이 단추를 눌렀을 때만 시작한다. 누른 단추는 사라지므로 초점을 분석 중 제목으로 옮긴다
const runTitle = ref(null), checkingReanalysis = ref(false), reanalysisSent = ref(false)
async function checkRealReanalysis() {
  if (!realRoute || !reanalysisAllowed.value || route.meta.qa || auth.user?.role !== 'process' || auth.status !== AUTH_STATE.READY || auth.pending || auth.reloading || auth.recoverable || checkingReanalysis.value || reanalysisSent.value || remote.loading || remote.progress.snapshot?.run.status === 'running') return
  const owner = auth.user, version = auth.version(), path = route.fullPath
  checkingReanalysis.value = true
  try {
    const report = await api.serverRcaReport({ incidentId: Number(route.params.incidentId) })
    if (auth.user !== owner || auth.version() !== version || route.fullPath !== path) return
    if (![INCIDENT_STATUS.RCA_RUNNING, INCIDENT_STATUS.RCA_WRITING].includes(report.serverRcaReport.status)) {
      toast.show('fail', '현재 단계에서는 RCA를 다시 분석할 수 없습니다.'); return
    }
    reanalysisSent.value = true
    await api.restartRcaAnalysis(Number(route.params.incidentId))
    if (auth.user !== owner || auth.version() !== version || route.fullPath !== path) return
    remote.progress.reconnect()
    await remote.reload()
    toast.show('ok', 'RCA 분석을 다시 시작했습니다.')
  } catch (error) {
    if (error.code === 'rca_running') remote.progress.reconnect()
    if (error.status && error.status < 500) reanalysisSent.value = false
    if (auth.user === owner && auth.version() === version && route.fullPath === path) toast.show('fail', error.message || 'RCA 재분석 요청 상태를 확인하지 못했습니다. 중복 실행하지 말고 진행 상태를 확인해 주세요.')
  }
  finally { checkingReanalysis.value = false }
}
async function startRun() {
  if (realRoute) return
  agent.start(batch)
  await nextTick()
  runTitle.value?.focus()
}
const analysing = computed(() => !realRoute && agent.running && Number(agent.batch) === batch)
// 끝난 단계 옆에 붙는 결과 한 줄. 개수는 Agent가 가진 값을 쓴다(이 화면의 자료가 아직 안 왔어도 맞게)
const notes = computed(() => [data.value?.compare ?? '', agent.total ? `${agent.total}개 남김` : '', `${agent.whyDone} / ${agent.total}`, '', '', ''])
const stepNote = (i) => (i < agent.step || (i === 2 && agent.step === 2) ? notes.value[i] : '')
</script>

<template>
  <TopBar :crumbs="crumbs">
    <template v-if="realRoute && !route.meta.qa">
      <button class="btn btn-lg" type="button" :disabled="!reanalysisAllowed || !!route.meta.qa || remote.loading || checkingReanalysis || reanalysisSent || remote.progress.snapshot?.run.status === 'running'" @click="checkRealReanalysis">다시 분석</button>
      <RouterLink v-if="realReportTarget" class="btn btn-lg primary" :to="realReportTarget">승인하기</RouterLink>
      <button v-else class="btn btn-lg primary" type="button" disabled title="연결된 실제 RCA 보고서 조회를 확인해 주세요.">승인하기</button>
    </template>
    <template v-else-if="!realRoute && data && bc && flow.analysed && !analysing">
      <button v-if="!flow.sent" class="btn btn-lg" type="button" @click="startRun">다시 분석</button>
      <RouterLink class="btn btn-lg primary" :to="reportTarget">RCA 보고서 보기</RouterLink>
    </template>
  </TopBar>

  <div ref="bodyEl" class="body">
    <template v-if="realRoute">
      <RcaExecutionPanel :remote="remote" :quality="!!route.meta.qa" :report-to="realReportTarget" />
    </template>
    <template v-else>
    <!-- 분석 중: 여섯 단계가 어디까지 갔는지 -->
    <template v-if="analysing">
      <section class="card rca-run">
        <header><span class="rca-orb"><AgentOrb :size="32" :state="agent.orb" /></span><h2 ref="runTitle" tabindex="-1">RCA Agent가 분석하는 중</h2></header>
        <ol class="rca-steps">
          <li v-for="(s, i) in STEPS" :key="s.name" :class="{ done: i < agent.step, now: i === agent.step }" :aria-current="i === agent.step ? 'step' : undefined">
            <span class="rca-state">
              <template v-if="i < agent.step"><svg width="10" height="8" viewBox="0 0 10 8" fill="none" stroke="#fff" stroke-width="2" aria-hidden="true"><path d="M1 4l3 3 5-6" /></svg><span class="rca-hide">끝남</span></template>
              <template v-else-if="i === agent.step"><span class="spin"></span><span class="rca-hide">하는 중</span></template>
              <template v-else>{{ i + 1 }}</template>
            </span>
            <p class="rca-what"><b>{{ s.name }}</b><span>{{ s.desc }}</span></p>
            <small class="num">{{ stepNote(i) }}</small>
          </li>
        </ol>
      </section>
      <RcaSk />
    </template>

    <LoadFail v-else-if="failed" :error="failed" @retry="reload(); reloadBc()" />
    <Sk v-else-if="busy && seenHeight()" :h="seenHeight() + 'px'" role="status" aria-label="분석 결과 불러오는 중" :aria-hidden="false" />
    <RcaSk v-else-if="busy" />

    <!-- 결과 화면이 없는 배치: 분석 기록만 -->
    <template v-else-if="recordOnly">
      <RcaThread :key="run.id" :run="run" />
      <p class="rca-closed">이 분석은 완료되어 기록만 남아 있습니다</p>
    </template>

    <RcaPanel v-else-if="data && bc && flow.analysed" detail :no="batch" :data="bc.result" :whys="data.causes" :six="bc.six" />
    <!-- 승인은 했는데 분석이 끝나지 않았을 때(분석 중에 새로 고침 등): 사람이 눌러서 돌린다 -->
    <p v-else-if="data && bc && flow.confirmed" class="rca-idle">분석이 끝나지 않았습니다<button type="button" class="btn small" @click="startRun">RCA 분석하기</button></p>
    </template>
  </div>
</template>

<style scoped>
.rca-progress-six { margin: 0; padding: var(--space-16) var(--space-24); display: grid; gap: var(--space-8); font-size: var(--font-14); color: var(--text-secondary); }
.rca-progress-six > div { display: flex; gap: var(--space-12); }
.rca-progress-six dd { margin: 0; }
.rca-run header { padding-bottom: 4px; }
.rca-orb { flex: none; width: 32px; height: 32px; }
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
.rca-what span { font-size: 14px; color: var(--text-sub-strong); }
.rca-steps small { font-size: 14px; color: var(--text-sub-strong); white-space: nowrap; }
.rca-closed { margin: 0 0 0 44px; font-size: var(--font-14); color: var(--text-sub-strong); }
.rca-idle { margin: 0; display: flex; align-items: center; justify-content: center; gap: var(--space-16); min-height: 160px; padding: var(--space-24); border-radius: var(--radius-24); background: var(--surface-card); font-size: var(--font-15); color: var(--text-sub-strong); }
.rca-hide { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.rca-run h2:focus:not(:focus-visible) { outline: 0; }
.rca-run h2:focus-visible { outline: 2px solid rgba(49, 130, 246, 0.55); outline-offset: 4px; border-radius: 8px; }
</style>
