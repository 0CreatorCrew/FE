<script setup>
// 수율 대시보드의 배치 카드 안쪽. 알람 직후에 보는 것(타정 수율과 하한의 차이, 모자란 양품 수, 셋업 값)과 유사 사례 표.
import { computed, watch } from 'vue'
import { api, useLoad } from '../api'
import Sk from './Sk.vue'
import LoadFail from './LoadFail.vue'
import SimilarTable from './SimilarTable.vue'
import { similar } from '../similar'

const props = defineProps({ no: { type: Number, required: true } })
// 배치 카드의 값은 api로 받는다. 받는 동안에는 같은 자리에 같은 모양의 스켈레톤을 보여 준다
const emit = defineEmits(['loaded'])
const { data: got, loading, error, reload } = useLoad(() => api.batchCase(props.no))
watch(() => props.no, reload)
// 받은 값을 화면(Monitoring)에도 올린다. 다시 받는 동안과 실패했을 때는 null을 올려 유사 사례 고르기를 숨긴다
watch([got, loading], () => emit('loaded', loading.value ? null : got.value))
const c = computed(() => (loading.value ? null : got.value))
const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
const g = computed(() => c.value.glance)
// 하한을 채우는 데 모자란 정 수: 배치 크기 x (하한 - 이번 수율)
// 하한을 채우는 데 필요한 가장 적은 양품 수: 배치 크기 x 하한
const need = computed(() => Math.round((g.value.theory * g.value.limit) / 100))
const short = computed(() => Math.round((g.value.theory * (g.value.limit - g.value.y)) / 100))
// 수율 자: 이번 값과 하한 사이가 가운데 넓게 오도록 양쪽에 같은 여유를 둔다
const gp = (v) => { const pad = (g.value.limit - g.value.y) * 0.42; return ((v - (g.value.y - pad)) / (g.value.limit - g.value.y + pad * 2)) * 100 }
</script>

<template>
  <div v-if="loading" class="glance bcase-sk" aria-hidden="true">
    <div class="bcase-now"><Sk w="72px" h="18px" /><Sk w="210px" h="52px" /><Sk h="12px" /><Sk w="56%" h="14px" /></div>
    <div class="side2"><p v-for="i in 6" :key="i"><Sk w="84px" h="16px" /><Sk w="120px" h="20px" /></p></div>
  </div>
  <LoadFail v-else-if="error" class="bcase-fail" @retry="reload" />
  <template v-else-if="c">
    <!-- 알람 직후: 얼마나 낮은가, 얼마나 잃었나, 무엇이 달랐나, 지금 상태 -->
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
.kv dd small { font-size: 14px; color: var(--mid); white-space: normal; }
.kv dd small.red { color: var(--danger); font-size: 16px; font-weight: 500; }
.kv dd i { font-style: normal; color: var(--gray); }
.kv dd { flex-wrap: wrap; }
@media (max-width: 1100px) { .glance { grid-template-columns: 1fr; } .bcase-now { padding: 0 0 24px; } .side2 { padding: 0; border-left: 0; } }

.bcase-fail { grid-column: 1 / -1; }
.simrow { grid-column: 1 / -1; margin-top: 20px; }
.bcase-sk .bcase-now { display: grid; gap: 18px; align-content: start; }
.bcase-sk .side2 { display: grid; gap: 0; }
.bcase-sk .side2 p { margin: 0; height: 53px; display: flex; align-items: center; gap: 48px; border-top: 1px solid #f2f4f6; }
.bcase-sk .side2 p:first-child { border-top: 0; }
</style>
