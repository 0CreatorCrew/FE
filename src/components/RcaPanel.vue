<script>
// CAPA 요청 상태. 대시보드와 RCA 분석 화면이 같이 본다
import { reactive } from 'vue'
const capa = reactive({ sent: false, off: new Set() })
</script>

<script setup>
// RCA가 끝나면 배치 카드 아래에 붙는 결과. 피그마 12 페이지 "rca 분석 영역"(1473:2)을 옮긴 것.
// 숫자는 레크 배치별 지표의 Code 13 값이다. 그래프는 직전 여섯 배치를 잇고 이번 배치로 가는 선만 빨갛다.
// detail이면 RCA 분석 화면용: 5 Whys와 설비를 글로 더 보여 준다.
import { computed } from 'vue'
import { toast } from '../toast'
import SimilarPick from './SimilarPick.vue'
import SimilarTable from './SimilarTable.vue'

const props = defineProps({ no: { type: Number, required: true }, data: { type: Object, required: true }, actions: { type: Array, default: () => [] }, whys: { type: Array, default: () => [] }, six: { type: Array, default: () => [] }, detail: Boolean })

const X0 = 44, STEP = 52, TOP = 62, BOTTOM = 124
const fmt = (v) => (typeof v === 'number' && v >= 1000 ? v.toLocaleString('ko-KR') : v)
const charts = computed(() => props.data.trend.map((t) => {
  const lo = Math.min(...t.values), hi = Math.max(...t.values)
  const span = hi - lo || 1
  const pts = t.values.map((v, i) => ({ x: X0 + i * STEP, y: hi === lo ? (TOP + BOTTOM) / 2 : BOTTOM - ((v - lo) / span) * (BOTTOM - TOP) }))
  const path = (a) => a.map((p, i) => `${i ? 'L' : 'M'}${p.x} ${p.y.toFixed(1)}`).join(' ')
  return { ...t, pts, base: path(pts.slice(0, -1)), last: path(pts.slice(-2)), now: fmt(t.values.at(-1)) }
}))
// 6M은 원인 후보로 남은 것만 보여 준다
const picked6 = computed(() => props.six.filter((h) => /^R\d/.test(h.result)))
const picked = computed(() => props.actions.filter((a) => !capa.off.has(a.text)))
function toggle(a) { if (capa.sent) return; capa.off.has(a.text) ? capa.off.delete(a.text) : capa.off.add(a.text) }
function send() { capa.sent = true; toast.show('ok', `Batch ${props.no} CAPA ${picked.value.length}건을 요청했습니다`) }
</script>

<template>
  <div class="rp">
    <header class="rp-top">
      <h3>RCA 분석</h3>
      <p v-if="!detail" class="rp-acts"><RouterLink class="btn rp-btn" :to="`/reports/${no}/rca`">조사 보고서 열기</RouterLink><RouterLink class="btn primary rp-btn" :to="`/rca/${no}`">자세히 보기</RouterLink></p>
    </header>

    <h4>원인 후보</h4>
    <div class="rp-causes">
      <article v-for="k in data.cards" :key="k.id" class="rp-cause" :class="{ open: k.open }">
        <span class="id">{{ k.id }}</span>
        <div class="tx"><b>{{ k.name }}<em>{{ k.stage }}</em></b><small class="num">{{ k.sub }}</small></div>
        <p class="val"><strong class="num">{{ k.value }}</strong><span>{{ k.unit }}</span></p>
      </article>
    </div>

    <header class="rp-top gap"><h4>영향을 준 인자</h4><p class="rp-lg"><span><i class="act"></i>이상치</span><span><i class="ok"></i>정상</span></p></header>
    <div class="rp-charts">
      <figure v-for="t in charts" :key="t.name" class="rp-chart">
        <figcaption><b>{{ t.name }}<i v-for="g in t.tags" :key="g" :class="{ hold: g === '보류' }">{{ g }}</i></b><span class="now num">{{ t.now }} {{ t.unit }}</span></figcaption>
        <svg viewBox="0 0 352 136" preserveAspectRatio="xMidYMid meet" role="img" :aria-label="`${t.name} ${data.batches.join(', ')} 배치 값 ${t.values.join(', ')} ${t.unit}`">
          <text x="16" y="14" class="u">{{ t.unit }}</text>
          <g class="grid"><line x1="39" x2="319" y1="22" y2="22" /><line x1="39" x2="319" y1="61" y2="61" /><line x1="39" x2="319" y1="100" y2="100" /></g>
          <g transform="translate(0 -32)">
            <path :d="t.base" class="ln" />
            <path :d="t.last" class="ln hot" />
            <circle v-for="(p, i) in t.pts" :key="i" :cx="p.x" :cy="p.y" :r="i === t.pts.length - 1 ? 4 : 3.5" :class="{ hot: i === t.pts.length - 1 }"><title>Batch {{ data.batches[i] }}: {{ fmt(t.values[i]) }} {{ t.unit }}</title></circle>
          </g>
          <text v-for="(b, i) in data.batches" :key="b" :x="44 + i * 52" y="124" text-anchor="middle" class="bx" :class="{ hot: i === data.batches.length - 1 }">{{ b }}</text>
        </svg>
      </figure>
    </div>

    <template v-if="detail && data.similar">
      <header class="rp-top gap"><h4>유사 사례</h4><SimilarPick :cases="data.similar.cases" /></header>
      <SimilarTable :data="data.similar" />
    </template>

    <template v-if="detail">
      <h4 class="gap">6M</h4>
      <div class="rp-six">
        <article v-for="h in picked6" :key="h.m" class="rp-box">
          <header><b>{{ h.m }}</b><span class="id">{{ h.result }}</span></header>
          <p class="num">{{ h.v }}</p>
          <small v-if="h.sub" class="num">{{ h.sub }}</small>
          <RouterLink v-if="h.tab" class="src" :to="`/rca/${no}/sources/${h.tab}`">근거 자료 보기</RouterLink>
        </article>
      </div>
      <h4 class="gap">5 Whys</h4>
      <div class="rp-whys">
        <article v-for="k in whys" :key="k.id" class="rp-box">
          <header><span class="id">{{ k.id }}</span><b>{{ k.short }}</b></header>
          <ol>
            <li v-for="(w, i) in k.whys" :key="w.q"><span class="n num">{{ i + 1 }}</span><p><b>{{ w.q }}</b><span class="num">{{ w.confirmed ? w.a : w.k }}</span></p><em v-if="!w.confirmed">추정</em></li>
          </ol>
        </article>
      </div>

    </template>

    <template v-if="actions.length">
      <header class="rp-top gap">
        <h4>CAPA</h4>
        <span v-if="capa.sent" class="done">요청함, {{ picked.length }}건</span>
        <button v-else class="btn primary rp-btn" type="button" :disabled="!picked.length" @click="send">CAPA 요청 {{ picked.length }}건</button>
      </header>
      <ul class="rp-capa" :class="{ sent: capa.sent }">
        <li v-for="a in actions" :key="a.text" :class="{ off: capa.off.has(a.text) }">
          <label><input type="checkbox" :checked="!capa.off.has(a.text)" :disabled="capa.sent" @change="toggle(a)" /><span class="kind" :class="{ pre: a.kind === '예방' }">{{ a.kind }}</span><span class="id sm" :class="{ q: a.cause === '?' }">{{ a.cause }}</span><b class="num">{{ a.text }}</b></label>
          <span class="who">{{ a.owner }}</span>
        </li>
      </ul>
    </template>
  </div>
</template>

<style scoped>
.rp { padding: 20px; border-radius: 16px; background: #f5f7fb; border: 1px solid #e3e9f3; animation: rp-in 0.4s ease both; }
.rp-top { display: flex; align-items: center; justify-content: space-between; min-height: 44px; }
.rp h3 { margin: 0; font-size: 20px; font-weight: 600; line-height: 28px; color: #191f28; }
.rp-btn { height: 48px; padding: 0 18px; border-radius: 14px; font-size: 17px; text-decoration: none; }
.rp-btn:focus-visible { outline: 2px solid rgba(49, 130, 246, 0.55); outline-offset: 2px; }
.rp h4 { margin: 14px 0 10px; font-size: 16px; font-weight: 600; line-height: 24px; color: #191f28; }
.rp h4.gap { margin-top: 28px; margin-bottom: 14px; }
.rp-causes { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.rp-cause { display: flex; align-items: center; gap: 14px; height: 72px; padding: 0 28px 0 17px; border-radius: 12px; background: #fff; border: 1px solid rgba(25, 31, 40, 0.08); }
.rp-cause .id.id { background-image: linear-gradient(180deg, rgba(255, 255, 255, 0.35), rgba(255, 255, 255, 0) 60%); box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.5), inset 0 -3px 5px rgba(0, 30, 110, 0.2), 0 6px 10px -5px rgba(49, 130, 246, 0.7); }
.rp-cause .id { flex: none; display: grid; place-items: center; width: 44px; height: 30px; border-radius: 15px; background: var(--primary, #3182f6); color: #fff; font-size: 14px; font-weight: 700; }
.rp-cause .tx { display: grid; gap: 6px; min-width: 0; }
.rp-cause .tx b { font-size: 16px; font-weight: 700; color: #191f28; }
.rp-cause .tx small { font-size: 13px; color: #8b95a1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rp-cause .val { margin: 0 0 0 auto; display: flex; align-items: baseline; gap: 10px; white-space: nowrap; }
.rp-cause .val strong { font-size: 36px; font-weight: 300; line-height: 1.15; letter-spacing: -0.02em; color: #191f28; }
.rp-cause .val span { font-size: 13px; color: #6b7684; }
.rp-charts { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px 16px; }
.rp-chart { margin: 0; padding: 14px 0 0; border-radius: 14px; background: #fff; border: 1px solid #e9ebef; overflow: hidden; }
.rp-chart figcaption { display: flex; align-items: center; justify-content: space-between; padding: 0 18px 0 16px; }
.rp-chart figcaption b { font-size: 16px; font-weight: 500; color: #191f28; }
.rp-chart .now { font-size: 16px; font-weight: 500; color: #f04452; }
.rp-chart svg { display: block; width: 100%; height: auto; margin-top: 6px; }
.u { font-size: 13px; fill: #7a818b; }
.grid line { stroke: #e7e9ed; stroke-width: 1; }
.ln { fill: none; stroke: #3182f6; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.ln.hot { stroke: #f04452; }
circle { fill: #fff; stroke: #3182f6; stroke-width: 2; } circle.hot { fill: #f04452; stroke: rgba(240, 68, 82, 0.18); stroke-width: 9; paint-order: stroke; }
.rp-lg { margin: 0; display: flex; gap: 18px; font-size: 14px; color: #6b7684; }
.rp-lg span { display: inline-flex; align-items: center; gap: 8px; }
.rp-lg i { width: 10px; height: 10px; border-radius: 50%; box-sizing: border-box; }
.rp-lg .act { background: #f04452; box-shadow: 0 0 0 5px rgba(240, 68, 82, 0.18); margin: 0 5px; }
.rp-lg .ok { border: 2px solid #3182f6; background: #fff; }
.bx { font-size: 13px; fill: #8a909a; } .bx.hot { fill: #f04452; }
@media (max-width: 1100px) { .rp-charts { grid-template-columns: 1fr 1fr; } .rp-causes { grid-template-columns: 1fr; } }

.rp-top.gap { margin-top: 28px; height: 30px; }
.rp-top h4 { margin: 0; }
button.rp-btn { border: 0; cursor: pointer; font-family: inherit; }
button.rp-btn:disabled { background: #c9cdd5; cursor: default; }
.rp-top .done { font-size: 13px; font-weight: 500; color: #2272eb; background: #e8f3ff; height: 30px; padding: 0 14px; border-radius: 15px; display: inline-flex; align-items: center; }
.rp-causes { grid-template-columns: repeat(auto-fit, minmax(330px, 1fr)); }
.rp-cause { padding: 0 20px 0 14px; gap: 12px; }
.rp-cause .tx b { display: flex; align-items: center; gap: 7px; white-space: nowrap; }
.rp-cause .tx em, .rp-chart figcaption i { font-style: normal; font-size: 14px; font-weight: 500; height: 24px; padding: 0 9px; border-radius: 12px; display: inline-flex; align-items: center; background: #eef1f6; color: #6b7684; }
.rp-chart figcaption b { display: flex; align-items: center; gap: 6px; }
.rp-chart figcaption i { background: #e8f3ff; color: #2272eb; }
.rp-chart figcaption i.hold { background: #fff9e7; color: #dd7d02; }
.rp-cause.open .id { background: #fff; color: #6b7684; box-shadow: inset 0 0 0 1.5px #c9cdd5; }
.rp-cause .val strong { font-size: 30px; }
.rp-cause { height: 80px; }
.rp-whys { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.rp-box { margin: 0; padding: 16px 18px; border-radius: 12px; background: #fff; border: 1px solid rgba(25, 31, 40, 0.08); }
.rp-box header { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; font-size: 16px; }
.rp-box .id, .rp-capa .id { flex: none; display: grid; place-items: center; width: 44px; height: 28px; border-radius: 14px; background: var(--primary, #3182f6); color: #fff; font-size: 14px; font-weight: 700; }
.rp-box ol { list-style: none; margin: 0; padding: 0; display: grid; }
.rp-box ol li { display: flex; align-items: flex-start; gap: 12px; padding: 10px 0; border-top: 1px solid #eef0f3; }
.rp-box ol .n { flex: none; width: 24px; height: 24px; border-radius: 50%; background: #f2f4f6; color: #6b7684; font-size: 14px; display: grid; place-items: center; }
.rp-box ol p { margin: 0; display: grid; gap: 3px; font-size: 16px; }
.rp-box ol p span { font-size: 13px; }
.rp-box ol p b { font-weight: 500; color: #191f28; }
.rp-box ol p span { color: #6b7684; }
.rp-box ol em { margin-left: auto; font-style: normal; font-size: 14px; font-weight: 500; height: 26px; padding: 0 11px; border-radius: 13px; background: #fff9e7; color: #dd7d02; display: inline-flex; align-items: center; white-space: nowrap; }
.rp-capa { list-style: none; margin: 10px 0 0; padding: 0 18px; border-radius: 12px; background: #fff; border: 1px solid rgba(25, 31, 40, 0.08); }
.rp-capa li { display: flex; align-items: center; gap: 12px; min-height: 52px; border-top: 1px solid #eef0f3; }
.rp-capa li:first-child { border-top: 0; }
.rp-capa label { display: flex; align-items: center; gap: 10px; flex: 1; min-width: 0; cursor: pointer; }
.rp-capa input { width: 18px; height: 18px; accent-color: #3182f6; flex: none; }
.rp-capa b { font-size: 15px; font-weight: 500; color: #191f28; }
.rp-capa .kind { flex: none; font-size: 12px; font-weight: 600; height: 22px; padding: 0 9px; border-radius: 11px; display: inline-flex; align-items: center; background: #ffeeee; color: #d22030; }
.rp-capa .kind.pre { background: #e8f3ff; color: #2272eb; }
.rp-capa .id.sm { width: 34px; height: 22px; font-size: 11px; }
.rp-capa .id.q { background: #fff; color: #6b7684; box-shadow: inset 0 0 0 1.5px #c9cdd5; }
.rp-capa .who { font-size: 13px; color: #6b7684; white-space: nowrap; }
.rp-capa li.off b { color: #8b95a1; text-decoration: line-through; }
.rp-capa.sent label { cursor: default; }
@media (max-width: 1100px) { .rp-causes, .rp-whys { grid-template-columns: 1fr; } }
.rp-six { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px 16px; }
.rp-six .rp-box header { justify-content: space-between; margin-bottom: 8px; }
.rp-six .rp-box header b { font-size: 14px; font-weight: 500; color: #6b7684; }
.rp-six .rp-box header em { font-style: normal; font-size: 14px; font-weight: 500; height: 26px; padding: 0 11px; border-radius: 13px; display: inline-flex; align-items: center; background: #eef1f6; color: #6b7684; white-space: nowrap; }
.rp-six .rp-box header em.cause { background: #ffeeee; color: #d22030; }
.rp-six .rp-box header em.hold { background: #fff9e7; color: #dd7d02; }
.rp-six .rp-box p { margin: 0; font-size: 16px; font-weight: 500; color: #191f28; }
.rp-six .rp-box small { display: block; margin-top: 4px; font-size: 13px; color: #8b95a1; }
@media (max-width: 1100px) { .rp-six { grid-template-columns: 1fr; } }
.rp-acts { margin: 0; display: flex; gap: 8px; }
.rp-six .src { display: inline-block; margin-top: 10px; font-size: 14px; font-weight: 500; color: #2272eb; text-decoration: none; }
.rp-six .src:hover { text-decoration: underline; text-underline-offset: 3px; }
@keyframes rp-in { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) { .rp { animation: none; } }
</style>
