<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useReportListRefresh } from '../useReportListRefresh'
import { toast } from '../toast'
import { api, useLoad } from '../api'
import { qaReportSummary, filterQaReports, sortQaReports, qaReportFilterOptions } from '../qaReports'
import { qaReportListRows } from '../qaReportListPresentation'
import { qaListFocus, revealQaList } from '../reportListReturn'
import { useReportListFocus } from '../useReportListFocus'
import { reportListColumns, reportListDocumentColumns } from '../reportListUi'
import { readQaReportListQuery, qaReportListQuery, sameQaReportQuery } from '../qaReportListState'
import TopBar from '../components/TopBar.vue'
import ReportListPanel from '../components/ReportListPanel.vue'

const route = useRoute(), router = useRouter()
const { data, loading, error, stale, reload, refresh } = useLoad(async () => {
  const [groups, reference] = await Promise.all([api.qaReports(), api.reportList()])
  return { groups, products: reference.products }
})
useReportListRefresh(refresh)
// 보던 목록은 그대로 두고, 최신으로 바꾸지 못했다는 것만 한 번 알린다
watch(stale, (now, was) => { if (now && !was) toast.once('fail', '최신 목록을 받지 못했습니다') })
const restored = readQaReportListQuery(route.query)
const query = ref(restored.search), summary = ref(restored.summary), filters = ref(restored.filters)
const opened = ref(new Set(restored.opened)), sort = ref(restored.sort), direction = ref(restored.direction)
const columns = reportListColumns('updatedAt')
const documentColumns = reportListDocumentColumns()
const groups = computed(() => data.value?.groups ?? [])
const cards = computed(() => qaReportSummary(groups.value, summary.value))
const options = computed(() => qaReportFilterOptions(data.value?.products ?? []))
const filtered = computed(() => sortQaReports(filterQaReports(groups.value, filters.value, query.value, summary.value), sort.value, direction.value))
const context = computed(() => qaReportListQuery({ search: query.value, summary: summary.value, filters: filters.value, sort: sort.value, direction: direction.value, opened: opened.value }, route.query))
const rows = computed(() => qaReportListRows(filtered.value, context.value))
const emptyText = computed(() => groups.value.length ? '조건에 맞는 제출 건이 없습니다.' : '보관된 제출 건이 없습니다.')
watch(() => route.query, value => {
  if (route.path !== '/qa/reports' || sameQaReportQuery(value, context.value)) return
  const next = readQaReportListQuery(value)
  query.value = next.search; summary.value = next.summary; filters.value = next.filters
  sort.value = next.sort; direction.value = next.direction; opened.value = new Set(next.opened)
}, { flush: 'sync' })
watch(context, value => {
  if (route.path === '/qa/reports' && !sameQaReportQuery(route.query, value)) router.replace({ path: route.path, query: value })
}, { immediate: true })
const panel = ref(null)
useReportListFocus(groups, rows, panel, qaListFocus, row => {
  const next = revealQaList(readQaReportListQuery(context.value), row)
  query.value = next.search; summary.value = next.summary; filters.value = next.filters; opened.value = new Set(next.opened)
}, 'qaReportListFocus', { code: route.query.code, batch: route.query.batch, docNo: route.query.capaRcaDoc, submission: route.query.submission })
function toggle(id) { if (opened.value.has(id)) opened.value.delete(id); else opened.value.add(id) }
function applyFilter({ key, values }) { filters.value = { ...filters.value, [key]: values } }
function pickSummary(key) { summary.value = summary.value === key ? '' : key }
function changeSort(key) { direction.value = sort.value === key && direction.value === 'asc' ? 'desc' : 'asc'; sort.value = key }
</script>

<template>
  <TopBar :crumbs="[{ label: '보고서 관리' }]" />
  <ReportListPanel ref="panel" id-prefix="qa-reports" :cards="cards" :rows="rows" :columns="columns" :document-columns="documentColumns" :filter-options="options" :filter-values="filters" :opened="opened" :sort-key="sort" :direction="direction" :search="query" search-label="문서번호, 제품 코드, 배치 검색" :pending="filters.pending" pending-label="처리 필요" :loading="loading" :confirmation-ready="!stale" :error="error" :empty-text="emptyText" @retry="reload" @summary="pickSummary" @filter="applyFilter" @pending="filters = { ...filters, pending: $event }" @search="query = $event" @sort="changeSort" @toggle="toggle" />
</template>
