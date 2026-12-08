<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { readProcessReportListQuery, processReportListQuery } from '../processReportListState'
import { sameQaReportQuery } from '../qaReportListState'
import { processListFocus, revealProcessList } from '../reportListReturn'
import { useReportListFocus } from '../useReportListFocus'
import { useReportListRefresh } from '../useReportListRefresh'
import { api, useLoad } from '../api'
import TopBar from '../components/TopBar.vue'
import ReportListPanel from '../components/ReportListPanel.vue'
import { toast } from '../toast'
import { flow } from '../flow'
import { normalizeReportListStatuses } from '../reportListStatus'
import { reportListColumns, reportListDocumentColumns } from '../reportListUi'
import { processReportGroups, processReportCards, processReportFilterOptions, filterProcessReports, processReportListRows } from '../processReportList'

const route = useRoute(), router = useRouter()
const restored = readProcessReportListQuery(route.query)
const { data, loading, error, stale, reload, refresh } = useLoad(api.reportList)
useReportListRefresh(refresh, [() => flow.confirmed, () => flow.analysed, () => flow.sent])
// 보던 목록은 그대로 두고, 최신으로 바꾸지 못했다는 것만 한 번 알린다
watch(stale, (now, was) => { if (now && !was) toast.once('fail', '최신 목록을 받지 못했습니다') })
const groups = computed(() => processReportGroups(data.value?.rows ?? []))
const todo = ref(restored.pending), picked = ref(restored.summary), query = ref(restored.search)
const applied = reactive(restored.filters)
const sort = reactive({ key: restored.sort, dir: restored.direction }), opened = reactive(new Set(restored.opened))
const cards = computed(() => processReportCards(groups.value, data.value?.me, picked.value))
const selects = computed(() => processReportFilterOptions(data.value?.products ?? []))
const filtered = computed(() => filterProcessReports(groups.value, { pending: todo.value, summary: picked.value, filters: applied,
  search: query.value, sort: sort.key, direction: sort.dir }, data.value?.me))
const context = computed(() => processReportListQuery({ pending: todo.value, summary: picked.value, search: query.value, filters: applied, sort: sort.key, direction: sort.dir, opened }, route.query))
const rows = computed(() => processReportListRows(filtered.value, context.value))
function restore(state) {
  todo.value = state.pending; picked.value = state.summary; query.value = state.search; Object.assign(applied, state.filters)
  Object.assign(sort, { key: state.sort, dir: state.direction }); opened.clear(); state.opened.forEach(id => opened.add(id))
}
watch(() => route.query, value => { if (!sameQaReportQuery(value, context.value)) restore(readProcessReportListQuery(value)) }, { flush: 'sync' })
watch(context, value => { if (!sameQaReportQuery(route.query, value)) router.replace({ path: '/reports', query: value }) }, { immediate: true })
const panel = ref(null)
useReportListFocus(groups, rows, panel, processListFocus, row => restore(revealProcessList(readProcessReportListQuery(context.value), row, data.value?.me)), 'processReportListFocus', { code: route.query.code, batch: route.query.batch, docNo: route.query.docNo })
const columns = reportListColumns('changed')
const documentColumns = reportListDocumentColumns()
function pickCard(key) {
  const card = cards.value.find(item => item.key === key)
  applied.status = card.selected ? [] : [...card.statuses]
  picked.value = card.selected ? '' : card.key
}
function applyFilter({ key, values }) {
  applied[key] = key === 'status' ? normalizeReportListStatuses(values) : values
  if (key === 'status') picked.value = ''
}
function sortBy(key) {
  if (sort.key === key) sort.dir = -sort.dir
  else Object.assign(sort, { key, dir: key === 'changed' ? -1 : 1 })
}
function toggle(id) { if (opened.has(id)) opened.delete(id); else opened.add(id) }
</script>

<template>
  <TopBar :crumbs="[{ label: '보고서 관리' }]" />
  <ReportListPanel ref="panel" id-prefix="process-reports" :cards="cards" :rows="rows" :columns="columns" :document-columns="documentColumns" :filter-options="selects" :filter-values="applied" :opened="opened" :sort-key="sort.key" :direction="sort.dir > 0 ? 'asc' : 'desc'" :search="query" search-label="문서번호, 배치번호 검색" :pending="todo" pending-label="처리 필요" :loading="loading" :error="error" empty-text="조건에 맞는 배치가 없습니다" @retry="reload" @summary="pickCard" @filter="applyFilter" @pending="todo = $event" @search="query = $event" @sort="sortBy" @toggle="toggle" @document-action="toast.show('ok', $event.message)" />
</template>
