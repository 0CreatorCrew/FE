<script setup>
import { computed, ref } from 'vue'
import { api, useLoad } from '../api'
import { submissionPath } from '../submissions'
import TopBar from '../components/TopBar.vue'
import Sk from '../components/Sk.vue'
import LoadFail from '../components/LoadFail.vue'
import { reviewLabel } from '../reviews'
const { data, loading, error, reload } = useLoad(api.qaSubmissions)
const query = ref('')
const rows = computed(() => {
  const q = query.value.trim().toLowerCase()
  return (data.value ?? []).filter((s) => [s.report.docNo, s.report.code, s.report.batch].some((v) => String(v).toLowerCase().includes(q)))
})
</script>

<template>
  <TopBar :crumbs="[{ label: '보고서 관리' }]" />
  <div class="body">
    <LoadFail v-if="error" @retry="reload" />
    <section v-else class="card qal-card">
      <h2>RCA 검토 요청</h2>
      <label class="qal-search">검토 요청 검색<input v-model="query" type="search" placeholder="문서번호, 제품, 배치 검색" /></label>
      <div v-if="loading" class="qal-loading" aria-label="제출본 불러오는 중"><Sk v-for="i in 3" :key="i" h="40px" /></div>
      <p v-else-if="!data.length" role="status">제출된 RCA 검토 요청이 없습니다.</p>
      <p v-else-if="!rows.length" role="status">조건에 맞는 검토 요청이 없습니다.</p>
      <div v-else class="qal-scroll">
        <table class="qal-table">
          <thead><tr><th scope="col">제품</th><th scope="col">배치</th><th scope="col">문서번호</th><th scope="col">상태</th></tr></thead>
          <tbody><tr v-for="s in rows" :key="s.id"><td>Code {{ s.report.code }}</td><td>Batch {{ s.report.batch }}</td><td><RouterLink :to="submissionPath(s)">{{ s.report.docNo }}</RouterLink></td><td>{{ reviewLabel(s.review) }}</td></tr></tbody>
        </table>
      </div>
    </section>
  </div>
</template>

<style scoped>
.qal-card { padding: var(--space-24); display: grid; gap: var(--space-20); }
.qal-card h2 { font-size: var(--font-20); }
.qal-card p { color: var(--text-sub-strong); }
.qal-search { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-12); font-size: var(--font-14); color: var(--text-sub-strong); }
.qal-search input { padding: var(--space-8) var(--space-12); border: 1px solid var(--border-control); border-radius: var(--radius-10); font: inherit; color: var(--text-primary); background: var(--surface-card); }
.qal-loading { display: grid; gap: var(--space-12); }
.qal-scroll { overflow-x: auto; }
.qal-table { width: 100%; border-collapse: collapse; text-align: left; }
.qal-table th, .qal-table td { padding: var(--space-16); border-bottom: 1px solid var(--border-line); white-space: nowrap; }
.qal-table th { color: var(--text-secondary); font-size: var(--font-14); }
.qal-table a { color: var(--action-primary); text-decoration: underline; text-underline-offset: 3px; }
</style>
