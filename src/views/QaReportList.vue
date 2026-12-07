<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { api, useLoad } from '../api'
import { qaReportSummary, filterQaReports } from '../qaReports'
import TopBar from '../components/TopBar.vue'
import Sk from '../components/Sk.vue'
import LoadFail from '../components/LoadFail.vue'
import QaReportFilters from '../components/QaReportFilters.vue'
import { statusTone } from '../status'

const route = useRoute()
const { data, loading, error, reload } = useLoad(api.qaReports)
const query = ref(''), summary = ref(''), opened = ref(new Set())
const filters = ref({ pending: false, type: [], code: [], status: [] })
const cards = computed(() => qaReportSummary(data.value ?? []))
const rows = computed(() => filterQaReports(data.value ?? [], filters.value, query.value, summary.value).sort((a, b) => b.updatedAt - a.updatedAt || Number(b.batch) - Number(a.batch)))
watch(data, groups => {
  const selected = groups?.find(row => String(row.code) === route.query.code && String(row.batch) === route.query.batch && row.identity.submission === route.query.submission)
  if (selected) opened.value.add(selected.id)
})
function toggle(row) { if (opened.value.has(row.id)) opened.value.delete(row.id); else opened.value.add(row.id) }
function pickSummary(key) { summary.value = summary.value === key ? '' : key; filters.value = { ...filters.value, pending: false, status: [] } }
function target(document, group) {
  const to = typeof document.to === 'string' ? { path: document.to } : document.to
  return { ...to, query: { ...to.query, code: String(group.code), batch: String(group.batch), submission: group.identity.submission, capaRcaDoc: group.identity.docNo } }
}
const changed = value => value ? new Date(value).toLocaleString('ko-KR') : '기록 없음'
</script>

<template>
  <TopBar :crumbs="[{ label: '보고서 관리' }]" />
  <div class="body">
    <LoadFail v-if="error" @retry="reload" />
    <template v-else>
      <div class="qal-cards"><template v-if="loading"><div v-for="i in 3" :key="i" class="card qal-summary"><Sk w="180px" h="16px" /><Sk w="70px" h="24px" /></div></template><template v-else><button v-for="card in cards" :key="card.key" type="button" class="card qal-summary" :class="{ 'qal-selected': summary === card.key }" :aria-pressed="summary === card.key" @click="pickSummary(card.key)"><b>{{ card.label }}</b><span><strong class="num">{{ card.count }}건</strong><small>전체 {{ data.length }}건 중</small></span></button></template></div>
      <div v-if="loading" class="qal-loading" aria-label="보고서 불러오는 중"><Sk h="34px" /><Sk v-for="i in 4" :key="i" h="48px" /></div>
      <template v-else>
        <QaReportFilters v-model="filters" v-model:query="query" :groups="data" />
        <section class="card qal-card" aria-label="보고서 목록"><div class="qal-scroll"><table class="qal-table"><thead><tr><th scope="col">유형</th><th scope="col">제품</th><th scope="col">배치</th><th scope="col">상태</th><th scope="col">최근 갱신</th><th scope="col"><span class="qal-hidden">보고서 펼치기</span></th></tr></thead><tbody>
          <template v-for="group in rows" :key="group.id"><tr><td>{{ group.type || '기록 없음' }}</td><td>Code {{ group.code }}</td><td><button class="qal-expand" type="button" :aria-expanded="opened.has(group.id)" @click="toggle(group)">Batch {{ group.batch }}</button></td><td><span class="status" :class="statusTone(group.status)">{{ group.status }}</span></td><td>{{ changed(group.updatedAt) }}</td><td><button class="btn small" type="button" :aria-label="'Batch ' + group.batch + ' 보고서 ' + (opened.has(group.id) ? '접기' : '펼치기')" :aria-expanded="opened.has(group.id)" @click="toggle(group)">{{ opened.has(group.id) ? '접기' : '펼치기' }}</button></td></tr>
            <tr v-if="opened.has(group.id)" class="qal-detail"><td colspan="6"><table class="qal-docs"><thead><tr><th scope="col">문서번호</th><th scope="col">보고서 종류</th><th scope="col">상태</th><th scope="col">열람</th></tr></thead><tbody><tr v-for="document in group.documents" :key="document.id"><td>{{ document.docNo || '기록 없음' }}</td><td>{{ document.label }}</td><td>{{ document.status }}</td><td><RouterLink class="btn small" :to="target(document, group)">{{ document.current && !document.completed ? (document.updatedAt ? '이어쓰기' : '작성하기') : '보기' }}</RouterLink></td></tr></tbody></table></td></tr>
          </template>
          <tr v-if="!rows.length"><td colspan="6" class="qal-empty" role="status">{{ data.length ? '조건에 맞는 보고서가 없습니다.' : '보관된 보고서가 없습니다.' }}</td></tr>
        </tbody></table></div><p class="qal-count">전체 {{ data.length }}건 중 {{ rows.length }}건</p></section>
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
.qal-expand { padding: 0; background: transparent; border: 0; color: inherit; font: inherit; font-weight: 600; }
.qal-detail > td { padding: 0 var(--space-16) var(--space-16); }
.qal-docs { width: 100%; border-collapse: collapse; text-align: left; background: var(--surface-sub); border: 1px solid var(--border-line); }
.qal-docs th, .qal-docs td { padding: var(--space-8) var(--space-12); }
.qal-count { margin: 0; padding: var(--space-8) var(--space-20); font-size: var(--font-12); color: var(--text-secondary); }
.qal-table .qal-empty { padding: var(--space-24); text-align: center; color: var(--text-secondary); }
.qal-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
@media (max-width: 900px) { .qal-cards { grid-template-columns: 1fr; } }
</style>
