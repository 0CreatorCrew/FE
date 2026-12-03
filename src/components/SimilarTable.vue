<script setup>
// 유사 사례 비교 표: 이번 배치와 고른 배치를 같은 항목으로 나란히 놓는다. 고른 것이 없으면 안내 한 줄.
import { computed } from 'vue'
import { similar } from '../similar'

const props = defineProps({ data: { type: Object, required: true } })
const sim = computed(() => props.data.cases.find((k) => k.no === similar.no))
const fmt = (v) => (typeof v === 'number' && v >= 1000 ? v.toLocaleString('ko-KR') : v)
// 수율은 값이 서로 가까워서 95부터 재고, 나머지는 0부터 잰다
const base = (key) => (key === 'y' ? 95 : 0)
const w = (key, v) => Math.max(2, ((v - base(key)) / (Math.max(props.data.now[key], sim.value[key]) - base(key))) * 100) + '%'
const longer = (key) => (props.data.now[key] >= sim.value[key] ? 'now' : 'sim')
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
</script>

<template>
  <div v-if="sim" class="simtable">
    <button type="button" class="simtable-hd" :aria-expanded="!similar.shut" :title="similar.shut ? '펴기' : '접기'" @click="similar.shut = !similar.shut">
      <span>유사 사례 비교</span><b class="simtable-who"><i class="hot"></i>Batch {{ data.now.no }}<i></i>Batch {{ sim.no }}<small class="num">{{ sim.when }}, {{ sim.why }}</small></b><b class="hot">Batch {{ data.now.no }}</b><b>Batch {{ sim.no }}</b><em>차이</em>
      <svg class="simtable-arrow" :class="{ shut: similar.shut }" width="18" height="11" viewBox="0 0 18 11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 9.5l7-7 7 7" /></svg>
    </button>
    <p v-for="r in data.rows" v-show="!similar.shut" :key="r[2]" class="num">
      <span>{{ r[0] }}</span>
      <!-- 두 막대를 같은 자리에서 겹친다. 긴 쪽이 뒤, 짧은 쪽이 앞이라 얼마나 더 긴지가 바로 보인다 -->
      <span v-if="r[2] !== 'lot'" class="simtable-track">
        <i class="simtable-bar" :class="{ hot: longer(r[2]) === 'now' }" :style="{ width: w(r[2], Math.max(data.now[r[2]], sim[r[2]])) }"></i>
        <i class="simtable-bar front" :class="{ hot: longer(r[2]) !== 'now' }" :style="{ width: w(r[2], Math.min(data.now[r[2]], sim[r[2]])) }"></i>
      </span>
      <span v-else class="simtable-track none"></span>
      <b class="hot">{{ fmt(data.now[r[2]]) }}<small>{{ r[1] }}</small></b>
      <b>{{ fmt(sim[r[2]]) }}<small>{{ r[1] }}</small></b>
      <em :class="{ bad: worse(r[2]) }">{{ gap(r[2]) }}</em>
    </p>
  </div>
  <p v-else class="simtable none">유사 사례를 고르면 Batch {{ data.now.no }}과 나란히 견줍니다</p>
</template>

<style scoped>
.simtable { margin-top: 10px; padding: 6px 18px; border-radius: 16px; background: #fff; border: 1px solid #e5e8eb; animation: in 0.3s ease both; }
.simtable.none { padding: 18px; font-size: 14px; color: #8b95a1; text-align: center; border-style: dashed; }
.simtable p { margin: 0; display: grid; grid-template-columns: 140px 1fr 130px 130px 84px 18px; gap: 24px; align-items: center; min-height: 52px; border-top: 1px solid #f2f4f6; font-size: 14px; color: #6b7684; }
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
.simtable-track { position: relative; height: 16px; border-radius: 8px; background: #f2f4f6; }
.simtable-track.none { background: none; }
.simtable-bar { position: absolute; left: 0; top: 0; height: 16px; border-radius: 8px; background: #b0b8c1; transition: width 0.35s ease; }
.simtable-bar.hot { background: #f04452; }
.simtable-bar.front { box-shadow: 2px 0 0 #fff; }
.simtable em { font-style: normal; text-align: right; font-size: 14px; font-weight: 500; color: #8b95a1; }
.simtable em.bad { color: #f04452; font-weight: 700; }
.simtable b.hot { color: #f04452; }
.simtable b small { font-size: 13px; font-weight: 400; color: #8b95a1; }
@keyframes in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
</style>
