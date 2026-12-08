<script setup>
// RCA가 끝나면 배치 카드 아래에 붙는 결과. 피그마 12 페이지 "rca 분석 영역"(1473:2)을 옮긴 것.
// 숫자는 레크 배치별 지표의 Code 13 값이다. 그래프는 앞의 다섯 배치와 이번 배치를 잇고, 이번 배치로 가는 선과 점만 빨갛다(값이 유난하다는 뜻이 아니라 이번 배치라는 뜻).
// detail이면 RCA 분석 화면용: 유사 사례, 6M, 5 Whys를 더 보여 준다.
import { computed, ref } from 'vue'
import { toast } from '../toast'
import { capa } from '../capa'
import SimilarPick from './SimilarPick.vue'
import SimilarTable from './SimilarTable.vue'
import { rcaTrends } from '../qaDashboard'
import QaCapaPlot from './QaCapaPlot.vue'
import RcaCauseBadge from './RcaCauseBadge.vue'
import '../styles/rcaAnalysis.css'

const props = defineProps({ no: { type: Number, required: true }, data: { type: Object, required: true }, reportTo: [String, Object], analysisTo: [String, Object], actions: { type: Array, default: () => [] }, whys: { type: Array, default: () => [] }, six: { type: Array, default: () => [] }, detail: Boolean, selectable: Boolean, selected: String, showWhys: Boolean, comparison: Object })
const emit = defineEmits(['select'])
const titleElement = ref(null)
defineExpose({ titleElement })

const X0 = 44, STEP = 52, TOP = 62, BOTTOM = 124
const fmt = (v) => (typeof v === 'number' && v >= 1000 ? v.toLocaleString('ko-KR') : v)
const charts = computed(() => props.data.reference?.charts ?? rcaTrends(props.data, props.selectable ? props.selected : '').map((t) => {
  const lo = Math.min(...t.values), hi = Math.max(...t.values)
  const span = hi - lo || 1
  const pts = t.values.map((v, i) => ({ x: X0 + i * STEP, y: hi === lo ? (TOP + BOTTOM) / 2 : BOTTOM - ((v - lo) / span) * (BOTTOM - TOP) }))
  const path = (a) => a.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y.toFixed(1)}`).join(' ')
  return { ...t, pts, base: path(pts.slice(0, -1)), last: path(pts.slice(-2)), now: fmt(t.values.at(-1)) }
}))
// 6M은 원인 후보로 남은 것만 보여 준다
const causeTags = computed(() => [...new Set(charts.value.flatMap(chart => chart.tags ?? []).filter(id => props.data.cards.some(cause => cause.id === id)))])
const picked6 = computed(() => props.six.filter((h) => /^R\d/.test(h.result)))
const picked = computed(() => props.actions.filter((a) => !capa.off.has(a.text)))
function toggle(a) { if (capa.sent) return; capa.off.has(a.text) ? capa.off.delete(a.text) : capa.off.add(a.text) }
function send() { capa.sent = true; toast.show('ok', `Batch ${props.no} CAPA ${picked.value.length}건을 요청했습니다`) }
</script>

<template>
  <div class="rp rca-analysis-panel">
    <header class="rp-top">
      <h3 ref="titleElement" class="rca-analysis-title" tabindex="-1">RCA 분석</h3>
      <slot name="actions"><p v-if="!detail" class="rp-acts"><RouterLink class="btn rp-btn" :to="reportTo ?? `/reports/${no}/rca`">RCA 보고서 열기</RouterLink><RouterLink class="btn primary rp-btn" :to="analysisTo ?? `/rca/${no}`">자세히 보기</RouterLink></p></slot>
    </header>

    <h4>{{ data.causeHeading ?? '원인 후보' }}</h4>
    <p v-if="!data.cards.length" class="rp-comparison-empty">연결된 원인 자료가 없습니다.</p>
    <div class="rp-causes">
      <component :is="selectable ? 'button' : 'article'" v-for="k in data.cards" :key="k.id" class="rp-cause" :class="{ open: k.open }" :type="selectable ? 'button' : undefined" :aria-pressed="selectable ? selected === k.id : undefined" @click="selectable && emit('select', selected === k.id ? '' : k.id)">
        <RcaCauseBadge :label="k.id" :muted="!!k.open" />
        <div class="rp-tx"><b>{{ k.name }}<em v-if="k.stage">{{ k.stage }}</em></b><small class="num">{{ k.sub }}</small><small v-if="comparison?.causes?.some(c => c.id === k.id)" class="rp-similar-cause">유사 사례 · {{ k.name }}<br />{{ comparison.causes.find(c => c.id === k.id).text }}</small></div>
        <p v-if="k.value != null || k.unit" class="rp-val"><strong class="num">{{ k.value }}</strong><span>{{ k.unit }}</span></p>
      </component>
    </div>

    <header class="rp-top gap"><h4>{{ data.reference ? '타정 공정 인자 · IPC 비교' : '영향을 준 인자' }}</h4><p v-if="data.reference" class="rp-lg"><span v-if="comparison?.comparison || causeTags.length">{{ comparison?.comparison ? '기준 배치(0) 대비 최근 5개 배치 추이' : causeTags.join('·') + ' 배지: 해당 원인 후보와 관련된 지표' }}</span><span v-if="comparison?.comparison">현재 배치 {{ no }} · 유사 사례 {{ comparison.no }}</span></p><p v-else class="rp-lg"><span><i class="rp-lg-now"></i>이번 배치</span><span><i class="rp-lg-prev"></i>앞 배치</span></p></header>
    <div class="rp-charts">
      <figure v-for="t in charts" :key="t.name" class="rp-chart" :class="{ 'rp-related': data.reference && selected && t.tags.includes(selected), 'rp-unrelated': data.reference && selected && causeTags.length && !t.tags.includes(selected) }">
        <figcaption><b>{{ t.name }}<i v-for="g in t.tags" :key="g" :class="{ hold: g === '보류' }">{{ g }}</i></b><span class="rp-now num">{{ t.current ?? t.now }} {{ t.unit }}</span></figcaption>
        <QaCapaPlot v-if="t.plot" :plot="t.plot" :symbols="data.reference.symbols" :comparison="!!comparison?.comparison" :name="t.name" />
        <svg v-else viewBox="0 0 352 136" preserveAspectRatio="xMidYMid meet" role="img" :aria-label="`${t.name} ${data.batches.join(', ')} 배치 값 ${t.values.join(', ')} ${t.unit}`">
          <text x="16" y="14" class="rp-unit">{{ t.unit }}</text>
          <g class="rp-grid"><line x1="39" x2="319" y1="22" y2="22" /><line x1="39" x2="319" y1="61" y2="61" /><line x1="39" x2="319" y1="100" y2="100" /></g>
          <g transform="translate(0 -32)">
            <path :d="t.base" class="rp-line" />
            <path :d="t.last" class="rp-line hot" />
            <circle v-for="(p, i) in t.pts" :key="i" class="rp-dot" :cx="p.x" :cy="p.y" :r="i === t.pts.length - 1 ? 4 : 3.5" :class="{ hot: i === t.pts.length - 1 }"><title>Batch {{ data.batches[i] }}: {{ fmt(t.values[i]) }} {{ t.unit }}</title></circle>
          </g>
          <text v-for="(b, i) in data.batches" :key="b" :x="44 + i * 52" y="124" text-anchor="middle" class="rp-bx" :class="{ hot: i === data.batches.length - 1 }">{{ b }}</text>
        </svg>
      </figure>
    </div>
    <p v-if="data.reference && comparison && !comparison.comparison" class="rp-comparison-empty">선택한 유사 사례의 연결된 비교 자료가 없습니다.</p>

    <template v-if="detail && data.similar">
      <header class="rp-top gap"><h4>유사 사례</h4><SimilarPick :cases="data.similar.cases" /></header>
      <SimilarTable :data="data.similar" />
    </template>

    <template v-if="detail">
      <h4 class="gap">6M</h4>
      <div class="rp-six">
        <article v-for="h in picked6" :key="h.m" class="rp-box rca-analysis-card">
          <header><b>{{ h.m }}</b><span class="rp-id">{{ h.result }}</span></header>
          <p class="num">{{ h.v }}</p>
          <small v-if="h.sub" class="num">{{ h.sub }}</small>
          <RouterLink v-if="h.tab" class="rp-src" :to="`/rca/${no}/sources/${h.tab}`">근거 자료 보기</RouterLink>
        </article>
      </div>
    </template>
    <template v-if="detail || showWhys">
      <h4 class="gap">5 Whys</h4>
      <div class="rp-whys">
        <article v-for="k in whys" :key="k.id" class="rp-box rca-analysis-card">
          <header><RcaCauseBadge :label="k.id" /><b>{{ k.short }}</b></header>
          <ol>
            <li v-for="(w, i) in k.whys" :key="w.q"><span class="rp-n num">{{ i + 1 }}</span><p><b>{{ w.q }}</b><span v-if="w.confirmed ? w.a : w.k" class="num">{{ w.confirmed ? w.a : w.k }}</span></p><em v-if="!w.confirmed">{{ w.a }}</em></li>
          </ol>
        </article>
      </div>

    </template>

    <template v-if="actions.length">
      <header class="rp-top gap">
        <h4>CAPA</h4>
        <span v-if="capa.sent" class="rp-done">요청함, {{ picked.length }}건</span>
        <button v-else class="btn primary rp-btn" type="button" :disabled="!picked.length" @click="send">CAPA 요청 {{ picked.length }}건</button>
      </header>
      <ul class="rp-capa" :class="{ sent: capa.sent }">
        <li v-for="a in actions" :key="a.text" :class="{ off: capa.off.has(a.text) }">
          <label><input type="checkbox" :checked="!capa.off.has(a.text)" :disabled="capa.sent" @change="toggle(a)" /><span class="rp-kind" :class="{ pre: a.kind === '예방' }">{{ a.kind }}</span><span class="rp-id sm" :class="{ q: a.cause === '?' }">{{ a.cause }}</span><b class="num">{{ a.text }}</b></label>
          <span class="rp-who">{{ a.owner }}</span>
        </li>
      </ul>
    </template>
  </div>
</template>

<style scoped>
.rp-cause[aria-pressed] { font: inherit; text-align: left; cursor: pointer; }
.rp-cause[aria-pressed='true'] { outline: 2px solid var(--action-primary); outline-offset: 1px; }
.rp-related { outline: 2px solid var(--action-primary); outline-offset: -2px; }
.rp-unrelated { opacity: 0.45; }
.rp-similar-cause, .rp-comparison-empty { padding: var(--space-8); border-radius: var(--radius-8); background: var(--surface-muted); font-size: var(--font-12); color: var(--text-secondary); }
.rp { animation: rp-in 0.4s ease both; }
.rp-top { display: flex; align-items: center; justify-content: space-between; min-height: 44px; }
.rp-top.gap { margin-top: 28px; height: 30px; }
.rp h3:focus:not(:focus-visible) { outline: 0; }
.rp h3:focus-visible { outline: 2px solid rgba(49, 130, 246, 0.55); outline-offset: 4px; border-radius: 8px; }
.rp h4 { margin: 14px 0 10px; font-size: 16px; font-weight: 600; line-height: 24px; color: #191f28; }
.rp h4.gap { margin-top: 28px; margin-bottom: 14px; }
.rp-top h4 { margin: 0; }
.rp-acts { margin: 0; display: flex; gap: 8px; }
.rp-btn { height: 48px; padding: 0 18px; border-radius: 14px; font-size: 17px; text-decoration: none; }
.rp-btn:focus-visible { outline: 2px solid rgba(49, 130, 246, 0.55); outline-offset: 2px; }
button.rp-btn { border: 0; cursor: pointer; font-family: inherit; }
button.rp-btn:disabled { background: #c9cdd5; cursor: default; }
.rp-done { font-size: 13px; font-weight: 500; color: #1b64da; background: #e8f3ff; height: 30px; padding: 0 14px; border-radius: 15px; display: inline-flex; align-items: center; }
/* 원인 후보 카드. 근거 한 줄이 잘리지 않게 두 줄까지 내려 쓴다 */
.rp-causes { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 14px; }
.rp-cause { display: flex; align-items: center; gap: 12px; min-height: 80px; padding: 12px 20px 12px 14px; border-radius: 12px; background: #fff; border: 1px solid rgba(25, 31, 40, 0.08); }
.rp-id { flex: none; display: grid; place-items: center; width: 44px; height: 28px; border-radius: 14px; background: #1b64da; color: #fff; font-size: 14px; font-weight: 700; }
.rp-id.q { background: #fff; color: #6b7684; box-shadow: inset 0 0 0 1.5px #c9cdd5; }
.rp-id.sm { width: 34px; height: 22px; font-size: 11px; }
.rp-tx { display: grid; gap: 6px; min-width: 0; }
.rp-tx b { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 7px; font-size: 16px; font-weight: 700; color: #191f28; }
.rp-tx small { font-size: 13px; line-height: 18px; color: #6b7684; }
.rp-tx em, .rp-chart figcaption i { font-style: normal; font-size: 14px; font-weight: 500; height: 24px; padding: 0 9px; border-radius: 12px; display: inline-flex; align-items: center; background: #eef1f6; color: #4e5968; }
.rp-val { margin: 0 0 0 auto; display: flex; align-items: baseline; gap: 10px; white-space: nowrap; }
.rp-val strong { font-size: 30px; font-weight: 300; line-height: 1.15; letter-spacing: -0.02em; color: #191f28; }
.rp-val span { font-size: 13px; color: #6b7684; }
/* 영향을 준 인자 */
.rp-lg { margin: 0; display: flex; gap: 18px; font-size: 14px; color: #4e5968; }
.rp-lg span { display: inline-flex; align-items: center; gap: 8px; }
.rp-lg i { width: 10px; height: 10px; border-radius: 50%; box-sizing: border-box; }
.rp-lg-now { background: #f04452; box-shadow: 0 0 0 5px rgba(240, 68, 82, 0.18); margin: 0 5px; }
.rp-lg-prev { border: 2px solid #3182f6; background: #fff; }
.rp-charts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px 16px; }
.rp-chart { margin: 0; padding: 14px 0 0; border-radius: 14px; background: #fff; border: 1px solid #e9ebef; overflow: hidden; }
.rp-chart figcaption { display: flex; align-items: center; justify-content: space-between; padding: 0 18px 0 16px; }
.rp-chart figcaption b { display: flex; align-items: center; gap: 6px; font-size: 16px; font-weight: 500; color: #191f28; }
.rp-chart figcaption i { background: #e8f3ff; color: #1b64da; }
.rp-chart figcaption i.hold { background: #fff9e7; color: #8f4a00; }
.rp-now { font-size: 16px; font-weight: 500; color: #d22030; }
.rp-chart svg { display: block; width: 100%; height: auto; margin-top: 6px; }
.rp-unit { font-size: 13px; fill: #6b7684; }
.rp-grid line { stroke: #e7e9ed; stroke-width: 1; }
.rp-line { fill: none; stroke: #3182f6; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.rp-line.hot { stroke: #f04452; }
.rp-dot { fill: #fff; stroke: #3182f6; stroke-width: 2; }
.rp-dot.hot { fill: #f04452; stroke: rgba(240, 68, 82, 0.18); stroke-width: 9; paint-order: stroke; }
.rp-bx { font-size: 13px; fill: #6b7684; }
.rp-bx.hot { fill: #d22030; }
/* RCA 분석 화면(detail)에서만 보이는 것: 6M, 5 Whys, CAPA */
.rp-box header { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; font-size: 16px; }
.rp-six { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px 16px; }
.rp-six .rp-box header { justify-content: space-between; margin-bottom: 8px; }
.rp-six .rp-box header b { font-size: 14px; font-weight: 500; color: #6b7684; }
.rp-six .rp-box p { margin: 0; font-size: 16px; font-weight: 500; color: #191f28; }
.rp-six .rp-box small { display: block; margin-top: 4px; font-size: 13px; color: #6b7684; }
.rp-src { display: inline-block; margin-top: 10px; font-size: 14px; font-weight: 500; color: #1b64da; text-decoration: none; }
.rp-src:hover { text-decoration: underline; text-underline-offset: 3px; }
.rp-whys { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.rp-whys > .rp-box:only-child { grid-column: 1 / -1; }
.rp-box ol { list-style: none; margin: 0; padding: 0; display: grid; }
.rp-box ol li { display: flex; align-items: flex-start; gap: 12px; padding: 10px 0; border-top: 1px solid #eef0f3; }
.rp-n { flex: none; width: 24px; height: 24px; border-radius: 50%; background: #f2f4f6; color: #4e5968; font-size: 14px; display: grid; place-items: center; }
.rp-box ol p { margin: 0; display: grid; gap: 3px; font-size: 16px; }
.rp-box ol p b { font-weight: 500; color: #191f28; }
.rp-box ol p span { font-size: 13px; color: #6b7684; }
.rp-box ol em { margin-left: auto; font-style: normal; font-size: 14px; font-weight: 500; height: 26px; padding: 0 11px; border-radius: 13px; background: #fff9e7; color: #8f4a00; display: inline-flex; align-items: center; white-space: nowrap; }
.rp-capa { list-style: none; margin: 10px 0 0; padding: 0 18px; border-radius: 12px; background: #fff; border: 1px solid rgba(25, 31, 40, 0.08); }
.rp-capa li { display: flex; align-items: center; gap: 12px; min-height: 52px; border-top: 1px solid #eef0f3; }
.rp-capa li:first-child { border-top: 0; }
.rp-capa label { display: flex; align-items: center; gap: 10px; flex: 1; min-width: 0; cursor: pointer; }
.rp-capa.sent label { cursor: default; }
.rp-capa input { width: 18px; height: 18px; accent-color: #3182f6; flex: none; }
.rp-capa b { font-size: 15px; font-weight: 500; color: #191f28; }
.rp-capa li.off b { color: #6b7684; text-decoration: line-through; }
.rp-kind { flex: none; font-size: 12px; font-weight: 600; height: 22px; padding: 0 9px; border-radius: 11px; display: inline-flex; align-items: center; background: #ffeeee; color: #d22030; }
.rp-kind.pre { background: #e8f3ff; color: #1b64da; }
.rp-who { font-size: 13px; color: #6b7684; white-space: nowrap; }
@media (max-width: 1100px) { .rp-charts { grid-template-columns: 1fr 1fr; } .rp-causes, .rp-whys, .rp-six { grid-template-columns: 1fr; } }
@keyframes rp-in { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .rp { animation: none; } }
</style>
