<script setup>
// RCA 분석의 첫 화면. 분석이 있는 배치가 한 줄씩 나온다. 줄을 누르면 그 배치의 분석 화면으로 간다.
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import TopBar from '../components/TopBar.vue'
import AgentOrb from '../components/AgentOrb.vue'
import Sk from '../components/Sk.vue'
import { runs } from '../runs'
import { agent } from '../agent'
import { flow } from '../flow'
import { toast } from '../toast'

runs.load()
const router = useRouter()
// 분석 중인 배치는 기록이 아직 없어도 맨 위에 한 줄로 나온다
const rows = computed(() => {
  const live = agent.running ? Number(agent.batch) : null
  const list = runs.batches.filter((b) => b.batch !== live)
  if (live === null) return list
  const before = runs.batches.find((b) => b.batch === live)
  return [{ batch: live, at: '', count: 0, ...runs.meta(live), ...before, cause: '', running: true }, ...list]
})
const open = (b) => router.push('/rca/' + b.batch)
function remove(b) {
  runs.remove(b.batch)
  toast.show('ok', `Batch ${b.batch} 분석 기록을 지웠습니다`)
}
</script>

<template>
  <TopBar :crumbs="[{ label: 'RCA 분석' }]" />
  <div class="rlist-wrap">
    <section v-if="runs.loading || rows.length" class="card rlist">
      <table>
        <thead>
          <tr><th scope="col">배치</th><th scope="col">유형</th><th scope="col">제품</th><th scope="col">원인 후보</th><th scope="col">마지막 분석</th><th scope="col">상태</th><th scope="col" class="rlist-end"><span class="rlist-hide">지우기</span></th></tr>
        </thead>
        <tbody v-if="runs.loading" aria-hidden="true">
          <tr v-for="i in 2" :key="i"><td v-for="j in 6" :key="j"><Sk :w="j === 4 ? '180px' : '72px'" h="20px" /></td><td class="rlist-end"></td></tr>
        </tbody>
        <tbody v-else>
          <tr v-for="b in rows" :key="b.batch" class="rlist-row" @click="open(b)">
            <td><RouterLink class="rlist-go" :to="'/rca/' + b.batch" @click.stop>Batch {{ b.batch }}</RouterLink></td>
            <td>{{ b.type }}</td>
            <td class="num">Code {{ b.code }}</td>
            <td>{{ b.cause || '찾는 중' }}</td>
            <td class="num">{{ b.at.slice(5) }}<small v-if="b.count > 1"> ({{ b.count }}회째)</small></td>
            <td>
              <span v-if="b.running" class="rlist-run"><AgentOrb :size="20" :state="agent.orb" />분석 중</span>
              <span v-else class="status" :class="b.closed ? 'done' : 'review'">{{ b.closed ? '완료' : '분석 끝' }}</span>
            </td>
            <td class="rlist-end">
              <button v-if="!b.running" type="button" class="rlist-del" :aria-label="`Batch ${b.batch} 분석 기록 지우기`" @click.stop="remove(b)">
                <svg width="15" height="16" viewBox="0 0 15 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 4h12M5.5 4V2.5h4V4M3 4l.7 9.5a1 1 0 0 0 1 .9h5.6a1 1 0 0 0 1-.9L12 4M6.2 7v4.5M8.8 7v4.5" /></svg>
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
    <section v-else class="rlist-empty">
      <AgentOrb :size="72" />
      <h2>RCA Agent</h2>
      <p>발생 보고서를 승인하면 그 배치의 분석이 여기에 생깁니다</p>
      <RouterLink v-if="!flow.confirmed" class="btn rlist-to" to="/monitoring?batch=851">수율 대시보드에서 승인하기</RouterLink>
    </section>
  </div>
</template>

<style scoped>
.rlist-wrap { padding: var(--space-8) var(--space-24) 104px var(--space-8); }
.rlist { padding: var(--space-8) var(--space-12); }
.rlist table { width: 100%; border-collapse: collapse; }
.rlist th { padding: 14px 16px; text-align: left; font-size: var(--font-13); font-weight: 600; color: var(--text-secondary); }
.rlist td { padding: 0 16px; height: 60px; font-size: var(--font-15); color: var(--text-secondary); border-top: 1px solid var(--surface-muted); white-space: nowrap; }
.rlist td small { font-size: var(--font-13); }
.rlist-row { cursor: pointer; transition: background 0.12s ease; }
.rlist-row:hover { background: #f7f8fa; }
.rlist-go { font-weight: 600; color: var(--text-primary); text-decoration: none; border-radius: 6px; }
.rlist-go:focus-visible, .rlist-del:focus-visible { outline: 2px solid rgba(49, 130, 246, 0.55); outline-offset: 2px; }
.rlist .rlist-end { width: 56px; padding: 0 12px 0 0; text-align: right; }
.rlist-del { width: 36px; height: 36px; border: 0; border-radius: 10px; background: none; color: var(--text-secondary); display: inline-grid; place-items: center; cursor: pointer; opacity: 0; transition: opacity 0.12s ease, background 0.12s ease, color 0.12s ease; }
.rlist-row:hover .rlist-del, .rlist-row:focus-within .rlist-del { opacity: 1; }
.rlist-del:hover { background: rgba(240, 68, 82, 0.12); color: #d22030; }
.rlist-hide { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.rlist-run { display: inline-flex; align-items: center; gap: 8px; font-weight: 600; color: #1b64da; }
.rlist-empty { display: grid; justify-items: center; gap: var(--space-12); padding: 120px var(--space-24); text-align: center; }
.rlist-empty h2 { margin: var(--space-8) 0 0; font-size: var(--font-24); font-weight: 700; color: var(--text-primary); }
.rlist-empty p { margin: 0; font-size: var(--font-16); color: var(--text-secondary); }
.rlist-to { margin-top: var(--space-8); text-decoration: none; }
@media (prefers-reduced-motion: reduce) { .rlist-row, .rlist-del { transition: none; } }
</style>
