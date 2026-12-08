<script setup>
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { api, useLoad } from '../api'
import TopBar from '../components/TopBar.vue'
import Sk from '../components/Sk.vue'
import LoadFail from '../components/LoadFail.vue'
import { toast } from '../toast'
import { statusTone, STATUSES } from '../status'
import { flow } from '../flow'

// 보고서 관리: 배치마다 한 줄, 펼치면 그 배치의 보고서들이 나온다.
const router = useRouter()
const { data, loading, error, reload } = useLoad(api.reportList)
// 이 화면을 연 채로 분석이 끝나거나 처음으로 되돌리면 목록을 다시 받는다
watch(() => [flow.confirmed, flow.analysed, flow.sent], reload)

const KINDS = ['발생', 'RCA', 'CAPA', '완료']

// 보고서 줄을 배치 하나로 묶는다. 배치의 진행 상태는 아직 끝나지 않은 마지막 보고서의 상태다.
const groups = computed(() => {
  if (!data.value) return []
  const by = new Map()
  for (const r of data.value.rows) {
    if (!by.has(r.batch)) by.set(r.batch, [])
    by.get(r.batch).push(r)
  }
  return [...by.entries()].map(([batch, docs]) => {
    docs.sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind))
    const cur = docs.findLast((d) => d.status !== '완료') ?? docs[docs.length - 1]
    return { batch, docs, type: cur.type, code: cur.code, status: cur.status, tone: statusTone(cur.status), owner: cur.owner, changed: docs.map((d) => d.changed).sort().pop() }
  })
})
const isMine = (g) => g.owner === data.value?.me

// 거르기: 여러 개를 고르고 "적용"을 눌러야 바뀐다
const todo = ref(false)
const picked = ref('') // 눌러서 켠 요약 칸의 key
const applied = reactive({ type: [], code: [], status: [] })
const draft = ref([])
const openMenu = ref('')
const query = ref('')
const selects = computed(() => [
  { key: 'type', label: '사건 유형', options: ['수율 일탈', '이상 추세'], cols: 1 },
  { key: 'code', label: '제품', options: (data.value?.products ?? []).map((c) => `Code ${c}`), cols: 3 },
  { key: 'status', label: '상태', options: STATUSES, cols: 3 },
])
// "전체"는 고른 것을 다 푼다. 이미 전체일 때 눌러도 표시가 꺼지지 않게 되돌린다
function pickAll(e) {
  draft.value = []
  e.target.checked = true
}
function toggleMenu(key) {
  openMenu.value = openMenu.value === key ? '' : key
  draft.value = [...applied[key]]
}
function apply(key, list) {
  applied[key] = [...list]
  if (key === 'status') picked.value = '' // 상태를 손으로 고르면 요약 칸은 꺼진다(남의 줄도 보인다)
  closeMenu()
}
// 창을 닫으면 그 안의 단추가 사라진다. 초점이 창 안에 있었으면 창을 연 단추로 돌려 준다
const picks = ref(null)
async function closeMenu() {
  const key = openMenu.value
  if (!key) return
  const inside = picks.value?.querySelector('.rpl-menu')?.contains(document.activeElement)
  openMenu.value = ''
  await nextTick()
  if (inside) picks.value?.querySelector(`[data-pick='${key}']`)?.focus()
}

// 위 요약 칸: 내가 처리할 단계. 누르면 그 단계만 남긴다.
const CARDS = [
  { key: 'inc', label: '발생보고서 확인', statuses: ['발생보고서 확인 중'], icon: 'M7 3h7l4 4v14H7zM14 3v4h4M10 14h5M12.5 11.5v5' },
  { key: 'rca', label: 'RCA 보고서 작성', statuses: ['RCA 진행 중', 'RCA 보고서 검토 중', '보완 필요', '수정 중', '재검토 중'], icon: 'M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 0 0 0-13zM15.5 15.5L21 21' },
]
const cards = computed(() =>
  CARDS.map((c) => ({
    ...c,
    count: groups.value.filter((g) => isMine(g) && c.statuses.includes(g.status)).length,
    on: picked.value === c.key,
  })),
)
// 요약 칸을 누르면 건수와 같은 조건(내 것, 그 상태)으로 줄을 거른다. 보낸 뒤의 조사 보고서는 상태는 같아도 담당자가 품질 담당자라 빠진다
function pickCard(c) {
  applied.status = c.on ? [] : [...c.statuses]
  picked.value = c.on ? '' : c.key
}

const columns = [
  { key: 'type', label: '사건 유형' },
  { key: 'code', label: '제품' },
  { key: 'batch', label: '배치' },
  { key: 'status', label: '진행 상태' },
  { key: 'owner', label: '담당자' },
  { key: 'changed', label: '최근 갱신' },
]
const sort = reactive({ key: 'changed', dir: -1 })
function sortBy(key) {
  if (sort.key === key) sort.dir = -sort.dir
  else Object.assign(sort, { key, dir: key === 'changed' ? -1 : 1 })
}
const cmp = (a, b) => (typeof a[sort.key] === 'number' ? a[sort.key] - b[sort.key] : String(a[sort.key]).localeCompare(String(b[sort.key]), 'ko')) * sort.dir

const rows = computed(() => {
  const q = query.value.trim().toLowerCase()
  return groups.value
    .filter(
      (g) =>
        (!todo.value || (isMine(g) && g.status !== '완료')) &&
        (!picked.value || isMine(g)) &&
        (!applied.type.length || applied.type.includes(g.type)) &&
        (!applied.code.length || applied.code.includes(`Code ${g.code}`)) &&
        (!applied.status.length || applied.status.includes(g.status)) &&
        (!q || String(g.batch).includes(q) || g.docs.some((d) => d.id.toLowerCase().includes(q))),
    )
    .sort(cmp)
})

// 펼친 배치. 처음에는 아무것도 펼치지 않는다.
const opened = reactive(new Set())
const toggle = (batch) => (opened.has(batch) ? opened.delete(batch) : opened.add(batch))

// 화면이 있는 보고서는 열고, 없는 보고서는 까닭을 알린다
function openDoc(d) {
  if (d.to) router.push(d.to)
  else toast.show('ok', d.note ?? (d.status === '완료' ? `${d.id}: 끝난 보고서라 목록에서만 볼 수 있습니다` : `${d.id}: ${d.owner}가 처리하고 있습니다`))
}
</script>

<template>
  <TopBar :crumbs="[{ label: '보고서 관리' }]" />
  <div class="body" @click="closeMenu" @keydown.esc="closeMenu">
    <LoadFail v-if="error" @retry="reload" />
    <template v-else>
      <div v-if="loading" class="rpl-cards" aria-hidden="true">
        <div v-for="c in CARDS" :key="c.key" class="card rpl-sum"><Sk w="52px" h="52px" /><span class="rpl-txt"><Sk w="110px" h="18px" /><Sk w="48px" h="30px" /></span></div>
      </div>
      <div v-else class="rpl-cards">
        <button v-for="c in cards" :key="c.key" type="button" class="card rpl-sum" :class="{ on: c.on }" :aria-pressed="c.on" @click="pickCard(c)">
          <span class="rpl-ico"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="c.icon" /></svg></span>
          <span class="rpl-txt">
            <b>{{ c.label }}</b>
            <strong class="num">{{ c.count }}건</strong>
          </span>
        </button>
      </div>

      <div v-if="loading" class="rpl-filters" aria-hidden="true"><Sk w="86px" h="40px" /><Sk v-for="i in 3" :key="i" w="96px" h="40px" /><Sk class="rpl-search-sk" w="300px" h="40px" /></div>
      <div v-else ref="picks" class="rpl-filters">
        <button type="button" class="rpl-pill" :class="{ on: todo }" :aria-pressed="todo" @click="todo = !todo">처리 필요</button>
        <div v-for="s in selects" :key="s.key" class="rpl-pick">
          <button type="button" class="rpl-pill" :class="{ set: applied[s.key].length }" :data-pick="s.key" :aria-expanded="openMenu === s.key" @click.stop="toggleMenu(s.key)">
            {{ s.label }}<b v-if="applied[s.key].length" class="num">{{ applied[s.key].length }}개</b>
            <svg width="10" height="6" viewBox="0 0 10 6" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M1 1l4 4 4-4" /></svg>
          </button>
          <fieldset v-if="openMenu === s.key" class="rpl-menu" @click.stop>
            <legend>{{ s.label }}</legend>
            <label class="rpl-all"><input type="checkbox" :checked="!draft.length" @change="pickAll" />전체</label>
            <div class="rpl-opts" :style="{ '--cols': s.cols }">
              <label v-for="o in s.options" :key="o"><input v-model="draft" type="checkbox" :value="o" />{{ o }}</label>
            </div>
            <div class="rpl-acts">
              <button type="button" class="btn" @click="apply(s.key, [])">초기화</button>
              <button type="button" class="btn rpl-apply" @click="apply(s.key, draft)">적용</button>
            </div>
          </fieldset>
        </div>
        <label class="rpl-search">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M10.5 4a6.5 6.5 0 1 0 0 13a6.5 6.5 0 0 0 0-13zM15.5 15.5L21 21" /></svg>
          <input v-model="query" type="search" placeholder="문서번호, 배치번호 검색" aria-label="문서번호, 배치번호 검색" />
        </label>
      </div>

      <div class="card rpl-list">
        <div class="rpl-scroll">
          <table class="rpl-table">
            <thead v-if="loading" aria-hidden="true"><tr><th v-for="j in 7" :key="j"><Sk :w="j === 7 ? '10px' : '56px'" h="12px" /></th></tr></thead>
            <thead v-else>
              <tr>
                <th v-for="c in columns" :key="c.key" scope="col" :aria-sort="sort.key === c.key ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'">
                  <button type="button" class="rpl-th" @click="sortBy(c.key)">{{ c.label }}
                    <svg v-if="sort.key === c.key" width="9" height="11" viewBox="0 0 9 11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="sort.dir < 0 ? 'M4.5 1v9M1 6.5l3.5 3.5L8 6.5' : 'M4.5 10V1M1 4.5L4.5 1 8 4.5'" /></svg>
                    <svg v-else class="rpl-idle" width="8" height="11" viewBox="0 0 8 11" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 4l3-3 3 3M1 7l3 3 3-3" /></svg>
                  </button>
                </th>
                <th scope="col"><span class="rpl-hide">펼치기</span></th>
              </tr>
            </thead>
            <tbody v-if="loading" aria-hidden="true">
              <tr v-for="i in 2" :key="i"><td v-for="j in 7" :key="j"><Sk :w="j === 7 ? '10px' : '72px'" /></td></tr>
            </tbody>
            <tbody v-else>
              <template v-for="g in rows" :key="g.batch">
                <!-- 줄은 마우스로 누르고, 키보드는 첫 칸의 단추로 펼친다 -->
                <tr class="rpl-row" :class="{ open: opened.has(g.batch) }" @click="toggle(g.batch)">
                  <td>
                    <button type="button" class="rpl-go" :aria-expanded="opened.has(g.batch)" @click.stop="toggle(g.batch)">
                      <i class="rpl-dia" :class="{ hot: g.type === '수율 일탈' }" aria-hidden="true"></i>{{ g.type }}<span class="rpl-hide">, Batch {{ g.batch }} 보고서</span>
                    </button>
                  </td>
                  <td>Code {{ g.code }}</td>
                  <td class="num"><b>{{ g.batch }}</b></td>
                  <td><span class="status" :class="g.tone">{{ g.status }}</span></td>
                  <td>{{ g.owner }}</td>
                  <td class="num">{{ g.changed }}</td>
                  <td><svg class="rpl-chev" width="14" height="8" viewBox="0 0 14 8" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M1 1l6 6 6-6" /></svg></td>
                </tr>
                <tr v-if="opened.has(g.batch)" class="rpl-sub">
                  <td colspan="7">
                    <table class="rpl-docs">
                      <thead>
                        <tr><th scope="col">문서번호</th><th scope="col">보고서 종류</th><th scope="col">최근 변경일</th><th scope="col"><span class="rpl-hide">열기</span></th></tr>
                      </thead>
                      <tbody>
                        <tr v-for="d in g.docs" :key="d.id" class="rpl-row" @click="openDoc(d)">
                          <td>
                            <RouterLink v-if="d.to" class="rpl-go num" :to="d.to" @click.stop>{{ d.id }}</RouterLink>
                            <button v-else type="button" class="rpl-go num" @click.stop="openDoc(d)">{{ d.id }}</button>
                          </td>
                          <td>{{ d.kindLabel }} <RouterLink v-if="d.qaTo" class="rpl-qa" :to="d.qaTo" @click.stop>품질 담당자 제출본 보기</RouterLink></td>
                          <td class="num">{{ d.changed }}</td>
                          <td><svg v-if="d.to" width="8" height="14" viewBox="0 0 8 14" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M1 1l6 6-6 6" /></svg></td>
                        </tr>
                      </tbody>
                    </table>
                  </td>
                </tr>
              </template>
              <tr v-if="!rows.length"><td colspan="7" class="rpl-empty">조건에 맞는 배치가 없습니다</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.rpl-qa { margin-left: var(--space-12); color: var(--action-primary); text-decoration: underline; text-underline-offset: 3px; }
.rpl-hide { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.rpl-cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.rpl-sum { display: flex; align-items: center; gap: 20px; padding: 22px 28px; border: 0; font: inherit; color: var(--ink); text-align: left; }
button.rpl-sum { cursor: pointer; }
button.rpl-sum.on { box-shadow: inset 0 0 0 2px #1b64da; }
button.rpl-sum:focus-visible { outline: 2px solid rgba(49, 130, 246, 0.55); outline-offset: 2px; }
.rpl-ico { flex: none; display: grid; place-items: center; width: 52px; height: 52px; border-radius: 12px; background: var(--soft); }
.rpl-txt { display: grid; gap: 4px; min-width: 0; }
.rpl-txt b { font-size: 17px; font-weight: 700; }
.rpl-txt strong { font-size: 30px; font-weight: 700; line-height: 1.15; }

.rpl-filters { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.rpl-filters :deep(.sk) { border-radius: 12px; }
.rpl-search-sk { margin-left: auto; }
.rpl-pill { display: inline-flex; align-items: center; gap: 10px; height: 40px; padding: 0 16px; border: 1px solid var(--line); border-radius: 12px; background: #fff; font: inherit; font-size: 16px; color: var(--ink); cursor: pointer; }
.rpl-pill:hover { background: var(--soft); }
.rpl-pill:focus-visible { outline: 2px solid rgba(49, 130, 246, 0.55); outline-offset: 2px; }
.rpl-pill.on { border-color: #1b64da; background: #1b64da; color: #fff; font-weight: 500; }
.rpl-pill.set { border-color: #1b64da; font-weight: 500; }
.rpl-pill b { color: #1b64da; font-weight: 700; }
.rpl-pick { position: relative; }
.rpl-menu { position: absolute; z-index: 5; top: 48px; left: 0; margin: 0; padding: 16px 18px; border: 1px solid var(--line); border-radius: 14px; background: #fff; box-shadow: var(--float); animation: rpl-drop 0.16s ease both; }
@keyframes rpl-drop { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
.rpl-menu legend { float: left; width: 100%; margin: 0 0 10px; padding: 0; font-weight: 700; }
.rpl-menu label { clear: both; display: flex; align-items: center; gap: 10px; font-size: 15px; white-space: nowrap; cursor: pointer; }
.rpl-menu input { width: 16px; height: 16px; margin: 0; accent-color: #1b64da; }
.rpl-all { padding-bottom: 12px; border-bottom: 1px solid var(--line); }
.rpl-opts { display: grid; grid-template-columns: repeat(var(--cols), auto); gap: 12px 24px; padding: 14px 0; border-bottom: 1px solid var(--line); }
.rpl-acts { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; min-width: 220px; padding-top: 14px; }
.btn.rpl-apply { background: #1b64da; color: #fff; }
.btn.rpl-apply:hover { background: #1957c2; }
.rpl-search { display: inline-flex; align-items: center; gap: 10px; width: 300px; max-width: 100%; height: 40px; margin-left: auto; padding: 0 16px; border: 1px solid var(--line); border-radius: 12px; background: #fff; color: var(--text-secondary); }
.rpl-search input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; font: inherit; color: var(--ink); }
.rpl-search input::placeholder { color: var(--text-secondary); }
.rpl-search:focus-within { outline: 2px solid rgba(49, 130, 246, 0.55); outline-offset: 1px; }

.rpl-list { padding: 8px 0; }
.rpl-scroll { overflow-x: auto; }
.rpl-list table { width: 100%; border-collapse: collapse; }
.rpl-table { min-width: 860px; }
.rpl-list th { padding: 8px 12px; font-size: 15px; font-weight: 500; color: var(--text-sub-strong); text-align: left; }
.rpl-th { display: inline-flex; align-items: center; gap: 8px; padding: 6px 0; border: 0; background: none; font: inherit; color: inherit; cursor: pointer; }
.rpl-th:focus-visible, .rpl-go:focus-visible { outline: 2px solid rgba(49, 130, 246, 0.55); outline-offset: 2px; border-radius: 6px; }
.rpl-idle { color: var(--text-secondary); }
.rpl-list th:first-child, .rpl-list td:first-child { padding-left: 28px; }
.rpl-list td { padding: 15px 12px; border-top: 1px solid var(--line); white-space: nowrap; }
.rpl-list td:last-child { width: 40px; padding-right: 24px; color: var(--text-secondary); text-align: right; }
.rpl-list td b { font-weight: 700; }
.rpl-row { cursor: pointer; }
.rpl-row:hover { background: var(--soft); }
.rpl-go { display: inline-flex; align-items: center; gap: 10px; padding: 0; border: 0; background: none; font: inherit; font-weight: 600; color: var(--ink); text-decoration: none; cursor: pointer; }
.rpl-chev { transition: transform 0.18s ease; }
.rpl-row.open .rpl-chev { transform: rotate(180deg); }
.rpl-dia { width: 8px; height: 8px; transform: rotate(45deg); background: var(--accent); }
.rpl-dia.hot { background: var(--danger); }

/* 펼친 배치의 보고서 줄 */
.rpl-list .rpl-sub > td { width: auto; padding: 0 16px 14px; border-top: 0; color: inherit; text-align: left; }
.rpl-docs { border-radius: 12px; background: var(--soft); overflow: hidden; }
.rpl-docs th { padding: 10px 12px 4px; }
.rpl-docs td { padding: 11px 12px; }
.rpl-docs .rpl-row:hover { background: rgba(2, 32, 71, 0.06); }
.rpl-list .rpl-empty { padding: 48px 12px; color: var(--text-secondary); text-align: center; }
@media (max-width: 900px) {
  .rpl-cards { grid-template-columns: 1fr; }
  .rpl-search { width: 100%; margin-left: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .rpl-menu { animation: none; }
  .rpl-chev { transition: none; }
}
</style>
