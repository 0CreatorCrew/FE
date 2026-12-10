<script setup>
// 근거 자료. 6M 여섯 탭마다 그래프 하나, 값 표, 기록 표가 나온다. 원인 후보가 쓴 값에는 그 번호(R1, R2)가 붙는다.
// 그래프의 단위는 항목 이름에 적고(chart.unit, "경도 (N)") 값에는 숫자만 둔다.
// 그래프 색: 그래프의 값이 원인 후보의 근거이면(chart.used) 이번 값이 빨강, 아니면 파랑, 평소와 견주는 값은 회색이다.
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { api, useLoad } from '../api'
import TopBar from '../components/TopBar.vue'
import Sk from '../components/Sk.vue'
import { skCount, skSeen } from '../skCount'
import LoadFail from '../components/LoadFail.vue'
import CompareBars from '../components/CompareBars.vue'
import RcaSeriesPlot from '../components/RcaSeriesPlot.vue'
import { useRcaRead } from '../useRcaRead'
import { RCA_CATEGORIES, rcaResultPath, rcaEvidencePath, rcaResultNotice } from '../rcaReadContract'
import { RCA_CONNECTION, rcaProgressMessage } from '../rcaProgressContract'

const route = useRoute()
const realRoute = !!route.meta.rcaIncident
const batch = Number(route.params.batch)
const remote = useRcaRead(() => realRoute ? route.params.incidentId : null, () => route.params.tab || 'material')
const local = useLoad(() => realRoute ? Promise.resolve(null) : api.rcaSources(batch))
const data = computed(() => local.data.value)
const loading = computed(() => realRoute ? remote.loading : local.loading.value)
const error = computed(() => realRoute ? remote.error : local.error.value)
const reload = () => realRoute ? remote.reload() : local.reload()
const result = computed(() => remote.data?.result)
const notice = computed(() => rcaResultNotice(remote.progress.snapshot ?? result.value))
const progressMessage = computed(() => rcaProgressMessage(remote.progress))
const tab = computed(() => realRoute ? remote.data?.evidence : data.value?.tabs.find(t => t.id === (route.params.tab || 'material')) ?? data.value?.tabs[0])
const selectedTab = computed(() => realRoute ? route.params.tab || 'material' : tab.value?.id)
const tabs = computed(() => realRoute ? RCA_CATEGORIES.map(item => ({ ...item, usedBy: item.id === tab.value?.id ? tab.value.usedBy : [] })) : data.value?.tabs ?? [])
const crumbs = computed(() => realRoute ? [{ label: 'RCA 분석', to: rcaResultPath(route.params.incidentId, !!route.meta.qa) },
  { label: result.value ? 'Batch ' + result.value.batch : '사건 ' + route.params.incidentId, to: rcaResultPath(route.params.incidentId, !!route.meta.qa) }, { label: '근거 자료' }]
  : [{ label: 'RCA 분석', to: '/rca/' + batch }, { label: 'Batch ' + batch, to: '/rca/' + batch }, { label: '근거 자료' }])
const pct = (v, lo, hi) => ((v - lo) / (hi - lo)) * 100
const comma = (v) => v.toLocaleString('ko-KR')

// 그래프마다 미리 셈해 둔다(템플릿에서 줄마다 다시 세지 않게)
const batches = computed(() => {
  const bars = tab.value?.chart?.type === 'batches' ? tab.value.chart.bars : []
  const top = Math.max(1, ...bars.map((b) => b.value))
  const groups = [...new Set(bars.map((b) => b.group))].map((name) => ({ name, span: bars.filter((b) => b.group === name).length }))
  return { bars: bars.map((b) => ({ ...b, text: comma(b.value), height: (b.value / top) * 150 + 'px', other: b.group !== bars[0].group })), groups }
})
const segments = computed(() => {
  const rows = tab.value?.chart?.type === 'segments' ? tab.value.chart.rows : []
  const top = Math.max(1, ...rows.map((r) => r.total))
  return rows.map((r) => ({ ...r, width: (r.total / top) * 100 + '%' }))
})
const ranges = computed(() => {
  const rows = tab.value?.chart?.type === 'ranges' ? tab.value.chart.rows : []
  const at = (r, v) => pct(v, r.lo, r.hi)
  const line = (r, name, v) => ({ name, lo: v[0], hi: v[1], left: at(r, v[0]) + '%', width: at(r, v[1]) - at(r, v[0]) + '%', loRight: 100 - at(r, v[0]) + '%', hiLeft: at(r, v[1]) + '%' })
  // base: 평소 최솟값의 자리. 두 줄에 걸친 세로선으로 그려서 두 막대의 시작이 다른 것이 보인다
  return rows.map((r) => ({ label: `${r.label} (${r.unit})`, base: at(r, r.usual[0]) + '%', lines: [line(r, '이번', r.now), line(r, '평소', r.usual)] }))
})

// 고른 탭 밑의 흰 알약. 탭마다 너비가 달라서, 고른 탭의 자리와 너비를 재서 그리로 옮긴다
const bar = ref(null)
const pill = ref(null)
async function place() {
  await nextTick()
  const el = bar.value?.querySelector('[aria-current]')
  if (el) pill.value = { width: el.offsetWidth + 'px', transform: `translateX(${el.offsetLeft}px)` }
}
watch([selectedTab, loading], place, { immediate: true, flush: 'post' })
// 좁은 폭에서는 카드 안의 글이 줄을 바꿔 높이가 달라진다. 왼쪽 두 카드와 아래 표 카드(2번)의 높이를 폭마다 적어 두었다가 다음 방문의 스켈레톤에 쓴다
const grid = ref(null)
// 탭마다 카드 높이가 다르므로(자재 432, 방법 237) 탭도 열쇠에 넣는다
// 자료가 오기 전에도 같은 열쇠가 되도록 주소의 탭 값을 쓴다
const cardKey = (i) => 'rsrc-card:' + (route.params.tab || 'material') + ':' + i + ':' + window.innerWidth
// 처음 보는 좁은 폭(400 이하)에서는 잰 값을 쓴다: 그림 카드 459, 값 카드 240, 표 카드는 폭 340 이하에서만 줄이 바뀌어 362
const cardFirst = (i) => window.innerWidth > 400 ? 0 : i === 0 ? 459 : i === 1 ? 240 : window.innerWidth <= 340 ? 362 : 0
const cardSeen = (i) => { const height = skCount(cardKey(i), 0, 5000) || cardFirst(i); return height ? { height: height + 'px', boxSizing: 'border-box', overflow: 'hidden' } : null }
// 카드는 두 번에 걸쳐 자리를 잡는다(폭 320의 표 카드가 312였다가 8ms 뒤 360). 그려진 직후와 조금 뒤에 한 번 더 잰다
let cardTimer = 0
function recordCards() {
  grid.value?.querySelectorAll('.rsrc-left > .card').forEach((card, i) => { if (i < 2) skSeen(cardKey(i), Math.round(card.offsetHeight), 5000) })
  const table = grid.value?.querySelector('.card.rsrc-table')
  if (table) skSeen(cardKey(2), Math.round(table.offsetHeight), 5000)
}
watch(loading, async (waiting) => {
  clearTimeout(cardTimer)
  if (waiting) return
  await nextTick()
  recordCards()
  cardTimer = window.setTimeout(recordCards, 300)
}, { immediate: true, flush: 'post' })
onBeforeUnmount(() => clearTimeout(cardTimer))
</script>

<template>
  <TopBar :crumbs="crumbs" />
  <div class="body">
    <p v-if="realRoute && progressMessage" class="rsrc-empty" role="status">{{ progressMessage }}<button v-if="remote.progress.connection === RCA_CONNECTION.ERROR" type="button" class="btn small" @click="remote.progress.reconnect">진행 다시 연결</button></p>
    <LoadFail v-if="!realRoute && (error || (!loading && !tab))" :error="error" @retry="reload" />
    <template v-else>
      <nav ref="bar" class="rsrc-tabs" aria-label="6M">
        <span v-if="pill" class="rsrc-pill" :style="pill" aria-hidden="true"></span>
        <template v-if="loading && !realRoute"><span v-for="i in 6" :key="i" class="rsrc-sk-tab" aria-hidden="true"><Sk :w="i % 2 ? '56px' : '36px'" h="20px" /></span></template>
        <template v-else>
          <RouterLink v-for="t in tabs" :key="t.id" :to="realRoute ? rcaEvidencePath(route.params.incidentId, t.id, !!route.meta.qa) : `/rca/${batch}/sources/${t.id}`" :aria-current="t.id === selectedTab ? 'page' : undefined" replace>
            {{ t.name }}<span v-for="r in t.usedBy" :key="r" class="rsrc-used">{{ r }}</span>
          </RouterLink>
        </template>
      </nav>

      <template v-if="realRoute && error">
        <LoadFail :error="error" @retry="reload" />
        <p v-if="remote.progress.snapshot" class="rsrc-empty">분석은 완료됐지만 결과·근거를 불러오지 못했습니다.</p>
      </template>
      <p v-else-if="realRoute && notice" class="rsrc-empty">{{ notice }}<button type="button" class="btn small" @click="reload">다시 불러오기</button></p>
      <div v-else-if="loading" class="rsrc-grid" role="status" aria-label="근거 자료 불러오는 중">
        <div class="rsrc-left" aria-hidden="true">
          <div class="card rsrc-sk-card rsrc-sk-chart" :style="cardSeen(0)"><p><Sk w="200px" h="22px" /></p><Sk h="323px" /></div>
          <div class="card rsrc-sk-card rsrc-sk-kv" :style="cardSeen(1)"><p><Sk w="100px" h="22px" /></p><span v-for="i in 3" :key="i"><Sk w="96px" h="18px" /><Sk w="160px" h="18px" /></span></div>
        </div>
        <div class="card rsrc-table rsrc-sk-table" :style="cardSeen(2)" aria-hidden="true"><p v-for="i in 6" :key="i"><Sk :w="i === 1 ? '48px' : '120px'" :h="i === 1 ? '14px' : '18px'" /><Sk :w="i === 1 ? '48px' : '72px'" :h="i === 1 ? '14px' : '18px'" /></p></div>
      </div>

      <div v-else-if="tab" ref="grid" class="rsrc-grid" :class="{ single: !tab.table }">
        <div class="rsrc-left">
          <section v-for="chart in (tab.charts ?? [tab.chart].filter(Boolean))" :key="chart.key ?? chart.title" class="card">
            <header><h2>{{ chart.title ?? chart.name }}<template v-if="chart.real && chart.unit"> ({{ chart.unit }})</template></h2></header>
            <div class="rsrc-chart" :class="{ cause: (chart.used ?? []).length }">
              <p v-if="chart.unit && !chart.real" class="rsrc-unit">{{ chart.unit }}</p>
              <RcaSeriesPlot v-if="chart.real" :chart="chart" />
              <CompareBars v-else-if="chart.type === 'compare'" :bars="chart.bars" :cause="(chart.used ?? []).length > 0" />

              <template v-else-if="chart.type === 'batches'">
                <div class="rsrc-cols">
                  <div v-for="b in batches.bars" :key="b.batch" class="rsrc-col" :class="{ now: b.now, other: b.other }">
                    <b class="num">{{ b.text }}</b><i :style="{ height: b.height }"></i><span class="num">Batch {{ b.batch }}</span>
                  </div>
                </div>
                <div class="rsrc-groups"><span v-for="g in batches.groups" :key="g.name" :style="{ flex: g.span }">{{ g.name }}</span></div>
              </template>

              <div v-else-if="chart.type === 'segments'" class="rsrc-segs">
                <div v-for="r in segments" :key="r.label" class="rsrc-seg" :class="{ cause: r.used }">
                  <p class="rsrc-seg-name"><b>{{ r.label }}</b><small class="num">{{ r.total }}</small></p>
                  <div>
                    <div class="rsrc-seg-bar" :style="{ width: r.width }"><i class="stop" :style="{ flex: r.stop }"></i><i class="run" :style="{ flex: r.run }"></i></div>
                    <p class="rsrc-seg-key num"><b><i class="stop" aria-hidden="true"></i>멈춤 {{ r.stop }}<template v-if="r.used">{{ ' ' }}<em v-for="u in chart.used" :key="u" class="rsrc-used">{{ u }}</em></template></b><span><i class="run" aria-hidden="true"></i>운전 {{ r.run }}</span></p>
                  </div>
                </div>
              </div>

              <div v-else-if="chart.type === 'ranges'" class="rsrc-ranges">
                <div v-for="r in ranges" :key="r.label" class="rsrc-range">
                  <b>{{ r.label }}</b>
                  <div class="rsrc-lines">
                    <div class="rsrc-base" aria-hidden="true"><i :style="{ left: r.base }"></i></div>
                    <div v-for="l in r.lines" :key="l.name" class="rsrc-line" :class="{ usual: l.name === '평소' }">
                      <span class="rsrc-line-name">{{ l.name }}</span>
                      <div class="rsrc-rail">
                        <i :style="{ left: l.left, width: l.width }"></i>
                        <span class="rsrc-lo num" :style="{ right: l.loRight }">{{ l.lo }}</span>
                        <span class="rsrc-hi num" :style="{ left: l.hiLeft }">{{ l.hi }}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <p v-if="(chart.used ?? []).length || chart.type === 'ranges'" class="rsrc-key">
                <span v-if="(chart.used ?? []).length"><i class="red" aria-hidden="true"></i>원인 후보 {{ chart.used.join(', ') }}의 근거</span>
                <span v-if="chart.type === 'ranges'"><i class="base" aria-hidden="true"></i>평소 최솟값</span>
              </p>
            </div>
          </section>

          <section v-if="tab.extra" class="card">
            <header><h2>{{ tab.extra.title }}</h2></header>
            <dl class="rsrc-kv">
              <template v-for="(r, i) in tab.extra.rows" :key="r.k + i">
                <dt>{{ r.k }}</dt>
                <dd><span v-if="r.unconfirmed" class="rsrc-todo">확인할 것</span><b v-else>{{ r.v }}</b></dd>
              </template>
            </dl>
          </section>
        </div>

        <section v-if="tab.table" class="card rsrc-table">
          <table>
            <thead><tr><th scope="col"><span class="rsrc-hide">쓴 원인 후보</span></th><th v-for="h in tab.table.head" :key="h" scope="col">{{ h }}</th></tr></thead>
            <tbody>
              <tr v-if="realRoute && !tab.table.rows.length"><td colspan="4" class="rsrc-empty">연결된 근거 자료가 없습니다.</td></tr>
              <tr v-for="(r, i) in tab.table.rows" :key="r.cells[0] + i">
                <td class="rsrc-mark"><span v-if="r.statuses?.length" class="rsrc-ref">{{ r.statuses.join(', ') }}</span><span v-for="u in r.used" :key="u" class="rsrc-used">{{ u }}</span></td>
                <td>{{ r.cells[0] }}</td><td class="num"><b>{{ r.cells[1] }}</b></td><td class="num rsrc-ref">{{ r.cells[2] }}</td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>
    </template>
  </div>
</template>

<style scoped>
.rsrc-empty { padding: var(--space-24); text-align: center; color: var(--text-secondary); }
.rsrc-tabs { position: relative; display: flex; gap: 6px; padding: 5px; background: var(--surface-muted); border-radius: 24px; width: fit-content; max-width: 100%; overflow-x: auto; }
.rsrc-tabs a { position: relative; z-index: 1; display: inline-flex; align-items: center; gap: 8px; height: 38px; padding: 0 18px; border-radius: 19px; font-size: 17px; color: var(--text-sub-strong); white-space: nowrap; text-decoration: none; }
.rsrc-tabs a:hover, .rsrc-tabs a[aria-current] { color: var(--text-primary); }
.rsrc-tabs a[aria-current] { font-weight: 700; }
.rsrc-tabs a:focus-visible { outline: 2px solid rgba(49, 130, 246, 0.55); outline-offset: -2px; }
.rsrc-pill { position: absolute; left: 0; top: 5px; height: 38px; border-radius: 19px; background: #fff; box-shadow: 0 1px 2px rgba(25, 31, 40, 0.12); pointer-events: none; transition: transform 0.3s var(--ease-out), width 0.3s var(--ease-out); }
.rsrc-used { display: inline-flex; align-items: center; height: 20px; padding: 0 7px; border-radius: 9px; background: #e8f3ff; color: #1b64da; font-size: 13px; font-weight: 700; }
.rsrc-grid { display: grid; grid-template-columns: minmax(0, 708fr) minmax(0, 452fr); gap: 24px; align-items: start; }
.rsrc-grid.single { grid-template-columns: minmax(0, 708px); }
.rsrc-left { display: grid; gap: 24px; }
.rsrc-chart { padding: 12px 24px 32px; }
/* 배치별 세로 막대 */
.rsrc-unit { margin: 0 0 12px; font-size: 14px; color: var(--text-secondary); }
.rsrc-cols { display: flex; align-items: flex-end; gap: 14px; height: 210px; }
.rsrc-col { flex: 1; display: grid; justify-items: center; gap: 8px; }
.rsrc-col i { width: 100%; max-width: 56px; border-radius: 28px; background: var(--primary); opacity: 0.6; }
.cause .rsrc-col i { background: #f04452; }
.rsrc-col.now i { opacity: 1; }
.rsrc-col.other i { background: var(--text-tertiary); }
.rsrc-col b { font-size: 16px; font-weight: 500; }
.rsrc-col.now b { font-weight: 700; }
.cause .rsrc-col.now b { color: #d22030; }
.rsrc-col span { font-size: 14px; color: var(--text-secondary); }
.rsrc-groups { display: flex; gap: 14px; margin-top: 10px; }
.rsrc-groups span { text-align: center; font-size: 15px; font-weight: 500; padding-top: 8px; border-top: 2px solid var(--border-line); color: var(--text-sub-strong); }
.rsrc-groups span:first-child { border-top-color: var(--primary); }
.cause .rsrc-groups span:first-child { border-top-color: #f04452; color: #d22030; }
/* 멈춤과 운전 */
.rsrc-segs { display: grid; gap: 28px; }
.rsrc-seg { display: grid; grid-template-columns: 64px 1fr; gap: 12px; }
.rsrc-seg-name { margin: 0; display: grid; align-content: start; gap: 2px; }
.rsrc-seg-name small { font-size: 14px; color: var(--text-secondary); }
.rsrc-seg-bar { display: flex; gap: 2px; height: 32px; min-width: 40px; }
.rsrc-seg-bar i { border-radius: 6px; }
.rsrc-seg .stop { background: var(--primary); }
.rsrc-seg.cause .stop { background: #f04452; }
.rsrc-seg .run { background: rgba(78, 89, 104, 0.16); }
.rsrc-seg-key i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 6px; }
.rsrc-seg-key { margin: 8px 0 0; display: flex; gap: 16px; font-size: 14px; }
.rsrc-seg-key span { color: var(--text-secondary); }
.rsrc-seg-key .rsrc-used { margin-left: 6px; font-style: normal; }
/* 최소부터 최대까지 */
.rsrc-ranges { display: grid; gap: 36px; }
.rsrc-range { display: grid; grid-template-columns: 76px 1fr; }
.rsrc-lines { position: relative; display: grid; gap: 22px; }
.rsrc-base { position: absolute; top: -10px; bottom: -10px; left: 80px; right: 70px; }
.rsrc-base i { position: absolute; top: 0; bottom: 0; border-left: 1px dashed var(--text-secondary); }
.rsrc-line { display: grid; grid-template-columns: 44px 1fr; align-items: center; }
.rsrc-line-name { font-size: 14px; color: var(--text-secondary); }
.rsrc-rail { position: relative; height: 14px; margin: 0 70px 0 36px; }
.rsrc-rail i { position: absolute; top: 0; height: 14px; border-radius: 3px; background: var(--primary); }
.rsrc-rail span { position: absolute; top: -3px; font-size: 14px; font-weight: 700; white-space: nowrap; }
.rsrc-line.usual .rsrc-rail i { background: var(--text-tertiary); }
.rsrc-line.usual .rsrc-rail span { font-weight: 400; color: var(--text-secondary); }
.rsrc-lo { padding-right: 6px; }
.rsrc-hi { padding-left: 6px; }
/* 그래프 색이 뜻하는 것 */
.rsrc-key { margin: 20px 0 0; display: flex; flex-wrap: wrap; gap: 16px; font-size: 14px; color: var(--text-secondary); }
.rsrc-key i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 6px; }
.rsrc-key .red { background: #f04452; }
.rsrc-key .base { width: 0; height: 12px; border-radius: 0; border-left: 1px dashed var(--text-secondary); vertical-align: -2px; }
/* 기록 표와 값 표 */
.rsrc-kv { display: grid; grid-template-columns: 1fr auto; margin: 0; padding: 0 24px 14px; }
.rsrc-kv dt, .rsrc-kv dd { margin: 0; padding: 11px 0; border-top: 1px solid var(--border-line); }
.rsrc-kv dt { color: var(--text-secondary); }
.rsrc-kv dd { text-align: right; }
.rsrc-todo { display: inline-flex; align-items: center; height: 26px; padding: 0 11px; border-radius: 13px; border: 1px dashed #b45f00; background: #fff9e7; color: #8f4a00; font-size: 14px; font-weight: 500; }
.rsrc-table { padding: 10px 20px 14px; }
.rsrc-table table { width: 100%; border-collapse: collapse; }
.rsrc-table th { text-align: left; font-size: 14px; font-weight: 400; color: var(--text-secondary); padding: 12px 0; }
.rsrc-table td { padding: 12px 8px 12px 0; border-top: 1px solid var(--border-line); }
.rsrc-mark { width: 72px; white-space: nowrap; }
.rsrc-mark .rsrc-used + .rsrc-used { margin-left: 4px; }
.rsrc-ref { color: var(--text-secondary); }
.rsrc-hide { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
/* 스켈레톤은 실제 크기를 그대로 쓴다: 탭 38, 그래프 카드 432, 값 카드 216, 표 머리 줄 46과 본문 줄 49 */
.rsrc-sk-tab { display: inline-flex; align-items: center; height: 38px; padding: 0 18px; }
.rsrc-sk-card { box-sizing: border-box; }
.rsrc-sk-card p { display: flex; align-items: center; height: 61px; margin: 0; padding: 0 var(--space-24); }
.rsrc-sk-chart { height: 432px; }
.rsrc-sk-chart > :deep(.sk) { margin: 0 var(--space-24); width: auto !important; }
.rsrc-sk-kv { height: 216px; }
.rsrc-sk-kv span { display: flex; align-items: center; justify-content: space-between; height: 44px; padding: 0 var(--space-24); }
.rsrc-sk-table p { display: flex; align-items: center; justify-content: space-between; box-sizing: border-box; height: 49px; margin: 0; border-top: 1px solid var(--border-line); }
.rsrc-sk-table p:first-child { height: 46px; border-top: 0; }
@media (max-width: 1100px) { .rsrc-grid { grid-template-columns: 1fr; } }
@media (prefers-reduced-motion: reduce) { .rsrc-pill { transition: none; } }
</style>
