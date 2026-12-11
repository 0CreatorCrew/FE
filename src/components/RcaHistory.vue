<script setup>
// 옆 메뉴의 RCA 분석 아래에 붙는 배치 목록. 분석이 있는 배치만 한 줄씩 나온다. 누르면 그 배치의 분석 화면으로 간다.
import { analysisListBatchVisible } from '../analysisListVisibility'
import { computed, defineAsyncComponent, watch } from 'vue'
import { useRoute } from 'vue-router'
import { REAL_RCA_LIST, rcaIncidents } from '../rcaIncidents'
import { runs } from '../runs'
import { agent } from '../agent'
import Sk from './Sk.vue'
import { skCount, skSeen } from '../skCount'
import AgentThinking from './AgentThinking.vue'
import LoadFail from './LoadFail.vue'

// 구슬은 분석이 도는 동안에만 보인다. 옆 메뉴는 첫 묶음에 들어가므로 구슬은 그때 받는다
const AgentOrb = defineAsyncComponent(() => import('./AgentOrb.vue'))

// 실제 서버에 붙으면 서버의 사건에서 읽고, 화면을 옮길 때마다 다시 읽는다(승인하면 새 줄이 생긴다)
const route = useRoute()
const props = defineProps({ batch: { type: Number, default: null }, source: { type: Object, default: null } })
if (!props.source && REAL_RCA_LIST) watch(() => route.path, () => { void rcaIncidents.load() }, { immediate: true })
else if (!props.source) runs.load()
const loading = computed(() => props.source ? props.source.loading : REAL_RCA_LIST ? rcaIncidents.loading : runs.loading)
const live = computed(() => !props.source && !REAL_RCA_LIST && agent.running && analysisListBatchVisible(agent.batch))
// 분석 중인 배치는 맨 위의 분석 중 줄로만 보여 준다
const rows = computed(() => props.source ? props.source.rows.map(row => ({ ...row, on: row.incidentId ? String(row.incidentId) === route.params.incidentId : route.params.submission === String(row.submission) && route.params.docNo === String(row.docNo) && route.params.code === String(row.code) && route.params.batch === String(row.batch) })) : REAL_RCA_LIST
  ? rcaIncidents.rows.map((r) => ({ key: r.id, batch: r.batch, type: r.type, to: r.to, on: route.params.incidentId === String(r.id) }))
  : runs.batches.filter((b) => analysisListBatchVisible(b.batch) && !(agent.running && b.batch === agent.batch)).map((b) => ({ ...b, key: b.batch, to: '/rca/' + b.batch })))
// 다음에 같은 줄 수만큼 스켈레톤을 그리려고, 다 받은 뒤의 줄 수를 적어 둔다
watch(() => [loading.value, rows.value.length], ([loading, count]) => { if (!loading) skSeen(props.source ? 'capa-history-rows' : 'rhist-rows', count) }, { immediate: true })
</script>

<template>
  <section v-if="source?.failed || live || loading || rows.length" class="rhist" :aria-label="source ? 'CAPA 대상 배치' : '분석한 배치'">
    <RouterLink v-if="live" class="rhist-live" :to="'/rca/' + agent.batch">
      <AgentThinking :label="`Batch ${agent.batch} 분석 중`" :sub="agent.label" :value="agent.progress"><span class="rhist-orb"><AgentOrb :size="30" :state="agent.orb" /></span></AgentThinking>
    </RouterLink>
    <LoadFail v-if="source?.failed" :error="source.error" @retry="source.load()" />
    <template v-else-if="loading">
      <span v-for="i in skCount(source ? 'capa-history-rows' : 'rhist-rows', 1)" :key="i" class="rhist-sk" aria-hidden="true"><Sk w="72px" h="18px" /><Sk w="40px" h="14px" /></span>
    </template>
    <RouterLink v-for="b in rows" v-else-if="!source?.failed" :key="b.key" class="rhist-row" :class="{ on: b.on ?? b.batch === batch }" :to="b.to" :aria-current="(b.on ?? b.batch === batch) ? 'page' : undefined">
      <span>Batch {{ b.batch }}</span><small>{{ b.type }}</small>
    </RouterLink>
  </section>
</template>

<style scoped>
.rhist { flex: 0 1 auto; min-height: 0; overflow-y: auto; margin: 10px 12px 12px 38px; padding: 0 0 0 12px; display: grid; gap: 4px; align-content: start; background: linear-gradient(var(--surface-muted), var(--surface-muted)) 0 0 / 2px 100% no-repeat; }
.rhist-sk { display: flex; align-items: center; justify-content: space-between; gap: var(--space-8); height: 40px; padding: 0 var(--space-12); }
/* 메뉴가 가로로 눕는 폭에서는 이력 칸이 내용만큼 자리를 차지해야 한다(줄어들면 줄과 스켈레톤이 틀 밖으로 잘린다) */
@media (max-width: 900px) { .rhist { flex: none; overflow: visible; } }
.rhist-live { position: relative; overflow: hidden; display: flex; align-items: center; padding: 8px 12px 10px; border-radius: 12px; background: #f3f6ff; color: var(--text-primary); text-decoration: none; font-size: 14px; }
.rhist-orb { flex: none; width: 30px; height: 30px; }
.rhist-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; height: 40px; padding: 0 12px; border-radius: 12px; text-decoration: none; transition: background 0.12s ease; }
.rhist-row span { font-size: 15px; font-weight: 500; color: #333d4b; }
.rhist-row small { font-size: 13px; color: var(--text-secondary); white-space: nowrap; }
.rhist-row:hover { background: #f2f4f6; }
.rhist-row:hover small { color: var(--text-sub-strong); }
/* 고른 배치: 왼쪽 세로 줄 위에 파란 토막이 얹힌다 */
.rhist-row.on { position: relative; background: #e8f3ff; }
.rhist-row.on::before { content: ''; position: absolute; left: -12px; top: 8px; bottom: 8px; width: 2px; border-radius: 2px; background: #3182f6; }
.rhist-row.on span { color: #1b64da; font-weight: 600; }
.rhist-row.on small { color: var(--text-sub-strong); }
.rhist-live:focus-visible, .rhist-row:focus-visible { outline: 2px solid rgba(49, 130, 246, 0.55); outline-offset: -2px; }
@media (prefers-reduced-motion: reduce) { .rhist-row { transition: none; } }
</style>
