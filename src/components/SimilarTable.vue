<script setup>
// 유사 사례 비교 표: 이번 배치와 고른 배치를 같은 항목으로 나란히 놓는다. 고른 것이 없으면 그리지 않는다.
import { computed, ref } from 'vue'
import { similar } from '../similar'
import { entranceOnce } from '../entrance'

const props = defineProps({ data: { type: Object, required: true }, selected: { type: [Number, String], default: undefined } })
const folded = ref(false)
// 고른 사례마다 이번 방문에서 처음 나타날 때만 움직인다
const once = entranceOnce('simtable:')
const closed = computed(() => props.data.real ? folded.value : similar.shut)
function toggle() { if (props.data.real) folded.value = !folded.value; else similar.shut = !similar.shut }
const sim = computed(() => props.data.cases.find((k) => k.no === (props.selected === undefined ? similar.no : props.selected)))
const fmt = (v) => (typeof v === 'number' && v >= 1000 ? v.toLocaleString('ko-KR') : v)
// 수율은 값이 서로 가까워서 95부터 재고, 나머지는 0부터 잰다
const base = (key) => (key === 'y' ? 95 : 0)
const w = (key, v) => Math.max(2, ((v - base(key)) / (Math.max(props.data.now[key], sim.value[key]) - base(key))) * 100) + '%'
// 나쁜 쪽: 수율은 낮을수록, 셋업 폐기와 셋업 시간과 시운전 횟수는 높을수록
const BAD = { y: -1, waste: 1, setup: 1, runs: 1 }
const worse = (key) => BAD[key] && (props.data.now[key] - sim.value[key]) * BAD[key] > 0
function gap(key) {
  const d = props.data.now[key] - sim.value[key]
  if (key === 'lot') return d === 0 ? '같음' : '다름'
  if (d === 0) return '같음'
  const t = key === 'y' ? Math.abs(d).toFixed(3) : fmt(Math.abs(d))
  return (d > 0 ? '+' : '-') + t
}
const rows = computed(() => {
  if (!sim.value) return []
  if (props.data.real) return sim.value.rows
  return props.data.rows.map(row => ({ key: row[2], name: row[0], unit: row[1], current: fmt(props.data.now[row[2]]), previous: fmt(sim.value[row[2]]),
    difference: gap(row[2]), bad: worse(row[2]), widths: row[2] === 'lot' ? null : [w(row[2], props.data.now[row[2]]), w(row[2], sim.value[row[2]])] }))
})
</script>

<template>
  <div v-if="sim" class="simtable" :class="{ 'simtable-enter': once(String(selected ?? '')) }">
    <button type="button" class="simtable-hd" :aria-expanded="!closed" :title="closed ? '펴기' : '접기'" @click="toggle">
      <span>유사 사례 비교</span><b class="simtable-who"><i class="hot"></i>Batch {{ data.now.no }}<i></i>Batch {{ sim.no }}<small class="num">{{ sim.when }}, {{ sim.why }}</small></b><b class="hot">Batch {{ data.now.no }}</b><b>Batch {{ sim.no }}</b><em>차이</em>
      <svg class="simtable-arrow" :class="{ shut: closed }" width="18" height="11" viewBox="0 0 18 11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 9.5l7-7 7 7" /></svg>
    </button>
    <p v-for="r in rows" v-show="!closed" :key="r.key" class="num">
      <span>{{ r.name }}</span>
      <!-- 막대 둘을 위아래로 놓는다. 위가 이번 배치, 아래가 고른 배치. 같은 눈금이라 길이를 바로 견줄 수 있다 -->
      <span v-if="r.widths" class="simtable-track">
        <i class="simtable-bar hot" :style="{ width: r.widths[0] }"></i>
        <i class="simtable-bar" :style="{ width: r.widths[1] }"></i>
      </span>
      <span v-else class="simtable-track none"></span>
      <b class="hot">{{ r.current }}<small>{{ r.unit }}</small></b>
      <b>{{ r.previous }}<small>{{ r.unit }}</small></b>
      <em :class="{ bad: r.bad }">{{ r.difference }}</em>
    </p>
  </div>
</template>

<style scoped>
.simtable { margin-top: 10px; padding: 6px 18px; border-radius: 16px; background: #fff; border: 1px solid #e5e8eb; }
.simtable-enter { animation: in 0.3s ease both; }
.simtable p { margin: 0; display: grid; grid-template-columns: 140px 1fr 130px 130px 84px 18px; gap: 24px; align-items: center; min-height: 56px; border-top: 1px solid #f2f4f6; font-size: 14px; color: #6b7684; }
.simtable-hd { all: unset; box-sizing: border-box; width: 100%; display: grid; grid-template-columns: 140px 1fr 130px 130px 84px 18px; gap: 24px; align-items: center; min-height: 48px; font-size: 14px; color: #6b7684; cursor: pointer; border-radius: 10px; }
.simtable-hd:focus-visible { outline: 2px solid #3182f6; outline-offset: 2px; }
.simtable-hd span { font-weight: 600; color: #333d4b; }
.simtable-hd b { font-size: 14px; font-weight: 600; padding-bottom: 0; gap: 8px; }
.simtable-arrow { color: #8b95a1; transition: transform 0.2s ease; }
.simtable-arrow.shut { transform: rotate(180deg); }
.simtable-hd:hover .simtable-arrow { color: #333d4b; }
.simtable b { display: flex; align-items: baseline; justify-content: flex-end; gap: 4px; font-size: 16px; font-weight: 500; color: #191f28; }
.simtable-hd b { justify-content: flex-end; }
.simtable-hd b.simtable-who { justify-content: flex-start; font-weight: 500; color: #4e5968; }
.simtable-who i { width: 10px; height: 10px; border-radius: 3px; background: #b0b8c1; margin-left: 10px; }
.simtable-who i:first-child { margin-left: 0; }
.simtable-who i.hot { background: #f04452; }
.simtable-track { display: grid; gap: 4px; }
.simtable-track.none { background: none; }
.simtable-bar { display: block; height: 10px; border-radius: 5px; background: #b0b8c1; transition: width 0.35s ease; }
.simtable-bar.hot { background: #f04452; }
.simtable em { font-style: normal; text-align: right; font-size: 14px; font-weight: 500; color: #8b95a1; }
.simtable em.bad { color: #f04452; font-weight: 700; }
.simtable b.hot { color: #f04452; }
.simtable b small { font-size: 13px; font-weight: 400; color: #8b95a1; }
@keyframes in { from { opacity: 0; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .simtable { animation: none; } .simtable-bar { transition: none; } }
</style>
