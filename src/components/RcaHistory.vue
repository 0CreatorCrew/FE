<script setup>
// 옆 메뉴의 RCA 분석 아래에 붙는 배치 목록. 분석이 있는 배치만 한 줄씩 나온다. 누르면 그 배치의 분석 화면으로 간다.
import { computed, defineAsyncComponent, watch } from 'vue'
import { runs } from '../runs'
import { agent } from '../agent'
import Sk from './Sk.vue'
import AgentThinking from './AgentThinking.vue'

// 구슬은 분석이 도는 동안에만 보인다. 옆 메뉴는 첫 묶음에 들어가므로 구슬은 그때 받는다
const AgentOrb = defineAsyncComponent(() => import('./AgentOrb.vue'))

const props = defineProps({ batch: { type: Number, default: null }, real: Boolean, incident: { type: Object, default: null } })
watch(() => props.real, real => { if (!real) void runs.load() }, { immediate: true })
// 분석 중인 배치는 맨 위의 분석 중 줄로만 보여 준다
const rows = computed(() => runs.batches.filter((b) => !(agent.running && b.batch === agent.batch)))
</script>

<template>
  <section v-if="real && incident" class="rhist" aria-label="현재 RCA 사건">
    <RouterLink class="rhist-row on" :to="incident.to" aria-current="page"><span>{{ incident.batch ? 'Batch ' + incident.batch : '사건 ' + incident.incidentId }}</span><small v-if="incident.batch">사건 {{ incident.incidentId }}</small></RouterLink>
  </section>
  <section v-else-if="!real && (agent.running || runs.loading || rows.length)" class="rhist" aria-label="분석한 배치">
    <RouterLink v-if="agent.running" class="rhist-live" :to="'/rca/' + agent.batch">
      <AgentThinking :label="`Batch ${agent.batch} 분석 중`" :sub="agent.label" :value="agent.progress"><span class="rhist-orb"><AgentOrb :size="30" :state="agent.orb" /></span></AgentThinking>
    </RouterLink>
    <template v-if="runs.loading">
      <Sk v-for="i in 2" :key="i" class="rhist-sk" w="calc(100% - 24px)" h="32px" />
    </template>
    <RouterLink v-for="b in rows" v-else :key="b.batch" class="rhist-row" :class="{ on: b.batch === batch }" :to="'/rca/' + b.batch" :aria-current="b.batch === batch ? 'page' : undefined">
      <span>Batch {{ b.batch }}</span><small>{{ b.type }}</small>
    </RouterLink>
  </section>
</template>

<style scoped>
.rhist { flex: 0 1 auto; min-height: 0; overflow-y: auto; margin: 10px 12px 12px 38px; padding: 0 0 0 12px; display: grid; gap: 4px; align-content: start; background: linear-gradient(var(--surface-muted), var(--surface-muted)) 0 0 / 2px 100% no-repeat; }
.rhist-sk { margin: 4px 12px; }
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
