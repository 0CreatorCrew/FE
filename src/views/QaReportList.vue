<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, useLoad } from '../api'
import { qaReportSummary, filterQaReports, sortQaReports, qaReportCounts } from '../qaReports'
import { reportEntryState } from '../qaReportNavigation'
import TopBar from '../components/TopBar.vue'
import Sk from '../components/Sk.vue'
import LoadFail from '../components/LoadFail.vue'
import QaReportFilters from '../components/QaReportFilters.vue'
import { statusTone } from '../status'
import sortType from '../assets/report-list/sort-type.svg'
import sortCode from '../assets/report-list/sort-code.svg'
import sortDefault from '../assets/report-list/sort-default.svg'
import sortOwner from '../assets/report-list/sort-owner.svg'

const route = useRoute(), router = useRouter()
const { data, loading, error, reload } = useLoad(api.qaReports)
function readJson(value, fallback) { try { return JSON.parse(value) ?? fallback } catch { return fallback } }
const initialFilters = { pending: false, type: [], kind: [], code: [], status: [] }
const textQuery = (key, fallback = '') => typeof route.query[key] === 'string' ? route.query[key] : fallback
const query = ref(textQuery('search')), summary = ref(textQuery('summary'))
const restored = readJson(route.query.filters, {})
const filters = ref({ ...initialFilters, ...Object.fromEntries(Object.keys(initialFilters).filter(key => key === 'pending' ? typeof restored[key] === 'boolean' : Array.isArray(restored[key]) && restored[key].every(item => typeof item === 'string')).map(key => [key, restored[key]])) })
const savedOpened = readJson(route.query.opened, [])
const opened = ref(new Set(Array.isArray(savedOpened) ? savedOpened.filter(item => typeof item === 'string') : []))
const sort = ref(textQuery('sort', 'updatedAt')), direction = ref(route.query.direction === 'asc' ? 'asc' : 'desc')
const columns = [{ key: 'type', label: '유형', icon: sortType }, { key: 'code', label: '제품', icon: sortCode }, { key: 'batch', label: '배치', icon: sortDefault }, { key: 'status', label: '상태', icon: sortDefault }, { key: 'owner', label: '담당자', icon: sortOwner }, { key: 'updatedAt', label: '최근 갱신', icon: sortDefault }]
const cards = computed(() => qaReportSummary(data.value ?? []))
const rows = computed(() => sortQaReports(filterQaReports(data.value ?? [], filters.value, query.value, summary.value), sort.value, direction.value))
const counts = computed(() => qaReportCounts(rows.value))
const context = computed(() => ({ ...route.query, search: query.value || undefined, summary: summary.value || undefined, filters: JSON.stringify(filters.value), sort: sort.value, direction: direction.value, opened: JSON.stringify([...opened.value]) }))
watch(context, value => { if (route.path === '/qa/reports') router.replace({ path: route.path, query: value }) })
watch(data, groups => {
  const selected = groups?.find(row => String(row.code) === route.query.code && String(row.batch) === route.query.batch && row.identity.submission === route.query.submission)
  if (selected) opened.value.add(selected.id)
})
function toggle(row) { if (opened.value.has(row.id)) opened.value.delete(row.id); else opened.value.add(row.id) }
function pickSummary(key) { summary.value = summary.value === key ? '' : key; filters.value = { ...filters.value, pending: false, status: [] } }
function changeSort(key) { direction.value = sort.value === key && direction.value === 'asc' ? 'desc' : 'asc'; sort.value = key }
function target(document, group) {
  const to = typeof document.to === 'string' ? { path: document.to } : document.to
  return { ...to, query: { ...to.query, code: String(group.code), batch: String(group.batch), submission: group.identity.submission, capaRcaDoc: group.identity.docNo }, state: reportEntryState(group.identity, { path: '/qa/reports', query: context.value }) }
}
const changed = value => value ? new Date(value).toLocaleString('ko-KR') : '기록 없음'
</script>

<template>
  <TopBar :crumbs="[{ label: '보고서 관리' }]" />
  <div class="body">
    <LoadFail v-if="error" :error="error" @retry="reload" />
    <template v-else>
      <div class="qal-cards"><template v-if="loading"><div v-for="i in 3" :key="i" class="card qal-summary"><Sk w="180px" h="16px" /><Sk w="70px" h="24px" /></div></template><template v-else><button v-for="card in cards" :key="card.key" type="button" class="card qal-summary" :class="{ 'qal-selected': summary === card.key }" :aria-pressed="summary === card.key" @click="pickSummary(card.key)"><b>{{ card.label }}</b><span><strong class="num">{{ card.count }}/{{ data.length }}</strong><small>전체 사건 {{ data.length }}건 중</small></span></button></template></div>
      <div v-if="loading" class="qal-loading" aria-label="보고서 불러오는 중"><Sk h="34px" /><Sk v-for="i in 4" :key="i" h="48px" /></div>
      <template v-else>
        <QaReportFilters v-model="filters" v-model:query="query" :groups="data" />
        <section class="card qal-card" aria-label="보고서 목록"><div class="qal-scroll"><table class="qal-table"><thead><tr><th v-for="column in columns" :key="column.key" scope="col" :aria-sort="sort === column.key ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'"><button class="qal-sort" type="button" @click="changeSort(column.key)">{{ column.label }}<img :src="column.icon" alt="" /></button></th><th scope="col"><span class="qal-hidden">보고서 펼치기</span></th></tr></thead><tbody>
          <template v-for="group in rows" :key="group.id"><tr><td>{{ group.type || '기록 없음' }}</td><td>Code {{ group.code }}</td><td><b>Batch {{ group.batch }}</b></td><td><span class="status" :class="statusTone(group.status)">{{ group.status }}</span></td><td>{{ group.owner || '기록 없음' }}</td><td>{{ changed(group.updatedAt) }}</td><td><button class="qal-expand" type="button" :aria-label="'Batch ' + group.batch + ' 보고서 ' + (opened.has(group.id) ? '접기' : '펼치기')" :aria-expanded="opened.has(group.id)" @click="toggle(group)"><svg width="12" height="8" viewBox="0 0 12 8" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true" :class="{ 'qal-expanded': opened.has(group.id) }"><path d="m1 1 5 5 5-5" /></svg></button></td></tr>
            <tr v-if="opened.has(group.id)" class="qal-detail"><td colspan="7"><div class="qal-docbox"><table class="qal-docs"><thead><tr><th scope="col">문서번호</th><th scope="col">보고서 종류</th><th scope="col">상태</th><th scope="col"><span class="qal-hidden">열람</span></th></tr></thead><tbody><tr v-for="document in group.documents" :key="document.id"><td>{{ document.docNo || '기록 없음' }}</td><td>{{ document.label }}</td><td>{{ document.status }}</td><td><RouterLink class="qal-doclink" :to="target(document, group)" :aria-label="document.label + (document.current && !document.completed ? (document.updatedAt ? ' 이어쓰기' : ' 작성하기') : ' 보기')"><svg width="6" height="10" viewBox="0 0 6 10" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m1 1 4 4-4 4" /></svg></RouterLink></td></tr></tbody></table></div></td></tr>
          </template>
          <tr v-if="!rows.length"><td colspan="7" class="qal-empty" role="status">{{ data.length ? '조건에 맞는 보고서가 없습니다.' : '보관된 보고서가 없습니다.' }}</td></tr>
        </tbody></table></div><p class="qal-count">전체 사건 {{ data.length }}건 중 {{ counts.incidents }}건, 보고서 {{ counts.documents }}건</p></section>
      </template>
    </template>
  </div>
</template>

<style scoped>
.qal-cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--space-12); }
.qal-summary { display: grid; gap: var(--space-8); padding: var(--space-16) var(--space-20); border: 0; color: var(--text-primary); font: inherit; text-align: left; }
.qal-summary b { font-size: var(--font-13); }
.qal-summary > span { display: flex; align-items: baseline; flex-wrap: wrap; gap: var(--space-20); }
.qal-summary strong { font-size: var(--font-22); }
.qal-summary small { font-size: var(--font-12); color: var(--text-secondary); }
.qal-summary.qal-selected { box-shadow: inset 0 0 0 2px var(--action-primary); }
.qal-card { padding: var(--space-8) 0; }
.qal-loading { display: grid; gap: var(--space-12); }
.qal-scroll { overflow-x: auto; }
.qal-table { width: 100%; min-width: 800px; border-collapse: collapse; text-align: left; font-size: var(--font-14); }
.qal-table th, .qal-table td { padding: var(--space-16) var(--space-20); border-bottom: 1px solid var(--border-line); white-space: nowrap; }
.qal-table th { color: var(--text-secondary); font-size: var(--font-13); font-weight: 500; }
.qal-table td:last-child { text-align: right; }
.qal-expand { display: inline-grid; place-items: center; width: var(--btn-h-sm); height: var(--btn-h-sm); padding: 0; background: transparent; border: 0; border-radius: var(--radius-10); color: inherit; font: inherit; }
.qal-expanded { transform: rotate(180deg); }
.qal-sort { display: inline-flex; align-items: center; gap: var(--space-8); padding: 0; background: transparent; border: 0; color: inherit; font: inherit; }
.qal-sort img { flex: none; }
.qal-detail > td { padding: 0 var(--space-16) var(--space-16); }
.qal-docbox { overflow: hidden; background: var(--surface-sub); border: 1px solid var(--border-line); border-radius: var(--radius-14); }
.qal-docs { width: 100%; border-collapse: collapse; text-align: left; }
.qal-docs th, .qal-docs td { padding: var(--space-8) var(--space-12); }
.qal-docs th { font-size: var(--font-11); font-weight: 600; }
.qal-docs td { font-size: var(--font-12); }
.qal-doclink { display: inline-flex; align-items: center; justify-content: center; min-width: var(--btn-h-sm); min-height: var(--space-24); color: var(--text-primary); }
.qal-count { margin: 0; padding: var(--space-8) var(--space-20); font-size: var(--font-12); color: var(--text-secondary); }
.qal-table .qal-empty { padding: var(--space-24); text-align: center; color: var(--text-secondary); }
.qal-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
@media (max-width: 900px) { .qal-cards { grid-template-columns: 1fr; } }
</style>
