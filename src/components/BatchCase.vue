<script setup>
// 수율 대시보드의 배치 카드 안쪽. 위: 알람 직후에 보는 것(타정 수율과 하한의 차이, 모자란 양품 수, 설비와 타정 시각, 원료 번호)과 유사 사례 표. 셋업 값은 유사 사례 표에 나온다.
// 아래: 발생 보고서를 승인하면 같은 카드에 이어지는 RCA Agent 분석(진행 줄, 6M 여섯 칸, 원인 후보).
import { computed, ref, watch } from 'vue'
import { api, useLoad } from '../api'
import Sk from './Sk.vue'
import LoadFail from './LoadFail.vue'
import { agent } from '../agent'
import { flow } from '../flow'
import RcaPanel from './RcaPanel.vue'
import SimilarTable from './SimilarTable.vue'
import AgentOrb from './AgentOrb.vue'
import { similar } from '../similar'

const props = defineProps({ no: { type: Number, required: true } })
// 배치 카드의 값은 api로 받는다. 받는 동안에는 같은 자리에 같은 모양의 스켈레톤을 보여 준다
const emit = defineEmits(['loaded'])
const { data: got, loading, error, reload } = useLoad(() => api.batchCase(props.no))
watch(() => props.no, reload)
// 받은 값을 화면(Monitoring)에도 올린다. 받는 동안과 실패했을 때는 null을 올려 유사 사례 고르기를 숨긴다
watch([got, loading], () => emit('loaded', loading.value ? null : got.value), { immediate: true })
const c = computed(() => (loading.value ? null : got.value))
const running = computed(() => agent.running && Number(agent.batch) === props.no)
const done = computed(() => flow.analysed && !running.value)
const openLog = ref(false)
const lines = computed(() => (Number(agent.batch) === props.no ? [...agent.log].reverse() : []))
// 도는 동안에는 방금 한 일 네 줄만, 끝난 뒤 펼치면 전부
const shown = computed(() => (running.value ? lines.value.slice(-4) : lines.value))
const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
const g = computed(() => c.value.glance)
// 하한을 채우는 데 필요한 가장 적은 양품 수: 배치 크기 x 하한
const need = computed(() => Math.round((g.value.theory * g.value.limit) / 100))
// 하한을 채우는 데 모자란 정 수: 배치 크기 x (하한 - 이번 수율)
const short = computed(() => Math.round((g.value.theory * (g.value.limit - g.value.y)) / 100))
// 수율 자: 이번 값과 하한 사이가 가운데 넓게 오도록 양쪽에 같은 여유를 둔다
const gp = (v) => { const pad = (g.value.limit - g.value.y) * 0.42; return ((v - (g.value.y - pad)) / (g.value.limit - g.value.y + pad * 2)) * 100 }
// 6M 한 칸의 지금 상태. Agent가 나아간 만큼 바뀐다(자료 모으기, 가설, 5 Why, 수율과의 관계, 겹침 확인, 번호 매기기)
function cell(i) {
  const h = c.value.six[i]
  if (done.value || agent.step >= 5) return { text: h.result, tone: h.tone }
  if (agent.step < 2) return { text: '대기', tone: 'wait' }
  if (agent.step === 2) return i < agent.whyDone ? { text: '5 Why 끝', tone: 'plain' } : i === agent.whyDone ? { text: '5 Why 중', tone: 'busy', busy: true } : { text: '대기', tone: 'wait' }
  if (h.tone === 'none') return { text: h.result, tone: 'none' }
  return { text: agent.step === 3 ? '수율과 견주는 중' : '겹치는지 확인 중', tone: 'busy', busy: true }
}
</script>

<template>
  <div v-if="loading" class="glance bcase-sk" aria-hidden="true">
    <div class="bcase-now"><Sk w="72px" h="18px" /><Sk w="210px" h="52px" /><Sk h="12px" /><Sk w="56%" h="14px" /></div>
    <div class="side2"><p v-for="i in 6" :key="i"><Sk w="84px" h="16px" /><Sk w="120px" h="20px" /></p></div>
  </div>
  <LoadFail v-else-if="error" class="bcase-fail" @retry="reload" />
  <template v-else-if="c">
    <!-- 알람 직후: 얼마나 낮은가, 얼마나 잃었나, 어느 설비에서 언제 어떤 원료로 찍었나 -->
    <div class="glance">
      <div class="bcase-now">
        <p class="q">타정 수율</p>
        <strong class="num red">{{ g.y.toFixed(3) }}<i>%</i></strong>
        <div class="gauge" role="img" :aria-label="'타정 수율 ' + g.y.toFixed(3) + ', 하한 ' + g.limit.toFixed(3) + '보다 ' + (g.limit - g.y).toFixed(3) + ' 낮음'">
          <p class="gap num" :style="{ left: gp(g.y) + '%', width: gp(g.limit) - gp(g.y) + '%' }"><b>{{ (g.limit - g.y).toFixed(3) }}%p 부족</b></p>
          <div class="track"><i class="lack" :style="{ left: gp(g.y) + '%', width: gp(g.limit) - gp(g.y) + '%' }"></i><i class="okz" :style="{ left: gp(g.limit) + '%' }"></i><i class="me" :style="{ left: gp(g.y) + '%' }"></i><i class="lim" :style="{ left: gp(g.limit) + '%' }"></i></div>
          <p class="lab num"><span :style="{ left: gp(g.y) + '%' }">이번 <b>{{ g.y.toFixed(3) }}</b></span><span :style="{ left: gp(g.limit) + '%' }">하한 <b>{{ g.limit.toFixed(3) }}</b></span></p>
        </div>
      </div>
      <div class="side2 num">
        <dl class="kv">
          <dt>최소 양품 수</dt><dd><b>{{ fmt(need) }}정</b></dd>
          <dt>부족한 양품 수</dt><dd><b class="red">{{ fmt(short) }}정</b></dd>
          <dt>설비</dt><dd>{{ g.press }}</dd>
          <dt>타정 시작</dt><dd>{{ g.start[0] }}<i>{{ g.start[1] }}</i></dd>
          <dt>타정 종료</dt><dd>{{ g.end[0] }}<i>{{ g.end[1] }}</i></dd>
          <dt>원료 번호</dt><dd>{{ g.lot }}</dd>
        </dl>
      </div>
    </div>

    <SimilarTable v-if="c.result?.similar && similar.no != null" class="simrow" :data="c.result.similar" />

    <!-- 승인하면 Agent가 돈다. 6M 여섯 칸이 차례로 채워지고, 끝나면 그 아래에 원인 후보와 조치가 붙는다 -->
    <section v-if="running || done" class="rca" :class="{ 'rca-run': running }">
      <div class="think" :class="{ 'think-run': running }" aria-live="polite">
        <button class="th" type="button" :disabled="running" :aria-expanded="running || openLog" @click="openLog = !openLog">
          <AgentOrb :size="32" :state="running ? agent.orb : 'working'" />
          <span v-if="running" class="shim">RCA Agent가 분석하는 중</span>
          <span v-else>{{ agent.took ? `RCA Agent가 ${agent.took}초 동안 분석함` : 'RCA Agent 분석 끝' }}</span>
          <svg v-if="!running && lines.length" class="chev" :class="{ up: openLog }" width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><path d="M3 5l4 4 4-4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
        </button>
        <TransitionGroup v-if="running || openLog" name="ln" tag="ol" class="lines">
          <li v-for="l in shown" :key="l.id" class="num">{{ l.text }}</li>
          <li v-if="running" key="now" class="now num"><span class="shim">{{ agent.label }}</span></li>
        </TransitionGroup>
      </div>

      <div v-if="running" class="six">
        <div v-for="(h, i) in c.six" :key="h.m" class="m6" :class="[cell(i).tone, { on: cell(i).busy, 'agent-beam': cell(i).busy, 'wave-once': cell(i).tone !== 'wait' && !cell(i).busy }]">
          <p class="m">{{ h.m }}</p>
          <b class="num">{{ h.v }}</b>
          <small class="num">{{ h.sub }}</small>
          <span class="st"><i v-if="cell(i).busy" class="spin"></i>{{ cell(i).text }}</span>
        </div>
      </div>

      <RcaPanel v-if="done" :no="no" :data="c.result" />
    </section>
  </template>
</template>

<style scoped>
.glance { grid-column: 1 / -1; display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 0; align-items: start; }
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
.kv dd i { font-style: normal; color: var(--gray); }
.kv dd { flex-wrap: wrap; }
.st { height: 28px; padding: 0 12px; border-radius: 14px; font-size: 14px; font-weight: 500; display: inline-flex; align-items: center; background: #fff9e7; color: #dd7d02; }
@media (max-width: 1100px) { .glance { grid-template-columns: 1fr; } .bcase-now { padding: 0 0 24px; } .side2 { padding: 0; border-left: 0; } }

.bcase-fail { grid-column: 1 / -1; }
.rca { grid-column: 1 / -1; padding-top: 4px; display: grid; gap: 14px; animation: in 0.4s ease both; }
.rca h3 { margin: 10px 0 0; font-size: 16px; font-weight: 600; }
.think { display: grid; gap: 10px; padding: 4px 0 2px; }
.rca.rca-run { padding: 16px; border-radius: 22px; background: linear-gradient(180deg, #f7f9ff, #fff 60%); }
.think.think-run { padding: 14px 18px; border-radius: 16px; background: #fff; border: 1px solid #e3e9f3; }
.rca-run .m6 { border: 1px solid #e3e9f3; }
.rca-run .m6.on { border-color: transparent; box-shadow: 0 10px 24px -14px rgba(49, 130, 246, 0.55); }
.th { display: inline-flex; align-items: center; gap: 8px; justify-self: start; padding: 0; border: 0; background: none; color: #6b7280; font: inherit; font-size: 16px; font-weight: 500; cursor: pointer; }
.th:disabled { cursor: default; color: #3182f6; }
.th:not(:disabled):hover { color: var(--ink); }
.th .chev { transition: transform 0.2s; } .th .chev.up { transform: rotate(180deg); }
.shim { background: linear-gradient(90deg, #9aa1ad 0%, #9aa1ad 35%, #1f262d 50%, #9aa1ad 65%, #9aa1ad 100%); background-size: 220% 100%; -webkit-background-clip: text; background-clip: text; color: transparent; animation: shim 1.6s linear infinite; }
@keyframes shim { from { background-position: 110% 0; } to { background-position: -110% 0; } }
.lines { list-style: none; margin: 0 0 0 7px; padding: 2px 0 2px 18px; border-left: 1.5px solid #e5e8eb; display: grid; gap: 8px; position: relative; }
.lines li { position: relative; font-size: 14px; line-height: 1.45; color: #8a909b; }
.lines li::before { content: ''; position: absolute; left: -22.5px; top: 7px; width: 7px; height: 7px; border-radius: 50%; background: #c9cdd5; box-shadow: 0 0 0 3px #fff; }
.lines li.now { font-weight: 500; }
.lines li.now::before { background: #3182f6; animation: pulse 1.1s ease-in-out infinite; }
@keyframes pulse { 50% { transform: scale(1.5); opacity: 0.55; } }
@media (prefers-reduced-motion: reduce) { .shim { animation: none; color: #3182f6; background: none; } .lines li.now::before { animation: none; } }
.six { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 10px; }
.m6 { padding: 14px 14px 12px; border-radius: 16px; background: var(--soft, #f2f4f6); display: grid; gap: 3px; align-content: start; transition: background 0.3s, box-shadow 0.3s, opacity 0.3s; }
.m6 .m { margin: 0 0 4px; font-size: 13px; font-weight: 600; color: var(--gray); }
.m6 > b { font-size: 16px; font-weight: 600; line-height: 22px; }
.m6 > small { font-size: 13px; line-height: 18px; color: var(--gray); min-height: 18px; }
.m6 .st { justify-self: start; margin-top: 8px; height: 26px; padding: 0 10px; border-radius: 13px; background: #e5e8eb; color: var(--gray); font-size: 13px; font-weight: 600; display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
.m6 .st .spin { width: 11px; height: 11px; border-width: 2px; }
.m6.wait { opacity: 0.55; }
.m6.on, .m6.busy { background: #fff; box-shadow: inset 0 0 0 1.5px #ffc342, 0 8px 20px -12px rgba(122, 90, 6, 0.5); }
.m6.busy .st { background: #fff9e7; color: #dd7d02; }
.m6.none > b { color: var(--mid); font-weight: 500; }
.six .m6 { padding: 14px 14px 12px; gap: 3px; border-radius: 16px; }
@keyframes in { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
@media (max-width: 1100px) { .six { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
@media (prefers-reduced-motion: reduce) { .rca { animation: none; } }
.simrow { grid-column: 1 / -1; margin-top: 20px; }
.bcase-sk .bcase-now { display: grid; gap: 18px; align-content: start; }
.bcase-sk .side2 { display: grid; gap: 0; }
.bcase-sk .side2 p { margin: 0; height: 53px; display: flex; align-items: center; gap: 48px; border-top: 1px solid #f2f4f6; }
.bcase-sk .side2 p:first-child { border-top: 0; }
.ln-enter-from { opacity: 0; transform: translateY(8px); } .ln-leave-to { opacity: 0; transform: translateY(-8px); }
/* 자료에서 오는 상태 이름에 걸리는 규칙 */
.m6.cause { background: #fff; box-shadow: inset 0 0 0 1.5px var(--danger); }
.m6.cause .st { background: var(--danger); color: #fff; }
.m6.hold .st { background: #fff9e7; color: #dd7d02; }
/* 나타나고 사라지는 움직임. 이름이 템플릿의 name에만 나오므로 지울 때 조심한다 */
.ln-enter-active, .ln-leave-active, .ln-move { transition: opacity 0.3s, transform 0.3s; }
.ln-leave-active { position: absolute; }
</style>
