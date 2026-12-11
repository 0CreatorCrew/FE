<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { reportListScrollTop } from '../reportListScroll'
import { useSidebarDisplayed } from '../useSidebarHistory'
import { sidebarReportRecords } from '../sidebarHistoryData'
import Sk from './Sk.vue'
import EmptyState from './EmptyState.vue'
import AssetIcon from './AssetIcon.vue'
import { skCount, skSeen } from '../skCount'
import LoadFail from './LoadFail.vue'
import ReportListFilters from './ReportListFilters.vue'

const props = defineProps({
  idPrefix: { type: String, required: true }, cards: { type: Array, required: true }, rows: { type: Array, required: true },
  columns: { type: Array, required: true }, documentColumns: { type: Array, required: true }, filterOptions: { type: Array, required: true },
  filterValues: { type: Object, required: true }, opened: { type: Set, required: true }, sortKey: { type: String, required: true },
  direction: { type: String, required: true }, search: { type: String, required: true }, searchLabel: { type: String, required: true },
  pending: Boolean, pendingLabel: { type: String, required: true },
  refreshing: Boolean, updating: Boolean, pagination: { type: Object, default: null },
  confirmationReady: { type: Boolean, default: true },
  loading: Boolean, error: { type: [Object, String], default: null }, emptyText: { type: String, required: true },
})
useSidebarDisplayed(() => ({ rows: props.rows, opened: props.opened }),
  () => props.confirmationReady && !props.loading && !props.refreshing && !props.updating && !props.error,
  value => sidebarReportRecords(value.rows, props.idPrefix === 'server-reports' ? 'server' : 'mock', value.opened))
const root = ref(null)
const page = computed(() => props.pagination ? Math.floor(props.pagination.offset / props.pagination.limit) + 1 : 1)
const pages = computed(() => props.pagination ? Math.max(1, Math.ceil(props.pagination.total / props.pagination.limit)) : 1)
// 다음에 같은 줄 수만큼 스켈레톤을 그리려고, 다 받은 뒤의 줄 수를 적어 둔다
watch(() => [props.loading, props.error, props.rows.length], ([loading, error, count]) => { if (!loading && !error) skSeen(props.idPrefix + ':rows', count) }, { immediate: true })
function scrollToRow(id) {
  const row = [...(root.value?.querySelectorAll('[data-report-row]') ?? [])].find(el => el.dataset.reportRow === String(id))
  if (!row) return false
  let container = row.parentElement
  while (container && !(container.scrollHeight > container.clientHeight && /auto|scroll/.test(getComputedStyle(container).overflowY))) container = container.parentElement
  const scroller = container ?? document.scrollingElement
  const containerTop = container?.getBoundingClientRect().top ?? 0
  const header = document.querySelector('header.top')
  const headerBottom = header && ['fixed', 'sticky'].includes(getComputedStyle(header).position) ? header.getBoundingClientRect().bottom : containerTop
  scroller.scrollTo({ top: reportListScrollTop({ scrollTop: scroller.scrollTop, targetTop: row.getBoundingClientRect().top, containerTop, headerBottom }), behavior: 'auto' })
  return true
}
// 뒤에서 받은 결과로 초점이 있던 요소(안내의 단추, 검색 칸, 표의 단추)가 사라지면, 초점을 새 안내의 단추나 목록 틀로 옮긴다.
// 단추로 다시 불러와 또 실패한 경우에는 초점이 그동안 틀에 있으므로, 새로 생긴 단추로 돌려준다
watch(() => props.error, async () => {
  if (!root.value?.contains(document.activeElement)) return
  const onFrame = document.activeElement === root.value
  await nextTick()
  if (!root.value) return
  const button = root.value.querySelector('.loadfail button')
  const lost = !root.value.contains(document.activeElement)
  if (button && (lost || onFrame)) button.focus()
  else if (lost) root.value.focus()
}, { flush: 'pre' })
defineExpose({ scrollToRow })
const emit = defineEmits(['retry', 'summary', 'filter', 'pending', 'search', 'sort', 'toggle', 'document-action', 'page', 'page-size'])
const expandedLabel = row => `${row.label} ${props.opened.has(row.id) ? '접기' : '펼치기'}`
const ariaSort = key => props.sortKey === key ? (props.direction === 'asc' ? 'ascending' : 'descending') : 'none'
</script>

<template>
  <div ref="root" class="body rlp-body" role="region" aria-label="보고서 관리" tabindex="-1" :aria-busy="loading || refreshing || updating">
    <LoadFail v-if="error" class="rlp-failure" :error="error" @retry="emit('retry')" />
    <template v-else>
      <div class="rlp-cards" :style="{ '--rlp-cards': cards.length }">
        <template v-if="loading">
          <div v-for="card in cards" :key="card.key" class="card rlp-summary" aria-hidden="true">
            <Sk w="60px" h="60px" /><span class="rlp-text"><Sk w="110px" h="25px" /><Sk w="48px" h="35px" /></span>
          </div>
        </template>
        <template v-else>
          <button v-for="card in cards" :key="card.key" type="button" class="card rlp-summary" :class="{ 'rlp-selected': card.selected }" :aria-pressed="!!card.selected" @click="emit('summary', card.key)">
            <AssetIcon :name="card.icon" :size="60" />
            <span class="rlp-text"><b>{{ card.label }}</b><strong class="num">{{ card.count }}건<small v-if="card.total != null"> / {{ card.total }}건</small></strong></span>
          </button>
        </template>
      </div>
      <ReportListFilters :id-prefix="idPrefix" :options="filterOptions" :values="filterValues" :loading="loading" :pending="pending" :pending-label="pendingLabel" :search="search" :search-label="searchLabel" :search-max-length="pagination ? 100 : null" @apply="emit('filter', $event)" @pending="emit('pending', $event)" @search="emit('search', $event)" />
      <section class="card rlp-list" aria-label="보고서 목록">
        <header class="rlp-head"><h2>보고서 <span v-if="!loading" class="num">{{ rows.length }}</span></h2></header>
        <div class="rlp-scroll">
          <table class="rlp-table" :class="{ 'rlp-table-empty': !loading && !refreshing && !rows.length }">
            <thead v-if="loading" aria-hidden="true"><tr class="rlp-sk-head"><th v-for="column in columns" :key="column.key"><Sk w="56px" h="12px" /></th><th><Sk w="10px" h="12px" /></th></tr></thead>
            <thead v-else>
              <tr>
                <th v-for="column in columns" :key="column.key" scope="col" :aria-sort="ariaSort(column.key)">
                  <button type="button" class="rlp-sort" @click="emit('sort', column.key)">{{ column.label }}
                    <svg v-if="sortKey === column.key" width="9" height="11" viewBox="0 0 9 11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="direction === 'desc' ? 'M4.5 1v9M1 6.5l3.5 3.5L8 6.5' : 'M4.5 10V1M1 4.5L4.5 1 8 4.5'" /></svg>
                    <svg v-else class="rlp-idle" width="8" height="11" viewBox="0 0 8 11" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 4l3-3 3 3M1 7l3 3 3-3" /></svg>
                  </button>
                </th>
                <th scope="col"><span class="rlp-hidden">펼치기</span></th>
              </tr>
            </thead>
            <tbody v-if="loading || (refreshing && !rows.length)" aria-hidden="true"><tr v-for="i in skCount(idPrefix + ':rows', idPrefix.startsWith('qa') ? 1 : 2)" :key="i" class="rlp-sk-row"><td v-for="column in columns" :key="column.key"><Sk w="72px" h="16px" /></td><td><Sk w="10px" /></td></tr></tbody>
            <tbody v-else :class="{ 'rlp-stale': refreshing }" :inert="refreshing || undefined">
              <template v-for="row in rows" :key="row.id">
                <tr :data-report-row="row.id" class="rlp-row" :class="{ 'rlp-open': opened.has(row.id) }">
                  <td v-for="(column, index) in columns" :key="column.key" :class="{ num: column.numeric, 'rlp-bold': column.bold }">
                    <button v-if="index === 0" type="button" class="rlp-go rlp-stretch" :aria-expanded="opened.has(row.id)" :aria-label="expandedLabel(row)" @click="emit('toggle', row.id)">
                      <AssetIcon v-if="row.marker" :name="row.marker === 'danger' ? 'alert' : 'trend'" :size="24" bare />{{ row.values[column.key] }}
                    </button>
                    <span v-else-if="column.badge" class="status" :class="row.tone">{{ row.values[column.key] }}</span>
                    <template v-else>{{ row.values[column.key] }}</template>
                  </td>
                  <td><svg class="rlp-chevron" width="14" height="8" viewBox="0 0 14 8" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M1 1l6 6 6-6" /></svg></td>
                </tr>
                <tr v-if="opened.has(row.id)" class="rlp-detail">
                  <td :colspan="columns.length + 1">
                    <table class="rlp-documents" :aria-label="row.label">
                      <thead><tr><th v-for="column in documentColumns" :key="column.key" scope="col">{{ column.label }}</th><th scope="col"><span class="rlp-hidden">열람</span></th></tr></thead>
                      <tbody>
                        <tr v-for="document in row.documents" :key="document.id" class="rlp-document" :class="{ 'rlp-actionable': document.action }">
                          <td v-for="(column, index) in documentColumns" :key="column.key" :class="{ num: column.numeric }">
                            <template v-if="index === 0 && document.action">
                              <RouterLink v-if="document.action.to" class="rlp-go rlp-stretch" :to="document.action.to" :aria-label="document.action.label">{{ document[column.key] }}</RouterLink>
                              <button v-else type="button" class="rlp-go rlp-stretch" :aria-label="document.action.label" @click="emit('document-action', document.action)">{{ document[column.key] }}</button>
                            </template>
                            <template v-else>{{ document[column.key] }}</template>
                          </td>
                          <td><svg v-if="document.action?.to" width="8" height="14" viewBox="0 0 8 14" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M1 1l6 6-6 6" /></svg></td>
                        </tr>
                      </tbody>
                    </table>
                  </td>
                </tr>
              </template>
              <tr v-if="!rows.length"><td :colspan="columns.length + 1" class="rlp-empty" role="status"><EmptyState class="rlp-empty-message" :title="emptyText" tag="p" /></td></tr>
            </tbody>
          </table>
        </div>
      </section>
      <nav v-if="pagination" class="rlp-pagination" :class="{ 'rlp-pagination-loading': loading }" :aria-hidden="loading || undefined" aria-label="보고서 목록 페이지">
        <span role="status">전체 {{ pagination.total }}건</span>
        <label>페이지당 <select :value="pagination.limit" :disabled="loading || refreshing" @change="emit('page-size', Number($event.target.value))"><option v-if="![20, 50, 100].includes(pagination.limit)" :value="pagination.limit">{{ pagination.limit }}건</option><option v-for="size in [20, 50, 100]" :key="size" :value="size">{{ size }}건</option></select></label>
        <button type="button" class="btn" :disabled="loading || refreshing || pagination.offset === 0" @click="emit('page', Math.max(0, pagination.offset - pagination.limit))">이전</button>
        <span>{{ page }} / {{ pages }}쪽</span>
        <button type="button" class="btn" :disabled="loading || refreshing || pagination.offset + pagination.limit >= pagination.total" @click="emit('page', pagination.offset + pagination.limit)">다음</button>
      </nav>
    </template>
  </div>
</template>

<style scoped>
.rlp-body { flex: 1 0 auto; display: flex; flex-direction: column; }
.rlp-body > :not(.rlp-list, .rlp-failure) { flex: none; }
.rlp-pagination { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: var(--space-16); font-size: var(--font-14); }
.rlp-pagination-loading { visibility: hidden; }
.rlp-pagination select { padding: var(--space-8); color: var(--text-primary); background: var(--surface-card); border: 1px solid var(--border-line); border-radius: var(--radius-10); }
.rlp-text small { font-size: var(--font-16); font-weight: 500; }
/* 틀이 화면 가장자리에 닿아 있어, 초점 테두리는 안쪽에 그린다 */
.rlp-body:focus-visible { outline-offset: -2px; }

.rlp-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.rlp-cards { display: grid; grid-template-columns: repeat(var(--rlp-cards), minmax(0, 1fr)); gap: var(--space-16); }
.rlp-summary { display: flex; align-items: center; gap: var(--space-20); padding: var(--space-20) var(--space-24); border: 0; border-radius: var(--radius-24); font: inherit; color: var(--text-primary); text-align: left; }
button.rlp-summary { cursor: pointer; }
button.rlp-summary.rlp-selected { box-shadow: inset 0 0 0 2px var(--action-primary-pressed); }
button.rlp-summary:focus-visible { outline: 2px solid var(--action-primary); outline-offset: 2px; }
button.rlp-summary:active { transform: scale(var(--press-scale)); }
.rlp-text { display: grid; gap: var(--space-4); min-width: 0; }
.rlp-text b { font-size: var(--font-17); font-weight: 700; }
.rlp-text strong { font-size: var(--font-30); font-weight: 700; line-height: 1.15; }
.rlp-body .rlp-failure { flex: 1 0 auto; min-height: 0; }
.rlp-list { flex: 1 0 auto; display: flex; flex-direction: column; min-height: 0; padding: var(--space-20) var(--space-16) var(--space-16); border-radius: var(--radius-24); }
.rlp-head { padding: 0 var(--space-12) var(--space-12); }
.rlp-head h2 { margin: 0; font-size: var(--font-18); font-weight: 700; }
.rlp-head h2 span { margin-left: var(--space-4); color: var(--text-secondary); font-weight: 500; }
.rlp-scroll { flex: 1 0 auto; display: flex; flex-direction: column; overflow-x: auto; }
.rlp-list table { width: 100%; border-collapse: collapse; }
.rlp-table { flex: none; min-width: 860px; }
/* 빈 표에서만 본문이 여백을 차지하고, 일반 행과 펼친 문서는 원래 높이로 흐른다. */
.rlp-table-empty { flex: 1 0 auto; }
.rlp-table-empty > thead { height: 0; }
.rlp-table-empty > tbody { height: 100%; }
/* 스켈레톤 줄은 실제 머리 줄(44)과 본문 줄(54)의 높이를 그대로 쓴다 */
.rlp-sk-head { height: 44px; }
.rlp-sk-row { height: 54px; }
.rlp-list th { padding: var(--space-4) var(--space-12); font-size: var(--font-13); font-weight: 500; color: var(--text-secondary); text-align: left; }
.rlp-sort { display: inline-flex; align-items: center; gap: var(--space-8); padding: var(--space-8) 0; border: 0; background: none; font: inherit; color: inherit; cursor: pointer; }
.rlp-sort:focus-visible, .rlp-go:focus-visible { outline: 2px solid var(--action-primary); outline-offset: 2px; border-radius: var(--radius-8); }
.rlp-idle { color: var(--text-secondary); }
.rlp-list th:first-child, .rlp-list td:first-child { padding-left: var(--space-12); }
.rlp-row > td:first-child, .rlp-actionable > td:first-child { border-radius: var(--radius-12) 0 0 var(--radius-12); }
.rlp-row > td:last-child, .rlp-actionable > td:last-child { border-radius: 0 var(--radius-12) var(--radius-12) 0; }
.rlp-list td { padding: var(--space-12); white-space: nowrap; }
.rlp-list td:last-child { width: var(--btn-h-md); padding-right: var(--space-12); color: var(--text-secondary); text-align: right; }
.rlp-bold { font-weight: 700; }
/* 검색, 정렬, 쪽 이동으로 다시 받는 동안은 보던 줄을 그대로 두고 조금 흐리게만 한다. 금방 오면 흐려지지도 않는다 */
.rlp-stale { opacity: 0.5; transition: opacity 0.15s ease 0.15s; }
.rlp-row, .rlp-document { position: relative; }
.rlp-row:hover, .rlp-actionable:hover { background: var(--surface-muted); }
.rlp-go { display: inline-flex; align-items: center; gap: var(--space-12); padding: 0; border: 0; background: none; font: inherit; font-weight: 600; color: var(--text-primary); text-decoration: none; cursor: pointer; }
/* 네이티브 단추·링크의 클릭 영역을 행 전체로 넓혀 표 의미와 키보드 조작을 함께 유지한다. */
.rlp-stretch::after { content: ''; position: absolute; inset: 0; z-index: 1; cursor: pointer; }
.rlp-stretch:focus-visible::after { outline: 2px solid var(--action-primary); outline-offset: -2px; border-radius: var(--radius-8); }
.rlp-chevron { transition: transform 0.2s var(--ease-out); }
.rlp-open .rlp-chevron { transform: rotate(180deg); }
.rlp-list .rlp-detail > td { width: auto; padding: 0 var(--space-16) var(--space-16); border-top: 0; color: inherit; text-align: left; }
.rlp-documents { border-radius: var(--radius-12); background: var(--surface-muted); overflow: hidden; }
.rlp-documents th { padding: var(--space-12) var(--space-12) var(--space-4); }
.rlp-documents td { padding: var(--space-12); }
.rlp-documents .rlp-actionable:hover { background: var(--action-neutral); }
.rlp-list td.rlp-empty { width: auto; padding: var(--space-12); color: var(--text-secondary); text-align: center; vertical-align: middle; white-space: normal; }
.rlp-empty-message { display: grid; place-items: center; }
@media (max-width: 900px) { .rlp-cards { grid-template-columns: 1fr; } }
@media (prefers-reduced-motion: reduce) { .rlp-stale { transition: none; } .rlp-chevron { transition: none; } button.rlp-summary:active { transform: none; } }
</style>
