<script setup>
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api, useLoad } from '../api'
import ChartSk from '../components/ChartSk.vue'
import LoadFail from '../components/LoadFail.vue'
import TopBar from '../components/TopBar.vue'
import BatchCase from '../components/BatchCase.vue'
import SimilarPick from '../components/SimilarPick.vue'
import { flow } from '../flow'
import { toast } from '../toast'
import Sk from '../components/Sk.vue'
import { nowMs } from '../clock'

const { data, loading, error, reload } = useLoad(api.monitoring)
// 처음 보이는 제품은 자료의 첫 제품이다. 주소에 배치나 제품이 있으면 그쪽을 따른다
const code = ref('')
watch(data, (d) => { if (d && !d.products[code.value]) code.value = Object.keys(d.products)[0] })
const open = ref(null) // 펼친 배치 번호
const hover = ref(null) // 올려 둔 배치 번호

const product = computed(() => data.value?.products[code.value])
const limit = computed(() => product.value?.limit ?? null)
const runs = computed(() => {
  const list = product.value?.runs ?? []
  const hot = (r) => r.batches.some((b) => b.yield != null && b.yield < product.value.limit && data.value.activeDeviations.includes(b.no))
  return [...list].sort((a, b) => hot(b) - hot(a))
})
const codes = computed(() => Object.keys(data.value?.products ?? {}))
// 화면은 둘로 나뉜다. 실시간: 아직 끝나지 않은 연속 생산. 과거 이력: 다 끝난 연속 생산을 날짜로 찾아본다.
const isLive = (r) => r.batches.some((b) => b.state !== 'done')
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const today = computed(() => iso(new Date(nowMs.value)))
const span = ref(3) // 3, 6, 12달. 0은 전체, null은 날짜를 직접 고른 것
const from = ref(''), to = ref('')
function setSpan(m) {
  span.value = m; to.value = today.value
  if (m) { const d = new Date(nowMs.value); d.setMonth(d.getMonth() - m); from.value = iso(d) }
  else from.value = Object.values(data.value?.products ?? {}).flatMap((q) => q.runs.map((r) => r.batches[0].start.slice(0, 10))).sort()[0] ?? ''
}
setSpan(3)
const liveRuns = computed(() => runs.value.filter(isLive))
const pastRuns = computed(() => runs.value.filter((r) => !isLive(r) && r.batches[0].start.slice(0, 10) <= to.value && r.batches[r.batches.length - 1].end.slice(0, 10) >= from.value))
const pastStat = computed(() => { const b = pastRuns.value.flatMap((r) => r.batches); return { n: b.length, low: b.filter((v) => v.yield < limit.value).length } })
// 달 보기: 대시보드에서 제품의 한 달을 누르고 들어왔을 때. 그 달에 걸친 연속 생산만 카드 하나에 모아 한 화면에 보여 준다
const month = ref('')
const monthRuns = computed(() => runs.value.filter((r) => r.batches[0].start.slice(0, 10) <= to.value && (isLive(r) ? today.value : r.batches[r.batches.length - 1].end.slice(0, 10)) >= from.value)
  .sort((a, b) => a.batches[0].start.localeCompare(b.batches[0].start)))
// 숫자는 대시보드와 같은 기준으로 센다: 그 달에 타정을 마친 배치만
const inMonth = (b) => b.state !== 'done' || b.end.startsWith(month.value)
const monthStat = computed(() => { const b = monthRuns.value.flatMap((r) => r.batches).filter((v) => v.state === 'done' && inMonth(v)); return { n: b.length, low: b.filter((v) => v.yield < limit.value).length } })
function setMonth(m) {
  month.value = m; span.value = null; open.value = null; picked.value = null
  const [y, mo] = m.split('-').map(Number), last = iso(new Date(y, mo, 0))
  from.value = m + '-01'; to.value = last < today.value ? last : today.value
}
// 달 보기에서 나온다. 주소의 달도 같이 지워서 새로 고쳐도 돌아가지 않게 한다
function leaveMonth() {
  month.value = ''; setSpan(3)
  if (route.query.month) router.replace({ query: { ...route.query, month: undefined, code: undefined } })
}
const sections = computed(() => (month.value ? [{ kind: 'month', runs: monthRuns.value }] : route.path.endsWith('/history') ? [{ kind: 'past', runs: pastRuns.value }] : [{ kind: 'live', runs: liveRuns.value }]).map((q) => ({ ...q, has: q.runs.some((r) => r.batches.some((b) => b.no === pickNo.value)) })))
const batchesOf = (c) => (data.value?.products[c]?.runs ?? []).flatMap((r) => r.batches)
const hm = (m) => (m >= 60 ? `${Math.floor(m / 60)}시간 ${Math.round(m % 60)}분` : `${Math.max(1, Math.round(m))}분`)
// 공정 띠에 보일 배치: 지금 고른 배치
const bandBatch = computed(() => {
  if (!data.value || !pickedNo.value) return null
  const b = batchesOf(code.value).find((v) => v.no === pickedNo.value)
  return b ? { ...b, code: code.value } : null
})
// 타정만 값이 있다. 앞 공정은 지났다는 것만, 뒤 공정은 아직이라는 것만 적는다(레크에 타정 기록만 있다).
const bandSteps = computed(() => {
  const b = bandBatch.value
  if (!b) return []
  const lim = data.value.products[b.code].limit
  if (b.state === 'planned') return ['칭량', '혼합', '타정', '코팅', '포장'].map((name) => ({ name, tone: 'wait', note: '예정' }))
  if (b.state === 'running') {
    const el = Math.max(0, (nowMs.value - new Date(b.start.replace(' ', 'T')).getTime()) / 60000)
    return [
      { name: '칭량', tone: 'done' }, { name: '혼합', tone: 'done' },
      { name: '타정', tone: 'going', value: hm(el) + '째', note: '타정 중' },
      { name: '코팅', tone: 'wait' }, { name: '포장', tone: 'wait' },
    ]
  }
  const hot = data.value.activeDeviations.includes(b.no) && b.yield < lim
  const low = b.yield < lim
  // 레크에는 타정 기록과 최종 배치 수율만 있다. 코팅과 포장이 언제 끝났는지는 없어서, 타정이 끝난 지 사흘이 넘으면 끝난 것으로 본다(가정)
  const finished = nowMs.value - new Date(b.end.replace(' ', 'T')).getTime() > 3 * 86400000
  return [
    { name: '칭량', tone: 'done' },
    { name: '혼합', tone: 'done' },
    { name: '타정', tone: hot ? 'alert' : low ? 'low' : 'done', value: fx(b.yield) + ' %', note: hot ? '하한 아래' : low ? '하한 아래, 종결' : '' },
    ...(finished
      ? [{ name: '코팅', tone: 'done' }, { name: '포장', tone: 'done' }]
      : [{ name: '코팅', tone: 'wait', note: hot ? '보류' : '' }, { name: '포장', tone: 'wait' }]),
  ]
})
// 타정 중이거나 예정인 배치를 골랐을 때 아래에 보일 짧은 안내
const pendingInfo = computed(() => {
  // 직접 고른 배치일 때만 보인다. 처음에 기본으로 잡힌 배치로는 안내를 띄우지 않는다
  const b = picked.value ? bandBatch.value : null
  if (!b || b.state === 'done') return null
  const run = runs.value.find((r) => r.batches.some((v) => v.no === b.no))
  if (b.state === 'running') {
    const start = new Date(b.start.replace(' ', 'T')).getTime(), el = (nowMs.value - start) / 60000
    return { run, no: b.no, title: `Batch ${b.no}, 타정 ${hm(el)}째`, text: '끝나면 수율이 나옵니다' }
  }
  return { run, no: b.no, title: `Batch ${b.no}, 예정`, text: '' }
})
// 지금 보기에서 배치를 누르면 추이 보기로 넘어가 그 배치가 펼쳐진다
const chartCard = ref(null)
const fx = (v, d = 3) => Number(v).toFixed(d)

// 세로 눈금: 그 제품에서 보이는 가장 낮은 수율부터 가장 높은 수율까지
const CELL = 104, TOP = 22, PLOT = 84, H = 184
const domain = computed(() => {
  const ys = (month.value ? monthRuns.value : [...liveRuns.value, ...pastRuns.value]).flatMap((r) => r.batches.map((b) => b.yield)).filter((v) => v != null)
  ys.push(limit.value)
  return { lo: Math.min(...ys) - 0.35, hi: Math.max(...ys) + 0.25 }
})
const y = (v) => TOP + ((domain.value.hi - v) / (domain.value.hi - domain.value.lo)) * PLOT
// 칸 너비는 화면 너비에 맞춘다. 넓으면 오른쪽 끝까지 펴고, 좁으면 76까지 줄인다.
const plotW = ref(0)
const cw = (r) => (plotW.value ? Math.max(76, Math.min(240, Math.floor(plotW.value / r.batches.length))) : CELL)
const x = (i, r) => (i + 0.5) * cw(r)
const below = (b) => b.yield != null && b.yield < limit.value
const active = (b) => below(b) && data.value.activeDeviations.includes(b.no)
const summary = (r) => {
  const done = r.batches.filter((b) => b.state === 'done')
  return { low: done.filter(below).length, done: done.length, total: r.batches.length, active: done.some(active), running: r.batches.find((b) => b.state === 'running') }
}
const points = (r) => r.batches.map((b, i) => (b.yield == null ? null : `${x(i, r)},${y(b.yield)}`)).filter(Boolean).join(' ')
const tipState = (b) => (b.state === 'running' ? '현재 공정' : b.state === 'planned' ? '예정' : active(b) ? '조치 필요' : below(b) ? '종결' : '정상')
const tipTone = (b) => (b.state === 'running' ? 'run' : b.state === 'planned' ? 'plan' : below(b) ? 'bad' : 'good')
const gap = (b) => Math.abs(b.yield - limit.value).toFixed(3)
// 묶음이 언제부터 언제까지였는지. 아직 돌고 있으면 끝을 "진행 중"으로 적는다.
function period(r) {
  const fmt = (t) => t.slice(0, 10).replace(/-/g, '.')
  const started = r.batches.filter((b) => b.state !== 'planned')
  const done = r.batches.filter((b) => b.state === 'done')
  if (!started.length) return ''
  const a = fmt(started[0].start)
  if (done.length < r.batches.length) return `${a} ~ 진행 중`
  const z = fmt(done[done.length - 1].end)
  return a === z ? a : `${a} ~ ${a.slice(0, 4) === z.slice(0, 4) ? z.slice(5) : z}`
}

onBeforeUnmount(() => { ro?.disconnect() })
let ro
function measurePlot() {
  const el = [...(chartCard.value?.querySelectorAll('.plot') || [])].find((e) => e.offsetWidth > 0)
  if (el) plotW.value = el.clientWidth - 84
}
watch(() => chartCard.value, (el) => {
  ro?.disconnect()
  if (!el) return
  ro = new ResizeObserver(measurePlot); ro.observe(el); nextTick(measurePlot)
}, { flush: 'post' })
const picked = ref(null)
// 달 보기에서 배치를 고르지 않았을 때는 묶음 줄들을 한 화면 높이에 맞춰 줄인다
const fitScale = ref(1)
async function fitPage() {
  fitScale.value = 1
  if (!month.value) return
  await nextTick()
  const el = chartCard.value?.querySelector('.runs')
  if (!el) return
  const room = window.innerHeight - el.getBoundingClientRect().top - window.scrollY - 112
  fitScale.value = Math.max(0.55, Math.min(1, room / el.scrollHeight))
}
watch([month, code, data], fitPage, { flush: 'post' })
// 지금 아래 카드에 나와 있는 배치. 고르면 위에는 그 묶음 줄만 남겨서 두 카드가 한 화면에 보이게 한다
const pickNo = computed(() => (detail.value ? detail.value.no : pendingInfo.value ? picked.value : null))
// 처음 고르는 배치: 맨 위 연속 생산에서 조치할 배치, 없으면 타정 중인 배치, 없으면 마지막으로 끝난 배치
const pickedNo = computed(() => {
  if (picked.value) return picked.value
  const top = liveRuns.value[0] ?? runs.value[0]
  if (!top) return null
  const done = top.batches.filter((b) => b.state === 'done')
  return (done.find(active) ?? top.batches.find((b) => b.state === 'running') ?? done[done.length - 1] ?? top.batches[0]).no
})
// 배치를 누르면 위의 공정 띠가 그 배치의 것으로 바뀐다. 끝난 배치는 아래에 상세도 펼쳐진다
// 고른 배치가 든 연속 생산 줄을 위로 끌어올려 잘 보이게 한다(위에 붙은 공정 띠 바로 아래에 온다)
// 배치를 고르면 아래의 "고른 배치" 카드가 보이게 부드럽게 내린다
async function focusRun() {
  await nextTick()
  const sec = sections.value.find((q) => q.has)
  if (!sec || sec.kind !== 'past') window.scrollTo({ top: 0, behavior: 'smooth' })
  else document.querySelector('[data-sec="past"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
function toggle(b) {
  picked.value = b.no
  if (b.state === 'done') open.value = open.value === b.no ? null : b.no
  else open.value = null
  if (open.value || b.state !== 'done') focusRun()
  // 주소에 남은 배치 번호가 지금 고른 배치와 다르면 지운다. 남겨 두면 알림에서 그 주소로 다시 올 때 카드가 안 바뀐다
  if (route.query.batch && Number(route.query.batch) !== b.no) router.replace({ query: { ...route.query, batch: undefined } })
}
function pick(c) { code.value = c; open.value = null; picked.value = null }
// 묶음을 누르면 그 묶음에서 먼저 봐야 할 배치를 연다: 조치할 일탈, 없으면 하한 아래, 없으면 마지막으로 끝난 배치
function openRun(r) {
  const done = r.batches.filter((b) => b.state === 'done')
  const target = done.find(active) ?? done.find(below) ?? done[done.length - 1]
  if (!target) return
  open.value = r.batches.some((b) => b.no === open.value) ? null : target.no
  picked.value = target.no
  focusRun()
}

// 펼친 배치의 내용. 모든 값이 자료에서 나온다.
const detail = computed(() => {
  if (!open.value || !product.value) return null
  const b = runs.value.flatMap((r) => r.batches).find((v) => v.no === open.value)
  if (!b) return null
  const kind = active(b) ? 'active' : below(b) ? 'closed' : 'ok'
  return {
    ...b, kind, verdict: { active: '수율 일탈', closed: '수율 일탈, 종결', ok: '정상' }[kind],
  }
})

// 배치 카드가 열려 있는 동안에는 그 배치가 든 연속 생산만 남긴다. 접으면 다시 다 보인다
const alone = (sec, r) => open.value == null || !sec.runs.some((q) => q.batches.some((b) => b.no === open.value)) || r.batches.some((b) => b.no === open.value)
// 발생 보고서를 승인한다. 승인 뒤에 이어지는 RCA 분석은 이 화면의 범위 밖이다
function approve(no) { flow.confirmed = true; toast.show('ok', `Batch ${no} 발생 보고서를 승인했습니다`) }
const route = useRoute()
const router = useRouter()
// 배치 카드 머리의 유사 사례 고르기에 쓰는 값. 배치 카드(BatchCase)가 받은 것을 올려 준다(호출은 한 번)
const batchCase = reactive({})
function openFromQuery() {
  if (!data.value) return
  const no = Number(route.query.batch)
  const m = /^\d{4}-\d{2}$/.test(route.query.month ?? '') ? route.query.month : ''
  if (!no) {
    // 배치가 없으면 달 보기는 주소를 따른다: 달이 있으면 들어가고, 없으면 나온다
    if (m) {
      if (data.value.products[route.query.code]) code.value = String(route.query.code)
      if (month.value !== m) setMonth(m)
    } else if (month.value) leaveMonth()
    return
  }
  const c = codes.value.find((k) => data.value.products[k].runs.some((r) => r.batches.some((b) => b.no === no)))
  if (!c) return
  if (month.value) leaveMonth()
  code.value = c
  // 그 배치가 든 연속 생산이 있는 탭으로 맞춘다(진행 중이면 수율 대시보드, 끝났으면 과거 이력)
  const want = liveRuns.value.some((r) => r.batches.some((b) => b.no === no)) ? '/monitoring' : '/monitoring/history'
  if (route.path !== want) return router.replace({ path: want, query: route.query })
  // 끝난 배치만 카드를 연다. 타정 중이거나 시작 전인 배치는 값이 없으므로 고르기만 한다
  const b = data.value.products[c].runs.flatMap((r) => r.batches).find((v) => v.no === no)
  picked.value = no; open.value = b.state === 'done' ? no : null
  if (![...liveRuns.value, ...pastRuns.value].some((r) => r.batches.some((b) => b.no === no))) setSpan(0)
  focusRun()
}
// 탭을 옮기면 펼친 카드를 비운 뒤 주소를 다시 읽는다. 주소에 배치가 있으면 그 카드가 다시 열린다
watch([data, () => route.path, () => route.query.batch, () => route.query.month, () => route.query.code], (now, old) => {
  if (old && now[1] !== old[1]) { open.value = null; picked.value = null }
  openFromQuery()
})
watch(open, (v) => { if (v == null && route.query.batch) router.replace({ query: { ...route.query, batch: undefined } }) })
// 주소에 배치가 없으면 조치할 배치를 처음부터 펼쳐 둔다
// 처음에는 아무 배치도 펼치지 않는다. 배치를 누르거나, 알림과 대시보드에서 배치 번호를 달고 들어왔을 때만 펼친다
</script>

<template>
  <TopBar>
    <template #middle>
      <nav class="pagetabs" aria-label="수율 대시보드 화면">
        <RouterLink to="/monitoring" :class="{ on: !route.path.endsWith('/history') }">수율 대시보드</RouterLink>
        <RouterLink to="/monitoring/history" :class="{ on: route.path.endsWith('/history') }">과거 이력 조회</RouterLink>
      </nav>
    </template>
  </TopBar>
  <div ref="chartCard" class="body" :class="{ fit: month && !pickNo }" :style="{ '--fit': fitScale }">
    <!-- 위: 실시간(아직 끝나지 않은 연속 생산). 아래: 과거 이력(날짜로 찾아본다). 제품은 위에서 고르면 둘 다 바뀐다 -->
    <template v-for="sec in sections" :key="sec.kind">
    <section class="card chartcard" :class="sec.kind" :data-sec="sec.kind" :style="{ order: sec.kind === 'past' ? 3 : 1 }">
      <!-- 제품 목록과 하한선도 서버에서 온다. 받기 전에는 머리 줄 전체가 스켈레톤이다 -->
      <header v-if="loading" class="chart-head" aria-hidden="true">
        <Sk w="64px" h="24px" />
        <span class="sk-tabs"><Sk v-for="i in 3" :key="i" w="76px" h="28px" /></span>
        <span class="legend"><Sk v-for="i in (sec.kind === 'live' ? 5 : 2)" :key="i" w="64px" h="14px" /></span>
      </header>
      <header v-else-if="sec.kind === 'month'" class="chart-head">
        <h2 class="num">{{ month.slice(0, 4) }}년 {{ Number(month.slice(5)) }}월</h2>
        <div class="tabs" role="tablist" aria-label="제품">
          <button v-for="c in codes" :key="c" type="button" role="tab" :aria-selected="code === c" class="tab" :class="{ on: code === c }" @click="pick(c)">Code {{ c }}</button>
        </div>
        <span v-if="!loading" class="pstat num"><b>{{ monthStat.n }}</b>배치<template v-if="monthStat.low">, 하한 아래 <b class="red">{{ monthStat.low }}</b></template></span>
        <span class="legend">
          <span><i class="lg act"></i>조치 필요</span>
          <span><i class="lg closed"></i>종결</span>
          <span><i class="lg ok"></i>정상</span>
          <span v-if="limit"><i class="lg dash"></i>하한선</span>
        </span>
        <button type="button" class="tab leave" @click="leaveMonth">전체 보기</button>
      </header>
      <header v-else-if="sec.kind === 'live'" class="chart-head">
        <h2>실시간</h2>
        <div class="tabs" role="tablist" aria-label="제품">
          <button v-for="c in codes" :key="c" type="button" role="tab" :aria-selected="code === c" class="tab" :class="{ on: code === c }" @click="pick(c)">Code {{ c }}</button>
        </div>
        <span class="legend">
          <span><i class="lg act"></i>조치 필요</span>
          <span><i class="lg closed"></i>종결</span>
          <span><i class="lg ok"></i>정상</span>
          <span><i class="lg going"></i>현재 공정</span>
          <span v-if="limit"><i class="lg dash"></i>하한선</span>
        </span>
      </header>
      <header v-else class="chart-head">
        <h2>과거 이력</h2>
        <span v-if="code" class="pcode num">Code {{ code }}</span>
        <div class="tabs" aria-label="기간">
          <button v-for="m in [3, 6, 12, 0]" :key="m" type="button" class="tab" :class="{ on: span === m }" :aria-pressed="span === m" @click="setSpan(m)">{{ m ? (m === 12 ? '1년' : m + '달') : '전체' }}</button>
        </div>
        <label class="dates num"><input v-model="from" type="date" :max="to" aria-label="조회 시작 날짜" @change="span = null" /><i>~</i><input v-model="to" type="date" :min="from" :max="today" aria-label="조회 끝 날짜" @change="span = null" /></label>
        <span v-if="!loading && !error" class="pstat num"><b>{{ pastStat.n }}</b>배치<template v-if="pastStat.low">, 하한 아래 <b class="red">{{ pastStat.low }}</b></template></span>
      </header>

      <div v-if="loading" class="runs"><ChartSk v-for="i in 2" :key="i" :n="sec.kind === 'live' ? 6 + i * 2 : 10" :seed="i + (sec.kind === 'live' ? 0 : 1)" /></div>
      <LoadFail v-else-if="error" @retry="reload" />
      <p v-else-if="!sec.runs.length" class="norun">{{ sec.kind === 'live' ? '진행 중인 연속 생산이 없습니다' : sec.kind === 'month' ? '이 달에 연속 생산이 없습니다' : '이 기간에 끝난 연속 생산이 없습니다' }}</p>

      <div v-else class="runs">
        <article v-for="r in sec.runs" v-show="alone(sec, r)" :key="r.from" :data-run="r.from" class="run" :class="{ hot: summary(r).active, open: r.batches.some((b) => b.no === open) }">
          <div class="row">
            <button type="button" class="info" :aria-label="'Batch ' + r.from + '부터 ' + r.to + ' 열기'" @click="openRun(r)">
              <p><b>Batch {{ r.from === r.to ? r.from : r.from + '~' + r.to }}</b><span v-if="summary(r).active" class="bang" aria-label="조치 필요">!</span></p>
              <time class="when num">{{ period(r) }}</time>
              <span v-if="summary(r).active" class="chip danger">하한 아래 {{ summary(r).low }} / {{ summary(r).done }}</span>
              <span v-else-if="!summary(r).done" class="chip">진행 중</span>
              <span v-else-if="summary(r).low" class="chip">하한 아래 {{ summary(r).low }} / {{ summary(r).done }}</span>
              <span v-else class="chip ok">정상</span>
            </button>
            <div class="plot">
              <span class="limit-tag num" :class="{ hot: summary(r).active }" :style="{ top: y(limit) - 12 + 'px' }">하한선 {{ fx(limit, 1) }}</span>
              <div class="canvas" :style="{ width: r.batches.length * cw(r) + 'px' }">
                <svg :width="r.batches.length * cw(r)" :height="H" role="group" :aria-label="'Batch ' + r.from + '부터 ' + r.to + '까지 타정 수율'">
                  <rect v-if="summary(r).active" x="0" :y="y(limit)" :width="r.batches.length * cw(r)" :height="TOP + PLOT - y(limit) + 4" fill="var(--danger-soft)" rx="6" />
                  <line x1="0" :x2="r.batches.length * cw(r)" :y1="y(limit)" :y2="y(limit)" :stroke="summary(r).active ? 'var(--danger)' : '#c9a09b'" :stroke-width="summary(r).active ? 1.5 : 1.2" stroke-dasharray="5 4" />
                  <polyline :points="points(r)" fill="none" stroke="var(--data)" stroke-width="2" stroke-linejoin="round" />
                  <g
v-for="(b, i) in r.batches" :key="b.no" class="b" :class="[b.state, { off: month && !inMonth(b), can: true, sel: b.no === open, pick: b.no === pickedNo, act: active(b), low: below(b) && !active(b) }]"
                    :tabindex="0" role="button" :aria-label="'Batch ' + b.no + (b.yield != null ? ', 수율 ' + fx(b.yield) : '')"
                    @click="toggle(b)" @keydown.enter="toggle(b)" @keydown.space.prevent="toggle(b)" @mouseenter="hover = b.no" @mouseleave="hover = null" @focus="hover = b.no" @blur="hover = null">
                    <rect class="hit" :x="i * cw(r) + 3" y="0" :width="cw(r) - 6" :height="H" rx="14" />
                    <template v-if="b.yield != null">
                      <template v-if="active(b)">
                        <circle class="wave" :cx="x(i, r)" :cy="y(b.yield)" r="7" />
                        <circle class="wave late" :cx="x(i, r)" :cy="y(b.yield)" r="7" />
                        <circle :cx="x(i, r)" :cy="y(b.yield)" r="11" fill="var(--danger)" opacity="0.16" />
                      </template>
                      <circle class="pt" :cx="x(i, r)" :cy="y(b.yield)" :r="active(b) ? 8 : 6" />
                      <circle v-if="active(b)" :cx="x(i, r)" :cy="y(b.yield)" r="2" fill="#fff" />
                      <text :x="x(i, r)" :y="TOP + PLOT + 28" text-anchor="middle" class="val num" :class="{ lowv: b.yield < limit }">{{ b.yield.toFixed(2) }}</text>
                    </template>
                    <template v-if="b.state !== 'done'">
                      <line v-if="b.state === 'planned'" :x1="x(i, r)" :x2="x(i, r)" :y1="TOP + 26" :y2="H - 40" class="stem" />
                      <text :x="x(i, r)" :y="TOP + 16" text-anchor="middle" class="st" :class="b.state">{{ b.state === 'running' ? '현재 공정' : '' }}</text>
                    </template>
                    <circle class="tag" :cx="x(i, r)" :cy="H - 24" r="20" />
                    <text :x="x(i, r)" :y="H - 19" text-anchor="middle" class="no num">{{ b.no }}</text>
                  </g>
                </svg>
                <template v-for="(b, i) in r.batches" :key="'t' + b.no">
                  <div
v-if="hover === b.no" class="tip btip" :class="{ flip: i > r.batches.length - 3 && i > 2 }"
                    :style="{ left: x(i, r) + ((i > r.batches.length - 3 && i > 2) ? -1 : 1) * (cw(r) / 2 + 14) + 'px', top: (b.yield != null ? Math.min(H - 160, Math.max(-6, y(b.yield) - 30)) : TOP + 10) + 'px' }">
                    <p class="btip-hd"><b class="num">Batch {{ b.no }}</b><em :class="tipTone(b)">{{ tipState(b) }}</em></p>
                    <template v-if="b.yield != null">
                      <p><span>타정 수율</span><b class="num" :class="{ bad: below(b) }">{{ fx(b.yield) }}</b></p>
                      <p><span>하한</span><b class="num">{{ fx(limit) }}</b></p>
                      <p><span>차이</span><b class="num" :class="below(b) ? 'bad' : 'good'">{{ below(b) ? '-' : '+' }}{{ gap(b) }}</b></p>
                    </template>
                    <p v-else><span>타정 수율</span><b class="none">{{ b.state === 'running' ? '타정이 끝나면 나옴' : '아직 시작 전' }}</b></p>
                  </div>
                </template>
              </div>
            </div>
          </div>

        </article>
      </div>
    </section>
    </template>

    <!-- 고른 배치: 위의 줄과 떨어진 따로 된 카드 -->
    <section v-if="(detail || pendingInfo) && !(month && !picked)" class="card pickedcard" :style="{ order: sections[1]?.has ? 4 : 2 }">
          <!-- 타정 중이거나 예정인 배치를 골랐을 때: 값이 아직 없다는 것을 알린다 -->
          <div v-if="pendingInfo" class="pending">
            <b>{{ pendingInfo.title }}</b>
            <div class="steps inpanel" aria-label="이 배치의 공정">
                <template v-for="(st, i) in bandSteps" :key="st.name">
                  <i v-if="i" class="conn" :class="{ on: st.tone !== 'wait' }" aria-hidden="true"></i>
                  <div class="step" :class="st.tone">
                    <span class="mark">
                      <i v-if="st.tone === 'alert'" class="ping" aria-hidden="true"></i>
                      <svg v-if="st.tone === 'done'" width="12" height="10" viewBox="0 0 12 10" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 5.2l3 3 6-6.4" /></svg>
                      <template v-else-if="st.tone === 'alert'">!</template>
                      <span v-else-if="st.tone === 'going'" class="spin"></span>
                    </span>
                    <div><p><b>{{ st.name }}</b><strong v-if="st.value" class="num">{{ st.value }}</strong></p><small v-if="st.note">{{ st.note }}</small></div>
                  </div>
                </template>
              </div>
          </div>

          <!-- 배치를 눌렀을 때 -->
          <Transition name="unfold">
            <div v-if="detail" class="detail" :class="detail.kind">
              <!-- 펼친 칸의 맨 윗줄: 왼쪽에 배치와 판정, 오른쪽에 단추. 내리지 않아도 단추가 보인다 -->
              <div class="dhead">
                <p class="who"><b>Batch {{ detail.no }}</b><span class="chip" :class="{ danger: detail.kind === 'active', ok: detail.kind === 'ok' }">{{ detail.verdict }}</span><SimilarPick v-if="detail.kind === 'active' && batchCase[detail.no]?.result?.similar" :cases="batchCase[detail.no].result.similar.cases" /></p>
                <span class="sp"></span>
                <template v-if="detail.kind === 'active'">
                  <RouterLink class="btn btn-lg" :to="'/reports/' + detail.no">발생 보고서 {{ flow.confirmed ? '' : '초안 ' }}보기</RouterLink>
                  <button v-if="!flow.confirmed" class="btn primary btn-lg" type="button" @click="approve(detail.no)">승인하기</button>
                  <span v-else class="chip ok">승인함</span>
                </template>
                <button class="fold" type="button" aria-label="접기" title="접기" @click="open = null"><svg width="22" height="13" viewBox="0 0 18 11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9.5l7-7 7 7" /></svg></button>
              </div>
              <div class="steps inpanel" aria-label="이 배치의 공정">
                <template v-for="(st, i) in bandSteps" :key="st.name">
                  <i v-if="i" class="conn" :class="{ on: st.tone !== 'wait' }" aria-hidden="true"></i>
                  <div class="step" :class="st.tone">
                    <span class="mark">
                      <i v-if="st.tone === 'alert'" class="ping" aria-hidden="true"></i>
                      <svg v-if="st.tone === 'done'" width="12" height="10" viewBox="0 0 12 10" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 5.2l3 3 6-6.4" /></svg>
                      <template v-else-if="st.tone === 'alert'">!</template>
                      <span v-else-if="st.tone === 'going'" class="spin"></span>
                    </span>
                    <div><p><b>{{ st.name }}</b><strong v-if="st.value" class="num">{{ st.value }}</strong></p><small v-if="st.note">{{ st.note }}</small></div>
                  </div>
                </template>
              </div>
              <div v-if="detail.kind !== 'active'" class="sum">
                <p class="big num">{{ fx(detail.yield) }}<small>%</small></p>
                <p class="line kw"><span>하한 {{ fx(limit, 3) }}</span><b :class="{ bad: below(detail) }"><svg width="9" height="8" viewBox="0 0 10 8" :class="{ dn: below(detail) }"><path d="M5 0l5 8H0z" fill="currentColor" /></svg>{{ gap(detail) }}%p</b></p>
                <dl>
                  <dt>평소 수율</dt><dd class="num">{{ fx(product.median, 2) }}% <small>{{ Math.abs(product.median - detail.yield).toFixed(2) }} {{ product.median > detail.yield ? '낮음' : '높음' }}</small></dd>
                  <dt>원료 번호</dt><dd class="num">{{ detail.lot }}<small v-if="batchCase[detail.no]">{{ batchCase[detail.no].lotNote }}</small></dd>
                  <dt>생산 기간</dt><dd class="num">{{ detail.start.slice(5, 10).replace('-', '.') }} ~ {{ detail.end.slice(5, 10).replace('-', '.') }}</dd>
                </dl>
              </div>
              <BatchCase v-if="detail.kind === 'active'" :no="detail.no" @loaded="(d) => (batchCase[detail.no] = d)" />
            </div>
          </Transition>
    </section>
  </div>
</template>

<style scoped>
/* 조치할 배치: 맨 위, 빨간 띠와 옅은 빨강 바탕 */
.chartcard { margin-bottom: calc(100vh - 420px); }
.chartcard { color: #2b3a31; --soft-num: ui-rounded, 'SF Pro Rounded', 'Noto Sans KR', system-ui, sans-serif; }
.chartcard .num, .chartcard text { font-family: var(--soft-num); letter-spacing: 0; }
.chartcard .info b { font-weight: 500; }
.chartcard .chip.danger { font-weight: 500; }
.chartcard .who b { font-weight: 500; }
.chartcard .big { font-weight: 600; letter-spacing: -0.01em; }
.chartcard .line b { font-weight: 500; }
.chartcard .sum dt { color: var(--mid); }
.chartcard .when, .chartcard .no { fill: var(--gray); color: var(--gray); }
.chartcard g.pick .no, .chartcard g.low .no { font-weight: 600; }
/* 펼친 칸 안의 공정: 다섯 칸이 가로로 고르게 놓이고 줄로 이어진다 */
.steps.inpanel { grid-column: 1 / -1; display: flex; align-items: center; gap: 0; padding: 4px 0 8px; flex-wrap: nowrap; }
.steps.inpanel .step { flex: 1; min-width: 0; justify-content: center; }
.steps.inpanel .step p, .steps.inpanel .step b, .steps.inpanel .step strong, .steps.inpanel .step small { white-space: nowrap; }
.steps.inpanel .step.alert, .steps.inpanel .step.going { flex: 1.6; }
.conn { flex: 0 0 28px; height: 0; border-top: 2px dashed var(--line); }
.conn.on { border-top: 2.5px solid var(--ok); }
.pending .steps.inpanel { padding-top: 10px; }
/* 붙었을 때: 맑은 유리. 뒤가 비치고, 가장자리에 빛이 돌고, 가로로 길게 놓인다 */
/* 공정 띠: 와이어프레임대로 한 줄. 고른 배치가 어디까지 왔는지 */
.steps { display: flex; align-items: center; gap: 14px; padding: 4px 24px 24px; flex-wrap: wrap; }
.step { position: relative; display: flex; align-items: center; gap: 12px; min-width: 150px; height: 56px; padding: 0 20px 0 12px; border: 1px solid var(--line); border-radius: 28px; background: var(--card); }
.step .mark { position: relative; width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; flex: none; font-weight: 700; }
.step p { display: flex; align-items: baseline; gap: 10px; line-height: 1.25; }
.step b { font-size: 17px; font-weight: 500; }
.step small { font-size: 14px; color: var(--gray); }
.step strong { font-size: 18px; font-weight: 700; }
.step.done strong { font-size: 16px; }
.step.done { border-color: transparent; background: var(--ok-soft); }
.step.done .mark { background: var(--ok); color: #fff; }
.step.wait { border-style: dashed; background: none; }
.step.wait b, .step.wait small { color: var(--mid); }
.step.wait .mark { box-shadow: inset 0 0 0 1.5px var(--mid); }
.step.going { border: 1.5px solid var(--accent); background: var(--accent-soft); }
.step.going .mark { background: var(--accent); }
.step.going .spin { width: 15px; height: 15px; border-color: rgba(22, 38, 27, 0.2); border-top-color: var(--ink); }
.step.going strong { font-size: 17px; }
.step.going small { color: var(--accent-ink); }
.step.low { border: 1.5px solid var(--danger); }
.step.low .mark { box-shadow: inset 0 0 0 2.5px var(--danger); }
.step.low strong { color: var(--danger); }
.step.alert { height: 64px; padding: 0 26px 0 16px; border-radius: 32px; border: 2px solid var(--danger); box-shadow: 0 12px 24px -10px rgba(240, 68, 82, 0.45); }
.step.alert .mark { width: 34px; height: 34px; background: var(--danger); color: #fff; font-size: 18px; }
.step.alert b { font-size: 17px; font-weight: 700; }
.step.alert strong { font-size: 22px; color: var(--danger); }
.step.alert small { color: var(--danger); font-weight: 500; }
/* 지금 봐야 할 배치: 누르면 띠와 그래프가 그 배치로 바뀐다 */
.pending { display: grid; gap: 4px; margin: 6px 12px 10px 0; padding: 16px 20px; border-radius: 16px; background: var(--card); border: 1px dashed var(--accent); }
.pending b { font-size: 17px; }
.pending span { font-size: 15px; color: var(--gray); }
/* 타정이 얼마나 갔는지: 칩 바닥의 띠가 그만큼 차 있고, 그 위로 빛이 지나간다 */
.ping { position: absolute; inset: 0; border-radius: 50%; border: 2px solid var(--danger); animation: ping 2s cubic-bezier(0.2, 0.6, 0.3, 1) infinite; pointer-events: none; }
@keyframes ping { 0% { transform: scale(1); opacity: 0.7; } 100% { transform: scale(1.75); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .ping { display: none; } }
.chart-head { flex-wrap: wrap; row-gap: 12px; }
.sk-tabs { display: inline-flex; gap: 8px; }
.sk-tabs :deep(.sk) { border-radius: 14px; }
.chart-head h2 { font-size: 20px; margin-right: 12px; }
.tabs { display: flex; gap: 8px; }
.tab { height: 28px; padding: 0 12px; border-radius: 14px; border: 1px solid var(--line); background: var(--card); font-size: 14px; color: var(--gray); transition: background 0.15s ease; }
.tab:hover { background: var(--soft); }
.tab.on { background: var(--primary-tint); border-color: var(--primary); color: var(--primary); font-weight: 700; }
.legend { margin-left: auto; display: flex; gap: 20px; color: var(--gray); font-size: 14px; align-items: center; flex-wrap: wrap; }
.legend span { display: inline-flex; align-items: center; gap: 8px; }
.lg { width: 10px; height: 10px; border-radius: 50%; display: inline-block; box-sizing: border-box; }
.lg.act { background: var(--danger); box-shadow: 0 0 0 5px rgba(240, 68, 82, 0.18); margin: 0 5px; }
.lg.closed { border: 2.5px solid var(--danger); background: #fff; }
.lg.ok { border: 2px solid var(--data); }
.lg.going { background: var(--accent); }
.lg.dash { width: 22px; height: 0; border-radius: 0; border-top: 1.5px dashed var(--danger); }
.runs { display: grid; gap: 4px; padding: 8px 16px 24px; }
.run { border-radius: 16px; padding: 10px 8px 6px 20px; position: relative; transition: background 0.15s ease; scroll-margin-top: 108px; }
.run:hover { background: var(--soft); }
.hit { fill: transparent; transition: fill 0.12s ease; }
g.can:hover .hit, g.can:focus-visible .hit { fill: rgba(63, 81, 72, 0.07); }
g.sel .hit { fill: rgba(131, 162, 219, 0.08); }
.run.hot::before { content: ''; position: absolute; left: 4px; top: 18px; height: 84px; width: 4px; border-radius: 2px; background: var(--danger); }
.run.open { background: var(--soft); }
.row { display: grid; grid-template-columns: 168px minmax(0, 1fr); gap: 12px; }
.info { display: grid; grid-template-rows: 26px 18px 26px; align-items: center; align-content: start; justify-items: start; gap: 6px; padding: 8px 0 0; border: 0; background: none; text-align: left; }
.info p { display: flex; align-items: center; gap: 10px; }
.info b { font-size: 16px; font-weight: 500; white-space: nowrap; }
.bang { width: 20px; height: 20px; border-radius: 50%; background: var(--danger); color: #fff; font-size: 15px; font-weight: 700; display: grid; place-items: center; }
.going { color: var(--accent-ink); font-size: 14px; }
.when { font-size: 14px; color: var(--gray); grid-row: 2; }
.info > p { grid-row: 1; }
.info > .chip { grid-row: 3; }
.info > .going { grid-row: 4; }
.plot { position: relative; padding-left: 84px; overflow-x: auto; overflow-y: visible; padding-top: 8px; margin-top: -8px; }
.canvas { position: relative; }
.plot svg { display: block; overflow: visible; }
.limit-tag { position: absolute; left: 0; margin-top: 8px; height: 24px; padding: 0 7px; border-radius: 12px; background: var(--card); border: 1px solid #e3c4c0; color: #9a4a42; font-size: 13px; display: inline-flex; align-items: center; white-space: nowrap; }
.limit-tag.hot { background: var(--danger); border-color: var(--danger); color: #fff; }
g.b { outline: none; }
g.can { cursor: pointer; }
.pt { fill: #fff; stroke: var(--data); stroke-width: 2; transition: r 0.15s ease; }
g.low .pt { stroke: var(--danger); stroke-width: 2.5; }
g.act .pt { fill: var(--danger); stroke: #fff; }
g.can:hover .pt, g.can:focus-visible .pt { stroke-width: 3; }
.tag { fill: #fff; stroke: var(--line); stroke-width: 1; transition: fill 0.15s ease, stroke 0.15s ease; }
.no { font-size: 13px; fill: var(--gray); }
.st { font-size: 13px; fill: var(--mid); }
.st.running { fill: var(--accent-ink); font-weight: 700; }
.stem { stroke: var(--line); stroke-width: 1; stroke-dasharray: 2 3; }
g.can:hover .tag, g.can:focus-visible .tag { stroke: var(--primary); stroke-width: 1.5; }
g.sel .tag { stroke: var(--primary); stroke-width: 2; fill: var(--primary-tint); }
/* 고른 배치: 번호 둘레에 고리 하나 더 */
g.pick .tag { stroke: var(--ink); stroke-width: 2.5; }
g.pick.act .tag { stroke: var(--ink); }
g.pick .no { font-weight: 700; fill: var(--ink); }
g.pick.act .no, g.pick.running .no { fill: inherit; }
g.pick.act .no { fill: #fff; }
/* 하한 아래로 떨어진 점에서 파장이 천천히 계속 퍼진다 */
.wave { fill: none; stroke: var(--danger); stroke-width: 1.5; transform-box: fill-box; transform-origin: center; animation: wave 2.6s cubic-bezier(0.2, 0.6, 0.3, 1) infinite; pointer-events: none; }
.wave.late { animation-delay: 1.3s; }
@keyframes wave { 0% { transform: scale(0.8); opacity: 0.75; } 100% { transform: scale(3.4); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .wave { animation: none; opacity: 0; } }
g.low .tag { stroke: var(--danger); stroke-width: 1.5; }
g.low .no { fill: var(--ink); font-weight: 700; }
g.act .tag { fill: var(--danger); stroke: var(--danger); }
g.act .no { fill: #fff; font-weight: 700; }
g.running .tag { fill: var(--accent); stroke: var(--accent); }
g.running .no { fill: var(--ink); font-weight: 700; }
g.planned .tag { stroke-dasharray: 3 3; stroke: var(--mid); }
g.planned .no { fill: var(--mid); }
/* 값 풍선: 올려 둔 점의 오른쪽 위에, 조금 띄워서 */
.tip { position: absolute; transform: translateX(18px); z-index: 3; display: flex; align-items: baseline; gap: 12px; height: 34px; padding: 0 16px; border-radius: 17px; background: var(--card); border: 1.5px solid var(--line); box-shadow: var(--float); white-space: nowrap; font-size: 14px; color: var(--gray); pointer-events: none; animation: tip 0.14s ease both; align-items: center; }
.tip b { font-size: 17px; color: var(--ink); font-weight: 500; }
.tip.hot { border-color: var(--danger); }
.tip.hot b { color: var(--danger); }
.tip.flip { transform: translateX(calc(-100% - 18px)); }
@keyframes tip { from { opacity: 0; margin-top: 4px; } to { opacity: 1; margin-top: 0; } }

.detail { display: grid; grid-template-columns: 260px minmax(0, 1fr); gap: 24px 32px; margin: 10px 12px 10px 0; padding: 24px; background: var(--card); border-radius: 20px; border: 1px solid var(--line); }
.detail.active { border-color: var(--danger); }
.dhead { grid-column: 1 / -1; display: flex; align-items: center; gap: 8px; margin-bottom: -8px; }
.dhead > .sp { flex: 1; }
/* 단추 셋: 채운 것(승인, 보고서 열기), 옅게 채운 것(RCA 분석), 테두리만(초안 보기) */
.btn.tonal { background: rgba(100, 168, 255, 0.15); border-color: transparent; color: #2272eb; font-weight: 600; gap: 7px; }
.btn.tonal:hover { background: #d9eaff; }
.btn.tonal:active { background: #c9e2ff; }
.btn.tonal:disabled { background: #e8f3ff; border-color: transparent; color: #2272eb; opacity: 0.8; cursor: progress; }
.btn.tonal .spin { width: 13px; height: 13px; border-color: rgba(34, 114, 235, 0.25); border-top-color: #2272eb; }
.btn.btn-lg:active { transform: translateY(0.5px); }
.fold { width: 48px; height: 48px; margin-left: 4px; border-radius: 50%; border: 1px solid rgba(31, 38, 45, 0.14); background: #fff; color: var(--ink); display: grid; place-items: center; cursor: pointer; transition: background 0.15s ease, transform 0.15s ease; }
.fold:hover { background: #f4f5f6; transform: translateY(-1px); }
.fold:focus-visible { outline: 3px solid var(--primary-tint); outline-offset: 2px; }
.who { display: flex; align-items: center; gap: 10px; }
.who b { font-size: 18px; }
.big { font-size: 44px; font-weight: 700; line-height: 1.15; letter-spacing: -0.02em; margin-top: 6px; }
.big small { font-size: 20px; font-weight: 400; color: var(--gray); margin-left: 4px; }
.detail.active .big { color: var(--danger); }
.line { margin: 2px 0 8px; }
.sum dl { display: grid; grid-template-columns: 92px 1fr; gap: 6px 0; margin: 0; font-size: 15px; }
.sum dt { color: var(--gray); }
.sum dd { margin: 0; }
/* 평소 대비 값: 칸 여섯 개. 칸마다 이번과 평소의 막대 두 줄 */
@media (prefers-reduced-motion: reduce) { .tip { transition: none; animation: none; } }
@media (max-width: 1000px) { .row, .detail { grid-template-columns: 1fr; } }

.step.alert { border: 0; background-image: linear-gradient(160deg, #e0a093, #d18577); box-shadow: 0 16px 30px -12px rgba(238, 110, 70, 0.55); }
.step.alert .mark { background: #fff; color: #d24a36; }
.step.alert b, .step.alert strong, .step.alert small { color: #fff; }
.detail { border-radius: 30px; }
.kw { display: flex; gap: 8px; align-items: center; }
.kw span, .kw b { display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 13px; border-radius: 15px; font-size: 15px; font-weight: 500; background: rgba(22, 38, 27, 0.06); font-family: 'Lufga', 'Outfit', 'Noto Sans KR', sans-serif; }
.kw b.bad { background: var(--danger); color: #fff; }
.kw svg.dn { transform: rotate(180deg); }
.step.alert { box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.55), 0 0 12px 2px rgba(255, 255, 255, 0.35), inset 0 0 22px rgba(255, 255, 255, 0.2) !important; }
/* 점마다 수율 값 */
.val { font-size: 13px; font-weight: 600; fill: var(--ink); }
.val.lowv { fill: var(--danger); }
/* 값 칸: 벗어나지 않은 칸도 칸으로 보이게 */
.detail { background: rgba(255, 255, 255, 0.6); }
.sum dd { font-weight: 500; }
.sum dd small { display: block; font-size: 13px; font-weight: 400; color: var(--gray); }

/* ---- 새 참고 그림의 결: 흰 칸, 가는 숫자, 색은 숫자와 가는 막대에만 ---- */
.step { background: #fff; box-shadow: 0 0 0 1px rgba(31, 38, 45, 0.07); border-color: transparent; }
.step.done { background: #f3f6f4; border-color: transparent; }
.step.wait { background: none; box-shadow: none; border: 1px dashed rgba(31, 38, 45, 0.18); }
.step.alert { background: #fff; background-image: none; border: 0; box-shadow: 0 0 0 1.5px var(--danger), 0 14px 26px -18px rgba(197, 74, 61, 0.7) !important; }
.step.alert .mark { background: var(--danger); color: #fff; }
.step.alert b { color: var(--ink); }
.step.alert strong, .step.alert small { color: var(--danger); }
.detail { border: 0 !important; background: #fafbfb; box-shadow: 0 0 0 1px rgba(31, 38, 45, 0.07); border-radius: 26px; }
.chartcard .chip.on, .chartcard .chip[aria-pressed="true"], .chartcard .chip[aria-selected="true"] { background: var(--cta); border-color: var(--cta); color: #fff; }
.sum strong, .sum .big { font-weight: 300; letter-spacing: -0.03em; }
.val { font-weight: 500; }
/* 묶음 줄을 크게 */
.info { grid-template-rows: 32px 24px 32px; gap: 8px; padding-top: 14px; }
.info b { font-size: 22px; }
.info .when, .info small { font-size: 16px; }
.info .chip { height: 30px; font-size: 15px; padding: 0 14px; border-radius: 15px; }
.no { font-size: 15px; } .val { font-size: 16px; } .st { font-size: 15px; }
/* 연속 생산마다 칸으로 띄운다 */
article.run { padding: 20px 24px 22px; margin: 0 0 16px; border-radius: 26px; background: #fafbfc; box-shadow: 0 0 0 1px rgba(25, 31, 40, 0.06); border: 0; }
article.run:last-child { margin-bottom: 0; }
/* 묶음 줄의 선과 점도 파랑(피그마 하이파이) */
.pt { stroke: #3182f6; }
article.run svg polyline { stroke: #3182f6; }
/* 지금 타정 중인 배치: 번호 원이 숨 쉬듯 번지고, "타정 중" 글자 앞의 점이 깜빡인다 */
g.running .tag { transform-box: fill-box; transform-origin: center; }
.st.running { animation: runblink 1.6s ease-in-out infinite; }
@keyframes runblink { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }
.step.going { position: relative; }
.step.going::after { content: ''; position: absolute; inset: -4px; border-radius: inherit; border: 2px solid var(--accent); animation: mon-going 1.8s ease-in-out infinite; pointer-events: none; }
@keyframes mon-going { 0%, 100% { opacity: 0.5; transform: scale(1); } 50% { opacity: 0; transform: scale(1.04); } }
@media (prefers-reduced-motion: reduce) { .st.running, .step.going::after { animation: none; } }
/* 타정 중은 노랑 */
g.running .no { fill: #191f28; }
.step.going .mark { color: #191f28; }
/* 단위는 숫자 바로 옆에. 공정 줄과 아래 내용 사이를 띄운다 */
.steps.inpanel { margin-bottom: 8px; }
.dhead { margin-bottom: 22px; }
/* 두 카드로 나눔: 위는 연속 생산 줄, 아래는 고른 배치 */
.chartcard { margin-bottom: 0 !important; }
.pickedcard { padding: 26px 28px 28px; scroll-margin-top: 20px; }
.pickedcard .detail { border: 0 !important; background: none; box-shadow: none; padding: 0; margin: 0; border-radius: 0; }
.pickedcard .pending { padding: 0; margin: 0; background: none; border: 0; }
article.run.open { box-shadow: 0 0 0 1.5px var(--cta); background: #f5f8fd; }
/* 실시간과 과거 이력 */
.pcode { font-size: 15px; color: var(--gray); margin-right: 4px; }
.dates { display: inline-flex; align-items: center; gap: 8px; height: 32px; padding: 0 12px; border-radius: 16px; border: 1px solid var(--line); background: #fff; }
.dates input { border: 0; background: none; font: inherit; font-size: 14px; color: var(--ink); outline: none; }
.dates:focus-within { border-color: var(--primary); }
.dates i { font-style: normal; color: var(--mid); }
.pstat { margin-left: auto; font-size: 14px; color: var(--gray); }
.pstat b { font-size: 18px; font-weight: 600; color: var(--ink); margin-right: 2px; } .pstat b.red { color: var(--danger); margin-left: 4px; }
.norun { margin: 0; padding: 26px 28px 34px; color: var(--mid); font-size: 15px; }
.chartcard { scroll-margin-top: 16px; }

/* 달 보기: 카드 하나, 스크롤 없이 한 화면. 다른 달에 끝난 배치는 흐리게 */
g.b.off { opacity: 0.32; }
.body.fit .chartcard { margin-bottom: 0; }
.body.fit .runs { zoom: var(--fit, 1); }
.leave { margin-left: 12px; }
.chart-head .pstat + .legend { margin-left: auto; }
/* 2026-12-02 토스식: 배치 번호는 둥근 네모 칩, 올리면 한 줄씩 견주는 카드가 뜬다 */
.tag { fill: #f2f4f6; stroke: none; stroke-width: 0; }
.no { fill: #4e5968; font-weight: 600; }
g.can:hover .tag, g.can:focus-visible .tag { fill: #e5e8eb; stroke: none; }
g.sel .tag, g.pick .tag { fill: #e8f3ff; stroke: none; }
g.sel .no, g.pick .no { fill: #2272eb; font-weight: 700; }
g.low .tag { fill: #ffeeee; stroke: none; }
g.low .no { fill: #d22030; }
g.act .tag, g.pick.act .tag, g.sel.act .tag { fill: #f04452; stroke: none; }
g.pick.act .tag { stroke: rgba(240, 68, 82, 0.28); stroke-width: 5; }
g.act .no, g.pick.act .no, g.sel.act .no { fill: #fff; }
g.running .tag { fill: #ffc342; stroke: none; }
g.running .no { fill: #191f28; }
g.planned .tag { fill: #fff; stroke: #e5e8eb; stroke-width: 1; stroke-dasharray: none; }
g.planned .no { fill: #b0b8c1; font-weight: 500; }
.tip.btip { display: grid; gap: 0; align-items: stretch; height: auto; width: 208px; padding: 14px 16px 10px; border-radius: 16px; border: 0; background: #fff; box-shadow: 0 12px 28px -10px rgba(25, 31, 40, 0.28), 0 0 0 1px rgba(2, 32, 71, 0.06); transform: none; animation: btip-in 0.16s ease-out both; }
.tip.btip.flip { transform: translateX(-100%); }
/* 살짝만 입체: 번호 원 아래에 옅은 그림자 */
g.act .tag { filter: drop-shadow(0 3px 4px rgba(240, 68, 82, 0.35)); }
g.done:not(.act) .tag { stroke: rgba(25, 31, 40, 0.1); stroke-width: 1; }
g.running .tag { animation: runbeat-lite 1.6s ease-in-out infinite; }
@keyframes runbeat-lite { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.1); } }
@media (prefers-reduced-motion: reduce) { g.running .tag { animation: none; } }
/* 키보드로 고를 때 어느 배치인지 보이게 */
g.b:focus-visible .tag { stroke: #3182f6; stroke-width: 2.5; }
.pagetabs { display: flex; align-items: baseline; gap: 22px; }
.pagetabs a { font-size: 24px; font-weight: 700; letter-spacing: -0.01em; color: #b0b8c1; text-decoration: none; transition: color 0.15s ease; }
.pagetabs a:hover { color: #6b7684; }
.pagetabs a.on { color: #191f28; }
.btip p { margin: 0; display: flex; align-items: center; justify-content: space-between; height: 32px; font-size: 14px; color: #6b7684; border-top: 1px solid #f2f4f6; }
.btip p.btip-hd { border-top: 0; height: 30px; margin-bottom: 6px; }
.btip p b { font-size: 15px; font-weight: 600; color: #191f28; }
.btip p.btip-hd b { font-size: 16px; font-weight: 700; }
.btip p b.bad { color: #f04452; }
.btip p b.good { color: #3182f6; }
.btip p b.none { font-size: 13px; font-weight: 500; color: #8b95a1; }
.btip em { font-style: normal; font-size: 13px; font-weight: 700; padding: 3px 8px; border-radius: 8px; background: rgba(49, 130, 246, 0.16); color: #2272eb; }
.btip em.bad { background: rgba(240, 68, 82, 0.16); color: #d22030; }
.btip em.run { background: rgba(255, 195, 66, 0.3); color: #8a5a00; }
.btip em.plan { background: #f2f4f6; color: #6b7684; }
@keyframes btip-in { from { opacity: 0; margin-top: 4px; } to { opacity: 1; margin-top: 0; } }
/* 나타나고 사라지는 움직임. 이름이 템플릿의 name에만 나오므로 지울 때 조심한다 */
.unfold-enter-active { transition: opacity 0.25s ease, transform 0.3s cubic-bezier(0.22, 1, 0.36, 1); }
.unfold-enter-from { opacity: 0; transform: translateY(-8px); }
@media (prefers-reduced-motion: reduce) { .unfold-enter-active, .tip { transition: none; animation: none; } }
</style>
