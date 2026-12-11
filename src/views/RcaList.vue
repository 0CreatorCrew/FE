<script setup>
// RCA 분석의 첫 화면. 분석이 있는 배치가 한 줄씩 나온다. 줄을 누르면 그 배치의 분석 화면으로 간다.
import { analysisListBatchVisible } from '../analysisListVisibility'
import { computed, defineAsyncComponent, nextTick, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import TopBar from '../components/TopBar.vue'
import Sk from '../components/Sk.vue'
import { skCount, skSeen } from '../skCount'
import { runs } from '../runs'
import { agent } from '../agent'
import { flow } from '../flow'
import { toast } from '../toast'
import { REAL_RCA_LIST, rcaIncidents } from '../rcaIncidents'
import LoadFail from '../components/LoadFail.vue'

const props = defineProps({ source: { type: Object, default: null }, title: { type: String, default: 'RCA 분석' } })

// 구슬은 그릴 때 받는다(엔진이 따로 떨어진 묶음이다). 받는 동안에도 자리는 잡아 둔다
const AgentOrb = defineAsyncComponent(() => import('../components/AgentOrb.vue'))

// 실제 서버에 붙으면 서버의 사건에서 읽는다(rcaIncidents.js). 서버 기록은 이 화면에서 지우지 못한다
const reload = () => props.source ? props.source.load() : rcaIncidents.load({ causes: true })
if (!props.source) { if (REAL_RCA_LIST) void reload(); else runs.load() }
const loading = computed(() => props.source ? props.source.loading : REAL_RCA_LIST ? rcaIncidents.loading : runs.loading)
const router = useRouter()
// 분석 중인 배치는 기록이 아직 없어도 맨 위에 한 줄로 나온다
const failed = computed(() => props.source ? props.source.failed : REAL_RCA_LIST && rcaIncidents.failed)
const error = computed(() => props.source ? props.source.error : rcaIncidents.error)
const rows = computed(() => {
  if (props.source) return props.source.rows
  if (REAL_RCA_LIST) return rcaIncidents.rows.map((r) => ({ ...r, key: r.id, count: 0, running: r.state === 'running', failed: r.state === 'failed', closed: r.state === 'closed', server: true }))
  return localRows.value.filter(b => analysisListBatchVisible(b.batch)).map((b) => ({ ...b, key: b.batch, to: '/rca/' + b.batch, at: b.at.slice(5) }))
})
const localRows = computed(() => {
  const live = agent.running ? Number(agent.batch) : null
  const list = runs.batches.filter((b) => b.batch !== live)
  if (live === null) return list
  const before = runs.batches.find((b) => b.batch === live)
  return [{ batch: live, at: '', count: 0, ...runs.meta(live), ...before, cause: '', running: true }, ...list]
})
const open = (b) => router.push(b.to)
// 지우기는 두 번 눌러야 지워진다: 한 번 누르면 "취소"와 "지우기"가 나온다. 지우기는 휴지통이 있던 오른쪽에 두고, 초점은 취소로 간다
const asking = ref(null)
// 묻는 단추와 지우기 단추는 서로 갈아 끼워진다. 초점이 그 자리에 남게 옮겨 준다
async function ask(batch, to) {
  asking.value = to
  await nextTick()
  table.value?.querySelector(`[data-batch='${batch}'] .rlist-end button`)?.focus()
}
const table = ref(null)
const emptyTitle = ref(null)
async function remove(b) {
  const at = rows.value.findIndex((r) => r.batch === b.batch)
  runs.remove(b.batch)
  asking.value = null
  toast.show('ok', `Batch ${b.batch} 분석 기록을 지웠습니다`)
  // 누른 단추가 줄과 함께 사라진다. 초점을 다음 줄(없으면 앞줄, 그것도 없으면 빈 화면의 제목)로 옮긴다
  await nextTick()
  const links = table.value?.querySelectorAll('.rlist-go') ?? []
  ;(links[Math.min(at, links.length - 1)] ?? emptyTitle.value)?.focus()
}
// 다음에 같은 줄 수만큼 스켈레톤을 그리려고, 다 받은 뒤의 줄 수를 적어 둔다
watch(() => [loading.value, rows.value.length], ([loading, count]) => { if (!loading) skSeen(props.source ? 'capa-rows' : 'rca-rows', count) }, { immediate: true })
</script>

<template>
  <TopBar :crumbs="[{ label: title }]" />
  <div class="rlist-wrap">
    <section v-if="!failed && (loading || rows.length)" class="card rlist">
      <table ref="table" :class="{ 'rlist-table-fixed': source }">
        <colgroup v-if="source"><col class="rlist-col-batch"><col class="rlist-col-type"><col class="rlist-col-product"><col class="rlist-col-cause"><col class="rlist-col-date"><col class="rlist-col-status"></colgroup>
        <thead>
          <tr><th scope="col">배치</th><th scope="col">유형</th><th scope="col">제품</th><th scope="col">원인 후보</th><th scope="col">마지막 분석</th><th scope="col">상태</th><th v-if="!source" scope="col" class="rlist-end"><span class="rlist-hide">지우기</span></th></tr>
        </thead>
        <tbody v-if="loading" aria-hidden="true">
          <tr v-for="i in skCount(source ? 'capa-rows' : 'rca-rows', 1)" :key="i"><td v-for="j in 6" :key="j"><Sk :w="j === 4 ? '180px' : '72px'" h="20px" /></td><td v-if="!source" class="rlist-end"></td></tr>
        </tbody>
        <tbody v-else>
          <tr v-for="b in rows" :key="b.key" class="rlist-row" :data-batch="b.batch" @click="open(b)">
            <td><RouterLink class="rlist-go" :to="b.to" @click.stop>Batch {{ b.batch }}</RouterLink></td>
            <td>{{ b.type }}</td>
            <td class="num">Code {{ b.code }}</td>
            <td v-if="source" class="rlist-cause" :title="b.cause || '기록 없음'">{{ b.cause || '기록 없음' }}</td>
            <td v-else>{{ b.cause || (b.failed ? '분석하지 못함' : b.running || !b.server ? '찾는 중' : '없음') }}</td>
            <td class="num">{{ b.at }}<small v-if="b.count > 1"> ({{ b.count }}회째)</small></td>
            <td>
              <span v-if="source && !b.running" class="status" :class="b.failed ? 'wait' : b.closed ? 'done' : 'review'">{{ b.statusLabel }}</span>
              <span v-else-if="b.running" class="rlist-run"><span class="rlist-orb"><AgentOrb :size="20" :state="b.server ? undefined : agent.orb" /></span>{{ source ? b.statusLabel : '분석 중' }}</span>
              <span v-else-if="b.failed" class="status wait">분석 실패</span>
              <span v-else class="status" :class="b.closed ? 'done' : 'review'">{{ b.closed ? '완료' : '분석 끝' }}</span>
            </td>
            <td v-if="!source" class="rlist-end">
              <span v-if="!source && asking === b.batch" class="rlist-ask" @click.stop>
                <button type="button" class="btn small" @click="ask(b.batch, null)">취소</button>
                <button type="button" class="btn small rlist-yes" @click="remove(b)">지우기</button>
              </span>
              <button v-else-if="!source && !b.running && !b.server" type="button" class="rlist-del" :aria-label="`Batch ${b.batch} 분석 기록 지우기`" @click.stop="ask(b.batch, b.batch)">
                <svg width="15" height="16" viewBox="0 0 15 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 4h12M5.5 4V2.5h4V4M3 4l.7 9.5a1 1 0 0 0 1 .9h5.6a1 1 0 0 0 1-.9L12 4M6.2 7v4.5M8.8 7v4.5" /></svg>
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
    <LoadFail v-else-if="failed" :error="error" @retry="reload" />
    <section v-else class="rlist-empty">
      <span class="rlist-face"><AgentOrb :size="72" still /></span>
      <h2 ref="emptyTitle" tabindex="-1">{{ source ? 'CAPA 관리' : 'RCA Agent' }}</h2>
      <p v-if="source">CAPA 대상 배치가 없습니다</p>
      <p v-else>발생 보고서를 승인하면 그 배치의 분석이 여기에 생깁니다</p>
      <RouterLink v-if="!source && (REAL_RCA_LIST || !flow.confirmed)" class="btn rlist-to" :to="REAL_RCA_LIST ? '/monitoring' : '/monitoring?batch=851'">수율 대시보드에서 승인하기</RouterLink>
    </section>
  </div>
</template>

<style scoped>
.rlist-wrap { padding: var(--space-8) var(--space-24) 104px var(--space-8); }
.rlist { overflow-x: auto; padding: var(--space-8) var(--space-12); }
.rlist table { width: 100%; border-collapse: collapse; }
.rlist .rlist-table-fixed { table-layout: fixed; min-width: 960px; }
.rlist-col-batch { width: 13%; }
.rlist-col-type, .rlist-col-product { width: 12%; }
.rlist-col-cause { width: 25%; }
.rlist-col-date { width: 15%; }
.rlist-col-status { width: 23%; }
.rlist-cause { overflow: hidden; text-overflow: ellipsis; }
.rlist th { padding: 14px 16px; text-align: left; font-size: var(--font-13); font-weight: 600; color: var(--text-secondary); }
.rlist td { padding: 0 16px; height: 60px; font-size: var(--font-15); color: var(--text-sub-strong); border-top: 1px solid var(--surface-muted); white-space: nowrap; }
.rlist td small { font-size: var(--font-13); }
.rlist-row { cursor: pointer; transition: background 0.12s ease; }
.rlist-row:hover { background: #f7f8fa; }
.rlist-go { font-weight: 600; color: var(--text-primary); text-decoration: none; border-radius: 6px; }
.rlist-go:focus-visible, .rlist-del:focus-visible { outline: 2px solid rgba(49, 130, 246, 0.55); outline-offset: 2px; }
.rlist .rlist-end { width: 150px; padding: 0 12px 0 0; text-align: right; }
.rlist-ask { display: inline-flex; gap: 6px; }
.btn.small.rlist-yes { color: #c01d2c; }
.rlist-del { width: 36px; height: 36px; border: 0; border-radius: 10px; background: none; color: var(--text-secondary); display: inline-grid; place-items: center; cursor: pointer; opacity: 0; transition: opacity 0.12s ease, background 0.12s ease, color 0.12s ease; }
.rlist-row:hover .rlist-del, .rlist-row:focus-within .rlist-del { opacity: 1; }
.rlist-del:hover { background: rgba(240, 68, 82, 0.12); color: #d22030; }
.rlist-hide { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.rlist-run { display: inline-flex; align-items: center; gap: 8px; font-weight: 600; color: #1b64da; }
.rlist-orb { flex: none; width: 20px; height: 20px; }
.rlist-face { width: 72px; height: 72px; }
.rlist-empty { display: grid; justify-items: center; gap: var(--space-12); padding: 120px var(--space-24); text-align: center; }
.rlist-empty h2 { margin: var(--space-8) 0 0; font-size: var(--font-24); font-weight: 700; color: var(--text-primary); }
.rlist-empty p { margin: 0; font-size: var(--font-16); color: var(--text-sub-strong); }
.rlist-empty h2:focus:not(:focus-visible) { outline: 0; }
.rlist-empty h2:focus-visible { outline: 2px solid rgba(49, 130, 246, 0.55); outline-offset: 4px; border-radius: 8px; }
.rlist-to { margin-top: var(--space-8); text-decoration: none; }
@media (prefers-reduced-motion: reduce) { .rlist-row, .rlist-del { transition: none; } }
</style>
