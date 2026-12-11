<script setup>
import { computed, onBeforeUnmount, onActivated, onDeactivated, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../api'
import { toast } from '../toast'
import { auth, AUTH_STATE } from '../auth'
import { ROLE } from '../role'
import { useReportListFocus } from '../useReportListFocus'
import { useReportListRefresh } from '../useReportListRefresh'
import { useReportEvents } from '../useReportEvents'
import { createReportQueryRefresh } from '../reportQueryRefresh'
import { createReportQueryLoader, authenticatedReportQuery } from '../reportQueryLoader'
import { readIncidentQuery, changeIncidentQuery, incidentRouteQuery, incidentOpened, sameIncidentRoute, sameIncidentStatuses, incidentQueryError, incidentPageOffset, INCIDENT_TYPES } from '../incidentQuery'
import { incidentStatusFilter, incidentFilterChange, incidentFilterValues } from '../incidentStatusFilter'
import { incidentReportRows } from '../incidentReports'
import { reportListDocumentTargets } from '../reportListDocumentTargets'
import { createReportListSearch } from '../reportListSearch'
import TopBar from '../components/TopBar.vue'
import ReportListPanel from '../components/ReportListPanel.vue'

const route = useRoute(), router = useRouter(), path = route.path
const query = ref(readIncidentQuery(route.query)), opened = ref(incidentOpened(route.query)), active = ref(true)
onActivated(() => { active.value = true })
onDeactivated(() => { active.value = false })
function identity() {
  if (!active.value || route.path !== path || auth.status !== AUTH_STATE.READY || !auth.user || auth.pending || auth.reloading || auth.recoverable || ![ROLE.PROCESS, ROLE.QUALITY].includes(auth.user.role)) return null
  return { personId: auth.user.personId, role: auth.user.role, version: auth.version() }
}
const loader = createReportQueryLoader(authenticatedReportQuery(createReportListSearch(api.reportQuery), () => auth.ensure(), identity), identity)
const quality = computed(() => auth.user?.role === ROLE.QUALITY)
const context = computed(() => incidentRouteQuery(query.value, opened.value))
const productLabel = code => `Code ${code}`
const rows = computed(() => reportListDocumentTargets(
  incidentReportRows(loader.data, context.value, auth.user?.personId, quality.value),
  { owner: identity(), path, query: context.value },
).map(row => ({ ...row, values: { ...row.values, product: productLabel(row.incident.productCode) } })))
const keys = computed(() => quality.value ? ['rca_review', 'capa_writing', 'completion_writing'] : ['incident_review', 'rca_writing'])
const cards = computed(() => (loader.data?.summary.cards ?? (loader.loading ? keys.value.map(key => ({ key })) : [])).map(card => ({ ...card,
  selected: !!card.statuses && sameIncidentStatuses(card.statuses, query.value.status) })))
const options = computed(() => [
  { key: 'incident_type', label: '사건 유형', values: INCIDENT_TYPES },
  { key: 'product_code', label: '제품', values: (loader.data?.products ?? []).map(product => ({ value: product.code, label: productLabel(product.code) })) },
  incidentStatusFilter(),
])
const filterValues = computed(() => incidentFilterValues(query.value))
const columns = [{ key: 'incident_type', label: '사건 유형' }, { key: 'product', label: '제품' }, { key: 'batch', label: '배치', bold: true },
  { key: 'status', label: '진행 상태', badge: true }, { key: 'assignee', label: '담당자' }, { key: 'updated_at', label: '최근 갱신' }]
const documentColumns = [{ key: 'number', label: '문서번호' }, { key: 'kindLabel', label: '보고서 종류' }, { key: 'status', label: '문서 상태' }]
const pagination = computed(() => ({ total: loader.data?.total ?? 0, limit: query.value.limit, offset: query.value.offset }))
async function reload(quiet = false) {
  await loader.load(readIncidentQuery(query.value), quiet === true)
  const page = loader.data
  if (!loader.loading && page) {
    const offset = incidentPageOffset(page.total, page.limit, query.value.offset)
    if (offset !== query.value.offset) query.value = { ...query.value, offset }
  }
}
function change(value) { query.value = changeIncidentQuery(query.value, value) }
function summary(key) {
  const card = cards.value.find(item => item.key === key)
  if (card?.statuses) change({ status: card.selected ? [] : card.statuses, display_status: [] })
}
function sort(key) { change({ sort: key, order: query.value.sort === key ? (query.value.order === 'asc' ? 'desc' : 'asc') : key === 'updated_at' ? 'desc' : 'asc' }) }
function toggle(id) { const next = new Set(opened.value); if (next.has(id)) next.delete(id); else next.add(id); opened.value = next }
const refreshes = createReportQueryRefresh(reload, identity, () => readIncidentQuery(query.value))
watch(query, () => { if (identity()) void refreshes.load() }, { deep: true, immediate: true })
watch(() => JSON.stringify(identity()), () => {
  refreshes.reset()
  if (!identity()) loader.invalidate()
  else void refreshes.load()
}, { flush: 'sync' })
useReportEvents(identity, refreshes.refresh)
watch(() => route.query, value => {
  if (route.path !== path || sameIncidentRoute(value, context.value)) return
  const next = readIncidentQuery(value)
  if (JSON.stringify(next) !== JSON.stringify(query.value)) query.value = next
  opened.value = incidentOpened(value)
}, { flush: 'sync' })
watch(context, value => { if (route.path === path && !sameIncidentRoute(route.query, value)) void router.replace({ path, query: value }) }, { immediate: true })
const panel = ref(null)
useReportListFocus(rows, rows, panel, (items, target) => target?.personId === auth.user?.personId ? items.find(row => row.incident.incidentId === target.incidentId) : null,
  row => { opened.value = new Set([...opened.value, row.id]) }, 'reportQueryListFocus')
async function refresh() {
  await auth.ensure(true)
  if (identity()) refreshes.refresh()
}
watch(() => loader.stale, (now, was) => { if (now && !was) toast.once('fail', '최신 목록을 받지 못했습니다') })
useReportListRefresh(refresh)
onBeforeUnmount(() => { refreshes.dispose(); loader.dispose() })
</script>

<template>
  <TopBar :crumbs="[{ label: '보고서 관리' }]" />
  <p v-if="loader.error" class="incidentlist-error" role="alert">{{ incidentQueryError(loader.error) }}</p>
  <ReportListPanel ref="panel" id-prefix="server-reports" :cards="cards" :rows="rows" :columns="columns" :document-columns="documentColumns" :filter-options="options" :filter-values="filterValues" :opened="opened" :sort-key="query.sort" :direction="query.order" :search="query.q" search-label="문서번호, 배치번호 검색" :pending="query.pending_only" pending-label="처리 필요" :loading="loader.loading && !loader.data" :refreshing="loader.loading && !!loader.data" :confirmation-ready="!loader.stale" :error="loader.error" :updating="loader.refreshing" :pagination="pagination" empty-text="조건에 맞는 사건이 없습니다" @retry="refreshes.load" @summary="summary" @filter="change(incidentFilterChange($event))" @pending="change({ pending_only: $event })" @search="change({ q: $event })" @sort="sort" @toggle="toggle" @page="change({ offset: $event })" @page-size="change({ limit: $event })" />
</template>

<style scoped>
.incidentlist-error { margin: var(--space-24); color: var(--status-danger-strong); font-size: var(--font-15); }
</style>
