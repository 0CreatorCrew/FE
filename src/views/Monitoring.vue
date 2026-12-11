<script setup>
import { useSidebarDisplayed } from '../useSidebarHistory'
import { sidebarBatchRecords } from '../sidebarHistoryData'
import { isCurrentBatch, currentBatchSteps } from '../currentBatchDetail'
import { demoCurrentBatchDisplay } from '../demoCurrentBatch'
import { chartReplay, leaveChart, shouldPlayChart } from '../chartReplay'
import { hasPendingCapaFocus, withoutCapaContext } from '../qaCapa'
import { processCapaFocus } from '../processCapaFocus'
import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { riseAt, riseEnd, RISE_SECONDS } from '../chartRise'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../api'
import { auth } from '../auth'
import { role } from '../role'
import ChartSk from '../components/ChartSk.vue'
import { processStages as mockProcessStages } from '../processStages'
import LoadFail from '../components/LoadFail.vue'
import TopBar from '../components/TopBar.vue'
import { processReportTarget as reportNavigationTarget } from '../processReportNavigation'
import BatchCase from '../components/BatchCase.vue'
import BatchTimeline from '../components/BatchTimeline.vue'
import { normalBatchSection } from '../batchTimeline'
import { processTimelineStages } from '../batchTimeline'
import { agent } from '../agent'
import { flow } from '../flow'
import { toast } from '../toast'
import { toastFor } from '../oops'
import AgentThinking from '../components/AgentThinking.vue'
import Sk from '../components/Sk.vue'
import { skAllIn, skCount, skSeen } from '../skCount'
import { nowMs } from '../clock'
import { monitoringSelectionContext } from '../qaMonitoring'
import { yieldProcessSteps, yieldBatchDetail, unavailableYieldAction } from '../yieldBatchCard'
import { yieldCampaignDisplay, isYieldPlaceholder } from '../yieldCampaignDisplay'
import { summarizeYieldCampaign, yieldPlotDomain, yieldPlotLayout, yieldPlotSegments, yieldTooltipLayout, yieldTooltipTop } from '../yieldPresentation'
import { readYieldSelection, yieldSelectionQuery } from '../yieldSelection'
import { createYieldRequest } from '../yieldRequest'
import { REAL_YIELD } from '../yieldConfig'
import { useYieldDashboard, useYieldSession, useYieldBatchCard } from '../useYieldDashboard'
import { batchLowerLimit, belowYieldLimit, YIELD_STATE } from '../yieldDashboardApi'
import { incidentIsApproved } from '../incidentReport'
import { serverIncidentTarget } from '../incidentReportNavigation'
import DashboardIncidentApproval from '../components/DashboardIncidentApproval.vue'
import { INCIDENT_STATUS } from '../incidentQuery'
import { REAL_INCIDENT_REPORT } from '../incidentReportConfig'
import { createProcessIncidentFocus, processIncidentSelection } from '../processIncidentNavigation'
import { yieldRcaTargets, yieldWorkflowFocusMatches } from '../yieldDocumentTargets'
import { createProcessRcaFocus, processRcaSelection } from '../processRcaNavigation'

const props = defineProps({ readOnly: Boolean, hold: Boolean, rcaOwnerState: Object, monitoringContext: Object, batchLayout: [Object, Function], batchLayoutProps: Object })
// 레이아웃을 지정하지 않은 공정 화면에서는 감싸는 DOM 없이 원래 콘텐츠 순서를 유지한다.
const PlainBatchContent = (_, { slots }) => slots.default?.()
const PlotScope = (_, { slots }) => slots.default?.()
// 품질 화면은 제 단계 줄(batchLayout)을 끼운다. 공정 엔지니어 화면은 왼쪽에 같은 네 단계의 줄을 세운다
const code = ref(String(useRoute().query.code ?? ''))
const session = useYieldSession()
const dashboard = useYieldDashboard(code, () => props.monitoringContext)
const { data, loading, error, reload } = dashboard
const catalogLoading = dashboard.catalogLoading ?? loading
watch(() => JSON.stringify(props.monitoringContext), () => { if (!REAL_YIELD) reload() })
watch(data, (d) => { if (d && !d.products[code.value]) code.value = Object.keys(d.products)[0] })
const processFocus = createProcessRcaFocus()
const incidentFocus = createProcessIncidentFocus()
const returnBatch = ref(null)
const isReturnRun = run => returnBatch.value?.code === code.value && run.batches.some(batch => batch.no === returnBatch.value.batch)
const open = ref(null) // 펼친 배치 번호
// 화면의 "몇 분째"는 분 단위라, 10초마다가 아니라 분이 바뀔 때만 다시 계산하게 한다
const nowMin = computed(() => Math.floor(nowMs.value / 60000) * 60000)
const hover = ref(null) // 올려 둔 배치 번호
// 풍선은 스크롤 틀에 잘리지 않게 화면에 고정해 그린다. 올린 칸의 화면 자리를 그때 재어 둔다
// 풍선의 세로 자리는 칸의 가운데에 맞추되 화면 위아래 밖으로 나가지 않게 한다(풍선 높이는 네 줄일 때 약 170)
const TIP_HALF = 85
const hoverBox = ref({ left: 0, right: 0, middle: 0 })
let hoverEl = null
function placeTip() {
  if (!hoverEl?.isConnected) return
  const box = (hoverEl.querySelector('.hit') ?? hoverEl).getBoundingClientRect()
  const middle = Math.max(8 + TIP_HALF, Math.min(window.innerHeight - 8 - TIP_HALF, box.top + box.height / 2))
  hoverBox.value = { left: box.left, right: box.right, top: box.top, bottom: box.bottom, middle }
}
function hoverOn(b, event) { hoverEl = event.currentTarget; placeTip(); hover.value = b.no }
// 풍선이 떠 있는 동안 화면이나 차트가 스크롤되면 칸을 따라가게 다시 잰다
const followTip = () => { if (hover.value != null) placeTip() }
window.addEventListener('scroll', followTip, { capture: true, passive: true })
onBeforeUnmount(() => window.removeEventListener('scroll', followTip, { capture: true }))
// 값 풍선을 그릴 배치: 이 줄에 올려 둔 배치가 있으면 그것 하나, 없으면 없음
const tipOf = (r) => {
  const i = slotsOf(r).findIndex((b) => b.no === hover.value)
  if (i < 0) return []
  const box = hoverBox.value, at = yieldTooltipLayout(box, { left: 8, width: window.innerWidth - 16 })
  // 양쪽 옆에 자리가 없으면(좁은 화면) 올린 칸을 덮지 않게 칸 아래에 두고, 아래에도 자리가 없으면 칸 위에 둔다
  const beside = at.left >= box.right || at.left + at.width <= box.left
  // 풍선 높이는 줄 수에 따라 다르다(머리 줄 60에 값 한 줄마다 32). 제 높이로 재야 칸과의 틈이 8로 맞는다
  const b = slotsOf(r)[i], rows = b.yield == null ? 1 : lowerOf(b) != null ? 3 : 2
  return [{ b, ...at, top: beside ? box.middle : yieldTooltipTop(box, window.innerHeight, (60 + 32 * rows) / 2) }]
}

const product = computed(() => data.value?.products[code.value])
const limit = computed(() => product.value?.limit ?? null)
// 조치가 필요한 배치가 든 연속 생산을 맨 위로 올린다. 실시간과 과거 이력이 같이 쓴다
const hotFirst = (list) => {
  if (!product.value || !data.value) return list // 전체 자료를 다시 받다 실패하면 제품 정보가 없다
  const hot = (r) => r.batches.some(active)
  return [...list].sort((a, b) => hot(b) - hot(a))
}
const runs = computed(() => hotFirst(product.value?.runs ?? []))
const codes = computed(() => Object.keys(data.value?.products ?? {}))
// 화면은 둘로 나뉜다. 실시간: 아직 끝나지 않은 연속 생산. 과거 이력: 다 끝난 연속 생산을 날짜로 찾아본다.
const isLive = (r) => REAL_YIELD ? r.live : r.batches.some((b) => b.state !== 'done')
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const today = computed(() => iso(new Date(nowMs.value)))
const initialSelection = readYieldSelection(REAL_YIELD ? useRoute().query : {})
const span = ref(initialSelection.span) // 3, 6, 12달. 0은 전체, null은 날짜를 직접 고른 것
const from = ref(initialSelection.from), to = ref(initialSelection.to)
function setSpan(m) {
  span.value = m
  if (REAL_YIELD) { from.value = ''; to.value = ''; return }
  to.value = today.value
  if (m) { const d = new Date(nowMs.value); d.setMonth(d.getMonth() - m); from.value = iso(d) }
  // 전체(0): 시작 날짜는 보내지 않는다. 칸의 값은 서버가 첫 기록의 날짜로 바꿔 줄 때까지 그대로 둔다
}
if (!REAL_YIELD || !initialSelection.from && !initialSelection.to) setSpan(span.value)
const liveRuns = computed(() => runs.value.filter(isLive))
const liveDisplayRuns = computed(() => liveRuns.value.map(run => REAL_YIELD ? demoCurrentBatchDisplay(run, code.value, undefined, yieldCampaignDisplay(run).slots) : run))
// 과거 이력은 제품과 기간을 서버에 보내 받는다. 단추나 날짜를 바꿀 때마다 다시 받고, 늦게 온 앞 응답은 버린다
const past = reactive({ runs: [], count: 0, below: 0, loading: false, error: null, key: '' })
const onHistory = computed(() => (route.path.endsWith('/history') && !month.value) || (REAL_YIELD && !!month.value))
useSidebarDisplayed(() => product.value, () => !loading.value && !error.value && !dashboard.stale?.value && !onHistory.value && !month.value,
  value => sidebarBatchRecords(value.runs, code.value, REAL_YIELD ? 'server' : 'mock'))
// 끝 날짜 칸을 비우면 오늘까지로 본다
const pastTo = computed(() => to.value || (REAL_YIELD ? '' : today.value))
// 품질 화면의 조건 중 과거 이력 결과를 바꾸는 것만 넣는다(고른 배치가 바뀔 때마다 다시 받지 않게)
const pastContext = computed(() => { const c = props.monitoringContext; return c ? JSON.stringify([c.identity, c.runId, c.resultId]) : '' })
const pastKey = computed(() => (onHistory.value && code.value && (!REAL_YIELD || session.value && data.value?.products[code.value]) ? JSON.stringify(REAL_YIELD
  ? [code.value, span.value, span.value == null ? from.value : '', span.value == null ? to.value : '', session.value]
  : [code.value, span.value === 0 ? '' : from.value, pastTo.value, pastContext.value]) : ''))
let pastTurn = 0
const pastRequest = createYieldRequest()
onBeforeUnmount(() => { pastTurn++; pastRequest.cancel() })
async function loadPast(force = false) {
  const key = pastKey.value
  const mine = ++pastTurn
  pastRequest.cancel()
  if (!key) { Object.assign(past, { loading: false, runs: [], count: 0, below: 0, key: '' }); return }
  // 과거 이력 탭이 아니면 받지 않는다. 같은 제품과 기간을 이미 받았으면(탭을 오갈 때) 다시 받지 않는다
  if (!force && !REAL_YIELD && past.key === key && !past.error && !past.loading) return
  if (REAL_YIELD) Object.assign(past, { runs: [], count: 0, below: 0 })
  if (past.error) past.key = '' // 실패한 뒤 다시 받을 때는 스켈레톤부터 보인다
  past.loading = true; past.error = null
  try {
    const got = await pastRequest.read(signal => api.yieldHistory({ code: code.value, span: span.value, from: span.value === 0 ? undefined : from.value, to: pastTo.value, context: props.monitoringContext, signal }), () => mine === pastTurn && key === pastKey.value)
    if (mine !== pastTurn || key !== pastKey.value) return
    Object.assign(past, { runs: got.runs, count: got.count, below: got.below, key })
    // 끝 날짜가 첫 기록보다 앞이면 칸을 비운다(시작이 끝보다 뒤로 찍히거나 남지 않게)
    if (REAL_YIELD && span.value != null) { from.value = got.from; to.value = got.to }
    if (!REAL_YIELD && span.value === 0 && got.from) from.value = got.from <= pastTo.value ? got.from : ''
  } catch (e) {
    if (mine !== pastTurn || key !== pastKey.value) return
    Object.assign(past, { runs: [], count: 0, below: 0, key, error: e })
  }
  past.loading = false
}
// 시작 날짜 칸을 비우면 전체로 본다. 이미 전체였으면 조건이 같아 다시 받지 않으므로, 칸을 채우려고 한 번 받는다
function fromChanged() {
  if (REAL_YIELD) { span.value = null; return }
  if (from.value) { span.value = null; return }
  const was = span.value
  span.value = 0
  if (was === 0) loadPast(true)
}
// 실패 안내의 단추는 누르면 사라지므로 초점을 기간 단추로 옮긴다
function retryPast() {
  loadPast(true)
  nextTick(() => (chartCard.value?.querySelector?.('.chart-head .tab.on') ?? chartCard.value?.querySelector?.('.chart-head .tab'))?.focus())
}
// 보고서에서 돌아온 배치의 연속 생산은 고른 기간 밖이어도 보여 준다(서버가 준 것에 없을 때만 덧붙인다)
const pastExtra = computed(() => { if (REAL_YIELD) return null; const r = runs.value.find((x) => !isLive(x) && isReturnRun(x)); return r && !past.runs.some((x) => x.batches[0].no === r.batches[0].no) ? r : null })
const pastRuns = computed(() => hotFirst(pastExtra.value ? [...past.runs, pastExtra.value] : past.runs))
const pastStat = computed(() => { const b = pastExtra.value?.batches ?? []; return { n: past.count + b.length, low: past.below + b.filter((v) => v.yield < limit.value).length } })
// 받은 것이 지금 고른 제품과 기간의 것인지. 아니면 아직 받는 중이다
const pastReady = computed(() => !onHistory.value || (!past.loading && past.key === pastKey.value))
// 제품 목록(머리 줄), 연속 생산, 과거 이력은 따로 온다. 처음에는 셋이 다 온 뒤에만 머리 줄과 본문의 스켈레톤을 함께 걷는다
const firstLoad = skAllIn(() => catalogLoading.value || loading.value || !pastReady.value)
// 처음 들어올 때 배치 하나가 저절로 펼쳐지는 경우(알림에서 배치 번호를 달고 옴, 품질 화면의 검토 요청)에는 그 배치 카드의 값까지 온 뒤에 걷는다.
// hold는 이 화면을 감싼 화면이 아직 받는 중이라는 뜻(품질 화면의 검토 요청 목록). 그동안 목록과 카드는 보이지 않게 그려 두어 카드가 받기를 시작한다
const caseSettled = ref(null)
// 바깥 틀(품질 화면의 단계 줄)이 실패하면 배치 카드가 아예 그려지지 않아 끝났다는 알림도 오지 않는다. 그때는 기다리지 않는다
const caseWait = computed(() => !!detail.value && (detail.value.real || detail.value.kind === 'active') && !props.batchLayoutProps?.failed && caseSettled.value !== detail.value.no)
// 주소에 배치 번호가 있는데 아직 그 배치를 고르지 못했으면(탭을 옮기거나 달을 지우느라 주소를 고쳐 쓰는 중) 그것도 기다린다
// 주소의 배치가 맞는 번호 모양일 때만 기다린다. 0, 글자, 0851, 851.0 같은 값은 고르는 쪽이 받아 주지 않거나 다른 글자로 남아 끝없이 기다리게 된다
const ROUTE_BATCH = /^[1-9]\d*$/
const routeWait = computed(() => ROUTE_BATCH.test(route.query.batch ?? '') && !!data.value && !error.value && Number(picked.value) !== Number(route.query.batch))
const firstAll = skAllIn(() => catalogLoading.value || loading.value || !pastReady.value || props.hold || caseWait.value || routeWait.value, { late: true })
const caseHold = computed(() => firstAll.value && !firstLoad.value && !error.value && !(onHistory.value && past.error))
// 그래프 쪽이 처음 받는 중이면(과거 이력을 기다리는 동안 포함) 펼쳐진 배치 카드도 같이 가린다
const cardHold = computed(() => (firstAll.value || firstLoad.value) && !error.value && !(onHistory.value && past.error))
// 배치 수 글은 받는 동안 앞 값을 그대로 둔다(돌아온 연속 생산을 뺀 중간 숫자가 읽히지 않게)
const pastShown = ref({ n: 0, low: 0 })
// 달 보기: 주소에 ?month=2021-01 이 있을 때. 그 달에 걸친 연속 생산만 카드 하나에 모아 한 화면에 보여 준다
const month = ref('')
const monthRuns = computed(() => REAL_YIELD ? past.runs : runs.value.filter((r) => isReturnRun(r) || r.batches[0].start.slice(0, 10) <= to.value && (isLive(r) ? today.value : r.batches[r.batches.length - 1].end.slice(0, 10)) >= from.value)
  .sort((a, b) => a.batches[0].start.localeCompare(b.batches[0].start)))
// 숫자는 그 달에 타정을 마친 배치만 센다
const inMonth = (b) => b.state !== 'done' || !!b.end?.startsWith(month.value)
const monthStat = computed(() => { if (REAL_YIELD) return { n: past.count, low: past.below }; const b = monthRuns.value.flatMap((r) => r.batches).filter((v) => v.state === 'done' && inMonth(v)); return { n: b.length, low: b.filter((v) => v.yield < limit.value).length } })
function setMonth(m) {
  month.value = m; span.value = null; open.value = null; picked.value = null
  const [y, mo] = m.split('-').map(Number), last = iso(new Date(y, mo, 0))
  from.value = m + '-01'; to.value = REAL_YIELD ? last : last < today.value ? last : today.value
}
// 달 보기에서 나온다. 주소의 달도 같이 지워서 새로 고쳐도 돌아가지 않게 한다
function leaveMonth() {
  month.value = ''; setSpan(3)
  if (route.query.month) router.replace({ query: { ...route.query, month: undefined, code: REAL_YIELD ? code.value : undefined, ...(REAL_YIELD ? yieldSelectionQuery({ span: 3, from: '', to: '' }) : {}) } })
}
// 스켈레톤은 자료가 오기 전에 그려진다. 주소에 달이 있으면 달 보기 모양으로, 배치가 있으면 처음부터 한 줄로 그린다(자료가 온 뒤 모양이 바뀌지 않게)
const skKind = (sec) => sec.kind === 'live' && /^\d{4}-\d{2}$/.test(route.query.month ?? '') ? 'month' : sec.kind
// 달 보기의 줄은 폭에 따라 높이가 다르다(768에서 210, 360에서 196). 그려진 뒤 잰 값을 폭마다 적어 둔다(달 보기는 줄을 줄여 그리므로 화면에 보이는 높이로 잰다). 실제 줄은 두 번에 걸쳐 자리를 잡으므로 조금 기다렸다 잰다
// 달마다 연속 생산 수가 달라 높이도 다르므로 달도 열쇠에 넣는다
const monthTallKey = () => 'runs-tall:month:' + (route.query.month ?? '') + ':' + window.innerWidth
const monthBoxKey = () => 'runs-box:month:' + (route.query.month ?? '') + ':' + window.innerWidth
// 달 보기의 머리 줄은 실시간 머리 줄과 높이가 다르다(폭 390에서 216, 768에서 104). 폭마다 적어 두고 처음 보는 좁은 폭에서는 잰 값을 쓴다
const monthHeadKey = () => 'head-tall:month:' + window.innerWidth
// 처음 보는 폭의 머리 줄 높이(잰 값): 폭 360 이하 257, 390과 414에서 216, 480에서 176, 600에서 1100까지 104. 더 넓으면 실시간 머리 줄과 같다
const monthHeadFirst = () => { const w = window.innerWidth; return w <= 375 ? 257 : w <= 450 ? 216 : w <= 540 ? 176 : w <= 1150 ? 104 : 0 }
const monthHead = () => { const height = skCount(monthHeadKey(), 0, 2000) || monthHeadFirst(); return height ? { height: height + 'px', boxSizing: 'border-box', overflow: 'hidden' } : null }
// 처음 보는 폭에서는 잰 값을 쓴다(줄 210과 틀 450, 폭 480 이하에서는 196과 420). 넓은 폭(1000 초과)은 실시간 줄과 같아 따로 맞추지 않는다
const monthTall = () => window.innerWidth > 1000 ? 0 : skCount(monthTallKey(), 0, 2000) || (window.innerWidth <= 480 ? 196 : 210)
// 처음 보는 폭의 틀 높이: 폭 480 이하 420, 768까지 450, 그 위로는 잰 값(900에서 499, 1000에서 588) 사이를 이어 쓴다
const monthBoxFirst = () => { const w = window.innerWidth; return w <= 480 ? 420 : w <= 768 ? 450 : w <= 900 ? Math.round(450 + (w - 768) * 49 / 132) : Math.round(499 + (w - 900) * 89 / 100) }
const monthBox = () => { if (window.innerWidth > 1000) return null; const height = skCount(monthBoxKey(), 0, 20000) || monthBoxFirst(); return { height: height + 'px', boxSizing: 'border-box', overflow: 'hidden' } }
let monthTallTimer = 0
watch(() => !!month.value && !loading.value && !error.value && monthRuns.value.length, (ready) => {
  clearTimeout(monthTallTimer)
  if (ready) monthTallTimer = window.setTimeout(() => { const head = document.querySelector('.chartcard.month .chart-head'); if (head) skSeen(monthHeadKey(), Math.round(head.getBoundingClientRect().height), 2000); const run = document.querySelector('.chartcard.month .run'); if (!run || window.innerWidth > 1000) return; skSeen(monthTallKey(), Math.round(run.getBoundingClientRect().height), 2000); skSeen(monthBoxKey(), Math.round(run.closest('.runs').getBoundingClientRect().height), 20000) }, 400)
}, { immediate: true, flush: 'post' })
onBeforeUnmount(() => clearTimeout(monthTallTimer))
const skOne = computed(() => ROUTE_BATCH.test(route.query.batch ?? ''))
const sections = computed(() => (month.value ? [{ kind: 'month', runs: monthRuns.value }] : route.path.endsWith('/history') ? [{ kind: 'past', runs: pastRuns.value }] : [{ kind: 'live', runs: liveDisplayRuns.value }]).map((q) => ({ ...q, has: q.runs.some((r) => r.batches.some((b) => b.no === pickNo.value)), opened: open.value == null ? null : q.runs.find((r) => r.batches.some((b) => b.no === open.value)) })))
// 과거 이력의 배치는 따로 받으므로(past) 지금 제품이면 그것도 같이 찾는다
const batchesOf = (c) => [...(data.value?.products[c]?.runs ?? []), ...(c === code.value ? past.runs : [])].flatMap((r) => r.batches)
const detailBatches = () => onHistory.value ? batchesOf(code.value) : liveDisplayRuns.value.flatMap(run => run.batches)
// 분을 먼저 내림한 뒤 시간과 분으로 나눈다(따로 반올림하면 "6시간 60분"이 나온다)
const hm = (m) => { const t = Math.max(1, Math.floor(m)); return t >= 60 ? `${Math.floor(t / 60)}시간 ${t % 60}분` : `${t}분` }
// 공정 띠에 보일 배치: 지금 고른 배치
const bandBatch = computed(() => {
  if (!data.value || !pickedNo.value) return null
  if (REAL_YIELD && onHistory.value && (past.loading || past.key !== pastKey.value || past.error)) return null
  const source = REAL_YIELD && onHistory.value ? past.runs.flatMap(r => r.batches) : detailBatches()
  const b = source.find((v) => v.no === pickedNo.value)
  return b && !isYieldPlaceholder(b) ? { ...b, code: code.value } : null
})
// 타정만 값이 있다. 앞 공정은 지났다는 것만, 뒤 공정은 아직이라는 것만 적는다(레크에 타정 기록만 있다).
const bandSteps = computed(() => {
  if (isCurrentBatch(bandBatch.value)) return currentBatchSteps(selectedCardState.value?.data, bandBatch.value)
  if (selectedCardState.value) return yieldProcessSteps(selectedCardState.value.data)
  const b = bandBatch.value
  if (!b) return []
  const lim = data.value.products[b.code].limit
  if (b.state === 'planned') return ['칭량', '혼합', '타정', '코팅', '포장'].map((name) => ({ name, tone: 'wait', note: '예정' }))
  if (b.state === 'running') {
    const el = Math.max(0, (nowMin.value - new Date(b.start.replace(' ', 'T')).getTime()) / 60000)
    return [
      { name: '칭량', tone: 'done' }, { name: '혼합', tone: 'done' },
      { name: '타정', tone: 'going', value: hm(el) + '째', note: '타정 중' },
      { name: '코팅', tone: 'wait' }, { name: '포장', tone: 'wait' },
    ]
  }
  const hot = data.value.activeDeviations.includes(b.no) && b.yield < lim
  const low = b.yield < lim
  // 레크에는 타정 기록과 최종 배치 수율만 있다. 코팅과 포장이 언제 끝났는지는 없어서, 타정이 끝난 지 사흘이 넘으면 끝난 것으로 본다(가정)
  const finished = !!b.end && nowMin.value - new Date(b.end.replace(' ', 'T')).getTime() > 3 * 86400000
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
  if (!b || b.state === 'done' || isCurrentBatch(b)) return null
  if (b.state === 'running') {
    if (b.real) return { title: `Batch ${b.no}, ${b.serverState ?? '기록 없음'}` }
    const start = new Date(b.start.replace(' ', 'T')).getTime(), el = (nowMin.value - start) / 60000
    return { title: `Batch ${b.no}, 타정 ${hm(el)}째` }
  }
  return { title: `Batch ${b.no}, ${b.serverState ?? '예정'}` }
})
const chartCard = ref(null)
const fx = (v, d = 3) => v == null ? '기록 없음' : Number(v).toFixed(d)
const shortDate = value => value ? value.slice(5, 10).replace('-', '.') : '기록 없음'

// 세로 눈금: 가장 낮은 수율부터 가장 높은 수율까지. 달 보기는 그 달의 줄, 과거 이력은 진행 중인 줄과 고른 기간의 줄로 잡는다.
// 실시간 탭은 줄이 한둘뿐이라 최근 3달의 끝난 줄까지 넣어 잡는다(하한선이 위쪽 글자에 붙지 않게). 과거 이력에서 기간을 바꿔도 실시간 눈금은 그대로다
// GUTTER: 그래프 왼쪽에 하한선 딱지("하한선 97.684")가 놓이는 자리
const TOP = 22, PLOT = 84, H = 184, GUTTER = 102
const recentRuns = computed(() => {
  const d = new Date(today.value + 'T00:00'); d.setMonth(d.getMonth() - 3)
  const since = iso(d)
  return runs.value.filter((r) => !isLive(r) && (r.batches.at(-1)?.end ?? '').slice(0, 10) >= since)
})
const runLimit = r => REAL_YIELD ? r.limit : limit.value
const domain = computed(() => {
  const kind = sections.value[0].kind
  const shown = kind === 'month' ? monthRuns.value : [...liveRuns.value, ...(kind === 'live' ? recentRuns.value : pastRuns.value)]
  return yieldPlotDomain(shown, runLimit)
})
const y = (v) => TOP + ((domain.value.hi - v) / (domain.value.hi - domain.value.lo)) * PLOT
// 칸 너비는 화면 너비에 맞춘다. 넓으면 오른쪽 끝까지 펴고, 좁으면 76까지 줄인다.
const plotW = ref(0)
const displays = computed(() => new Map(sections.value.flatMap(q => q.runs.map(r => {
  const display = yieldCampaignDisplay(r.sourceRun ?? r)
  return [r, r.sourceRun ? { ...display, slots: r.batches, from: r.from, to: r.to } : display]
}))))
const displayOf = r => displays.value.get(r)
const slotsOf = r => displayOf(r).slots
const plots = computed(() => new Map(sections.value.flatMap(q => q.runs.map(r => [r, yieldPlotLayout(slotsOf(r).length, plotW.value, displayOf(r).capacity)]))))
const plotWidth = r => plots.value.get(r).width
const cw = r => plots.value.get(r).cellWidth
const x = (i, r) => plots.value.get(r).centers[i]
const lowerOf = b => REAL_YIELD ? batchLowerLimit(b) : limit.value
const below = b => belowYieldLimit(b, limit.value)
const active = b => REAL_YIELD ? b.serverState === YIELD_STATE.ACTION : below(b) && data.value.activeDeviations.includes(b.no)
const sumOf = (r) => {
  if (REAL_YIELD) return summarizeYieldCampaign(r.sourceRun ?? r)
  const done = r.batches.filter((b) => REAL_YIELD ? b.yield != null : b.state === 'done')
  const low = done.filter(below).length
  return { low, done: done.length, active: done.some(active), label: low ? `하한 아래 ${low} / ${done.length}` : !done.length ? '진행 중' : '정상' }
}
// 한 줄을 그리는 동안 요약을 여러 번 읽으므로, 화면에 있는 줄마다 한 번만 세어 둔다
const sums = computed(() => new Map(sections.value.flatMap((q) => q.runs.map((r) => [r, sumOf(r)]))))
const summary = (r) => sums.value.get(r)
// 스켈레톤이 걷히면 선이 하한선 자리의 한 줄에서 시작해 왼쪽부터 차례로 제 값으로 올라간다(또는 내려간다). grow는 시작한 뒤 흐른 초
const grow = ref(0)
let growFrame = 0
function playRise() {
  cancelAnimationFrame(growFrame)
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { grow.value = RISE_SECONDS; return }
  const began = performance.now()
  grow.value = 0
  // 끝나면 RISE_SECONDS(어느 선이든 다 끝난 값)로 둔다. 그 뒤에 더 긴 선이 덧붙어도 끝 점이 덜 간 채 남지 않는다
  const step = (now) => { const t = Math.max(0, (now - began) / 1000); if (t < growEnd.value) { grow.value = t; growFrame = requestAnimationFrame(step) } else grow.value = RISE_SECONDS }
  growFrame = requestAnimationFrame(step)
}
onBeforeUnmount(() => cancelAnimationFrame(growFrame))
const flatY = (r) => runLimit(r) != null ? y(runLimit(r)) : TOP + PLOT / 2
const yy = (b, i, r) => { const to = y(b.yield); const from = flatY(r); return from + (to - from) * riseAt(grow.value, i, slotsOf(r).length) }
// 선이 제 모양에 다 닿기 전에는 번지는 고리나 깜빡임 같은 되풀이 움직임을 시작하지 않는다
// 지금 보이는 선 가운데 점이 가장 많은 선이 끝나는 때까지만 돈다
const growEnd = computed(() => riseEnd(Math.max(1, ...sections.value.flatMap((q) => q.runs.map((r) => slotsOf(r).length)))))
const moving = computed(() => grow.value < RISE_SECONDS)
const plotSegments = r => yieldPlotSegments(slotsOf(r), (b, i) => `${x(i, r)},${yy(b, i, r)}`)
// 선 아래로 옅게 깔리는 면. 선분의 두 끝에서 바닥으로 내려 닫는다(점이 하나뿐인 선분은 면이 없다)
const BASE = TOP + PLOT + 6
const plotAreas = r => plotSegments(r).filter((s) => s.includes(' ')).map((s) => { const pts = s.split(' '); return `${s} ${pts.at(-1).split(',')[0]},${BASE} ${pts[0].split(',')[0]},${BASE}` })
// 선과 면의 색. 값이 있는 배치마다 그 자리에 색을 찍는다(이웃한 색 사이는 자연스럽게 섞인다)
const mixTone = (token, share) => 'color-mix(in srgb, var(' + token + ') ' + share + '%, var(--surface-card))'
const TONE = { good: mixTone('--action-primary', 86), goodSoft: mixTone('--action-primary', 46), bad: mixTone('--status-danger', 84), badSoft: mixTone('--status-danger', 46) }
const plotTones = (r) => {
  // 점마다 제 색을 두고, 색이 바뀌는 구간에는 옅은 색 두 곳을 더 거쳐 가게 해 보라색으로 탁해지지 않고 부드럽게 넘어간다
  const points = slotsOf(r).map((b, i) => b.yield == null ? null : { at: x(i, r) / plotWidth(r), bad: below(b) }).filter(Boolean)
  if (!points.length) return [{ at: '0', color: TONE.good }]
  const tones = []
  points.forEach((p, i) => {
    tones.push({ at: p.at.toFixed(4), color: p.bad ? TONE.bad : TONE.good })
    const next = points[i + 1]
    if (!next || next.bad === p.bad) return
    const span = next.at - p.at
    tones.push({ at: (p.at + span * 0.3).toFixed(4), color: p.bad ? TONE.bad : TONE.good })
    tones.push({ at: (p.at + span * 0.46).toFixed(4), color: p.bad ? TONE.badSoft : TONE.goodSoft })
    tones.push({ at: (p.at + span * 0.6).toFixed(4), color: next.bad ? TONE.badSoft : TONE.goodSoft })
    tones.push({ at: (p.at + span * 0.78).toFixed(4), color: next.bad ? TONE.bad : TONE.good })
  })
  return tones
}
const tipState = (b) => isYieldPlaceholder(b) ? YIELD_STATE.PLANNED : REAL_YIELD ? b.displayState ?? b.serverState ?? '상태 기록 없음' : (b.state === 'running' ? '현재 공정' : b.state === 'planned' ? '예정' : active(b) ? '조치 필요' : below(b) ? '종결' : '정상')
const tipTone = (b) => isYieldPlaceholder(b) ? 'plan' : (b.state === 'running' ? 'run' : b.state === 'planned' ? 'plan' : below(b) ? 'bad' : 'good')
const gap = (b) => lowerOf(b) == null ? null : Math.abs(b.yield - lowerOf(b)).toFixed(3)
// 묶음이 언제부터 언제까지였는지. 아직 돌고 있으면 끝을 "진행 중"으로 적는다.
function period(r) {
  if (REAL_YIELD) {
    const start = r.startedAt?.slice(0, 10).replaceAll('-', '.')
    const end = r.batches.map(b => b.end).filter(Boolean).sort().at(-1)?.slice(0, 10).replaceAll('-', '.')
    return r.history ? (end ? `타정 완료 ${end}` : '기록 없음') : [start ?? '시작 기록 없음', r.status].filter(Boolean).join(' ~ ')
  }
  const fmt = (t) => t.slice(0, 10).replace(/-/g, '.')
  const started = r.batches.filter((b) => b.state !== 'planned')
  const done = r.batches.filter((b) => b.state === 'done')
  if (!started.length) return ''
  const a = fmt(started[0].start)
  if (done.length < r.batches.length) return `${a} ~ 진행 중`
  const z = fmt(done[done.length - 1].end)
  return a === z ? a : `${a} ~ ${a.slice(0, 4) === z.slice(0, 4) ? z.slice(5) : z}`
}

let mounted = true
onBeforeUnmount(() => { mounted = false; ro?.disconnect() })
let ro, watchedPlot = null
// 그래프 칸의 폭을 잰다. 카드 폭은 그대로인데 그래프 칸만 달라지는 때(스켈레톤이 걷힐 때 등)에도 다시 재도록 그 칸 자체도 지켜본다.
// 그러지 않으면 처음에 좁게 잰 값이 남아 있다가 배치를 고를 때에야 고쳐져, 고르는 순간 칸 간격이 벌어진다
function measurePlot() {
  const el = [...(chartCard.value?.querySelectorAll('.plot') || [])].find((e) => e.offsetWidth > 0)
  if (!el) return
  if (ro && el !== watchedPlot) { if (watchedPlot) ro.unobserve(watchedPlot); ro.observe(el); watchedPlot = el }
  plotW.value = Math.max(0, el.clientWidth - GUTTER)
}
watch(() => chartCard.value, (el) => {
  ro?.disconnect(); watchedPlot = null
  if (!el) return
  ro = new ResizeObserver(measurePlot); ro.observe(el); nextTick(measurePlot)
}, { flush: 'post' })
const picked = ref(null)
const cardSelection = computed(() => {
  const batch = picked.value == null ? null : detailBatches().find(item => item.no === picked.value)
  if (batch?.filler || batch?.demoCurrent) return null
  return batch && (open.value != null || batch.state !== 'done') ? { code: code.value, batch: batch.no } : null
})
const emit = defineEmits(['rca-context'])
const selectedCard = useYieldBatchCard(cardSelection, { externalOnly: props.readOnly, external: () => props.rcaOwnerState })
watch(() => {
  const card = selectedCard.data.value
  return session.value && card?.incident?.incident_id ? JSON.stringify({ status: card.incident.status, owner: { personId: auth.user?.personId, role: role.value, version: auth.version() }, identity: { incidentId: card.incident.incident_id, code: card.code, batch: card.no } }) : null
}, value => emit('rca-context', value ? JSON.parse(value) : null), { immediate: true, flush: 'sync' })
const selectedCardState = computed(() => REAL_YIELD ? { data: selectedCard.data.value, loading: selectedCard.loading.value, error: selectedCard.error.value, current: selectedCard.current.value, refreshing: selectedCard.refreshing.value, reload: selectedCard.reload } : undefined)
const detailGap = computed(() => detail.value?.yield == null || detailLimit.value == null ? null : Math.abs(detail.value.yield - detailLimit.value).toFixed(3))
const detailLimit = computed(() => selectedCardState.value?.data?.steps.find(step => step.name === '타정')?.limit ?? (detail.value ? lowerOf(detail.value) : null))
const usualYield = computed(() => detail.value?.real ? detail.value.usual?.value ?? null : product.value?.median)
const usualLabel = computed(() => detail.value?.real ? '같은 로트 평균 수율' : '평소 수율')
const usualDifference = computed(() => usualYield.value == null || detail.value?.yield == null ? null : Math.abs(usualYield.value - detail.value.yield).toFixed(2))
const summaryInfo = computed(() => [
  { label: usualLabel.value, value: fx(usualYield.value, 2) + (usualYield.value == null ? '' : '%'),
    title: detail.value?.usual ? '이번 배치를 제외한 ' + detail.value.usual.count + '배치 평균' : undefined,
    note: usualDifference.value == null ? null : usualDifference.value + (usualYield.value > detail.value.yield ? ' 낮음' : ' 높음') },
  { label: '생산 기간', value: shortDate(detail.value?.start) + ' ~ ' + shortDate(detail.value?.end) },
])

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
// 지금 아래 카드에 나와 있는 배치. 끝난 배치의 카드를 열면 위에는 그 묶음 줄만 남겨서(alone) 두 카드가 한 화면에 보이게 한다
const pickNo = computed(() => detail.value ? detail.value.no : pendingInfo.value ? picked.value : null)
// 처음 고르는 배치: 맨 위 연속 생산에서 조치할 배치, 없으면 타정 중인 배치, 없으면 마지막으로 끝난 배치
const pickedNo = computed(() => {
  if (picked.value) return picked.value
  const top = liveRuns.value[0] ?? runs.value[0]
  if (!top) return null
  const done = top.batches.filter((b) => b.state === 'done')
  return (done.find(active) ?? (REAL_YIELD ? top.batches.find((b) => b.state === 'running') : null) ?? done[done.length - 1] ?? top.batches.find(b => !isYieldPlaceholder(b)))?.no ?? null
})
// 배치를 고르면 그 배치가 든 구역이 보이게 부드럽게 옮긴다
async function focusRun() {
  // 다음 DOM 갱신에서 단계 포커스가 소비되어도 일반 배치 스크롤이 덮어쓰지 않는다.
  const processStage = !props.readOnly && (blocksProcessScroll() || session.value && processCapaFocus(window.history.state, auth.user, { code: code.value, batch: open.value ?? route.query.batch }, selectedCard.data.value?.incident?.incident_id))
  const stageFocus = props.readOnly && (hasPendingCapaFocus(window.history.state, { ...route.query, docNo: route.query.capaRcaDoc }) || session.value && yieldWorkflowFocusMatches(window.history.state?.qaServerWorkflowFocus, auth.user, { code: code.value, batch: open.value ?? route.query.batch }, selectedCard.data.value?.incident?.incident_id))
  await nextTick()
  if (stageFocus || processStage || !props.readOnly && blocksProcessScroll()) return
  const sec = sections.value.find((q) => q.has)
  if (!sec || sec.kind !== 'past') window.scrollTo({ top: 0, behavior: 'smooth' })
  else document.querySelector('[data-sec="past"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
// QA의 명시적인 분석 확인 요청에서만 카드를 펼친다. 공정 선택·스크롤 동작은 그대로 둔다.
async function revealBatch(no) {
  const batch = batchesOf(code.value).find(b => String(b.no) === String(no))
  if (!batch || batch.state !== 'done') return false
  picked.value = batch.no
  open.value = batch.no
  await nextTick()
  return true
}
defineExpose({ revealBatch })
function selectionQuery(no) {
  const same = String(route.query.batch) === String(no) && route.query.code === code.value
  return { ...(same ? route.query : withoutCapaContext(route.query)), code: code.value, batch: no, submission: same ? route.query.submission : undefined, cause: same ? route.query.cause : undefined, analysis: same ? route.query.analysis : undefined,
    monitoringRun: undefined, monitoringResult: undefined, ...monitoringSelectionContext(data.value, props.monitoringContext, code.value, no) }
}
function closeSelection() {
  clearProcessReturn()
  open.value = null
  if (props.readOnly) router.replace({ query: selectionQuery(undefined) })
}
function toggle(b) {
  if (!b || isYieldPlaceholder(b)) return
  if ((b.filler || b.demoCurrent) && !isCurrentBatch(b)) return // 결과가 있는 시연 배치는 서버 카드가 없으므로 기존 비선택 상태를 유지한다
  clearProcessReturn()
  picked.value = b.no
  if (b.state === 'done' || isCurrentBatch(b)) open.value = open.value === b.no ? null : b.no
  else open.value = null
  if (open.value || b.state !== 'done') focusRun()
  // 주소에 남은 배치 번호가 지금 고른 배치와 다르면 지운다. 남겨 두면 알림에서 그 주소로 다시 올 때 카드가 안 바뀐다
  if (props.readOnly || isCurrentBatch(b)) router.replace({ query: selectionQuery(open.value || !isCurrentBatch(b) && b.state !== 'done' ? b.no : undefined) })
  else if (route.query.batch && String(route.query.batch) !== String(b.no)) router.replace({ query: { ...route.query, batch: undefined } })
}
function pick(c) {
  clearProcessReturn()
  code.value = c; open.value = null; picked.value = null
  if (REAL_YIELD) { router.replace({ query: { ...route.query, code: c, batch: undefined } }); return }
  // 달 보기는 주소가 제품을 정하므로 주소도 같이 바꾼다
  if (props.readOnly) router.replace({ query: { ...withoutCapaContext(route.query), code: c, batch: undefined, submission: undefined, cause: undefined, analysis: undefined } })
  else if (route.query.month) router.replace({ query: { ...route.query, code: c } })
}
// 묶음을 누르면 그 묶음에서 먼저 봐야 할 배치를 연다: 조치할 일탈, 없으면 하한 아래, 없으면 마지막으로 끝난 배치
function openRun(r) {
  if (r.filler) return // 화면을 채우는 만든 줄은 서버에 카드가 없어 열지 않는다
  clearProcessReturn()
  const done = r.batches.filter((b) => b.state === 'done')
  const target = done.find(active) ?? done.find(below) ?? done[done.length - 1]
  // 끝난 배치가 아직 없으면 지금 도는 배치(없으면 첫 배치)를 고른 것으로 친다
  if (!target) return toggle(r.batches.find((b) => b.state === 'running') ?? r.batches[0])
  open.value = r.batches.some((b) => b.no === open.value) ? null : target.no
  picked.value = target.no
  if (props.readOnly) router.replace({ query: selectionQuery(open.value ?? undefined) })
  focusRun()
}

// 펼친 배치의 내용. 모든 값이 자료에서 나온다.
const detail = computed(() => {
  if (!open.value || !product.value) return null
  const b = detailBatches().find((v) => v.no === open.value)
  if (!b) return null
  if (isCurrentBatch(b)) return { ...b, currentProcess: true, kind: 'current', verdict: '현재 공정' }
  if (b.real) return yieldBatchDetail(b, selectedCardState.value?.data)
  const kind = active(b) ? 'active' : below(b) ? 'closed' : 'ok'
  return {
    ...b, kind, verdict: { active: '수율 일탈', closed: '일탈 완료', ok: null }[kind],
  }
})

// 발생 보고서를 승인한다. 승인하면 곧바로 RCA Agent가 돈다(새로 고쳐서 멈췄을 때는 RCA 분석하기 단추로 다시 돌린다)
const rcaRunning = computed(() => agent.running && Number(agent.batch) === detail.value?.no)
const approvingIncident = ref(false)
async function approve(no) {
  if (props.readOnly || REAL_INCIDENT_REPORT || detail.value?.real || approvingIncident.value) return
  const selectedCode = code.value
  approvingIncident.value = true
  try {
    const report = await api.incidentReport(no)
    if (!mounted || !report || report.incidentApproved || props.readOnly || code.value !== selectedCode || open.value !== no || String(report.code) !== selectedCode) return
    const approved = await api.approveIncidentReport(report)
    if (!mounted || props.readOnly || code.value !== selectedCode || open.value !== no) return
    flow.confirmed = true
    toast.show('ok', approved.doneToast)
    if (approved.startAgent) agent.start(approved.startAgent)
  } catch (error) { toast.show('fail', toastFor(error, globalThis.navigator?.onLine !== false)) }
  finally { approvingIncident.value = false }
}
// 승인하기, RCA 분석 중, RCA 분석하기는 같은 자리에서 바뀌는 단추다. 초점이 그 단추에 있었으면 바뀐 단추로 옮겨 준다
const rcaBtn = ref(null) // 연속 생산 줄을 도는 v-for 안이라 배열로 온다(열린 카드는 하나)
const rcaEl = () => [rcaBtn.value].flat()[0]
watch([rcaRunning, () => flow.confirmed, () => flow.analysed], async () => {
  if (!rcaEl() || document.activeElement !== rcaEl()) return
  await nextTick()
  rcaEl()?.focus()
})
// 배치 카드가 열려 있는 동안에는 그 배치가 든 연속 생산만 남긴다. 접으면 다시 다 보인다
const alone = (sec, r) => !sec.opened || sec.opened === r
const route = useRoute()
// (route를 쓰므로 선언 뒤에 둔다. 앞에 두면 화면이 열릴 때마다 오류가 나 실패 안내가 뜬다)
// 그래프가 새로 보일 때마다 편다: 스켈레톤이 걷힐 때, 제품을 바꿀 때, 실시간과 과거 이력을 오갈 때, 달이나 기간을 바꿀 때, 과거 이력 자료가 도착할 때
// 다만 같은 화면에서 자료만 다시 받은 것(승인 뒤 새로 고침 같은 것)이면 다시 펴지 않는다. 전면 알림에서 확인하러 오면 한 번 더 편다
const chartShown = () => !loading.value && !firstAll.value && (!onHistory.value || pastReady.value)
// 이 화면이 마지막으로 보던 주소. 실시간과 과거 이력은 같은 화면이 주소만 바꿔 쓰므로 따라가며 기억한다
let chartPath = route.path
watch([chartShown, code, () => route.path, () => route.query.month, () => past.key], ([shown]) => {
  if (/\/monitoring(\/history)?$/.test(route.path)) chartPath = route.path
  if (!shown) return
  if (shouldPlayChart(JSON.stringify([route.path, code.value, route.query.month ?? null, past.key ?? null]))) playRise()
  // 펴지 않기로 했는데 선이 아직 시작 자리(하한선 위 한 줄)에 있으면 바로 끝 모양으로 둔다. 같은 주소에서 화면만 다시 만들어진 경우다
  else if (!growFrame && grow.value === 0) grow.value = RISE_SECONDS
}, { immediate: true, flush: 'post' })
watch(() => chartReplay.asked, () => {
  if (chartShown()) playRise()
  else chartReplay.played = null
}, { flush: 'post' })
const router = useRouter()
onBeforeUnmount(() => leaveChart(chartPath, router.currentRoute.value.path))
// 배치 카드 머리의 유사 사례 고르기에 쓰는 값. 배치 카드(BatchCase)가 받은 것을 올려 준다(호출은 한 번)
const batchCase = reactive({})
watch(() => [route.query.span, route.query.from, route.query.to], () => {
  if (!REAL_YIELD) return
  const selection = readYieldSelection(route.query)
  span.value = selection.span; from.value = selection.from; to.value = selection.to
})
watch([span, from, to], () => {
  if (!REAL_YIELD || !onHistory.value) return
  router.replace({ query: { ...route.query, code: code.value, ...yieldSelectionQuery({ span: span.value, from: from.value, to: to.value }) } })
}, { flush: 'post' })
watch(pastKey, () => loadPast(), { immediate: true })
watch([pastStat, pastReady], () => { if (pastReady.value) pastShown.value = pastStat.value }, { immediate: true })
function receiveBatchCase(record) {
  if (!detail.value) return
  if (record?.real && (record.code !== code.value || record.no !== String(detail.value.no))) return
  batchCase[detail.value.no] = record
}
const normalSection = computed(() => !props.batchLayoutProps?.loading && !props.batchLayoutProps?.failed && !props.batchLayoutProps?.request && normalBatchSection(detail.value, selectedCardState.value, detailLimit.value, batchCase[detail.value?.no]))
// 실제 자료는 서버가 준 단계를 쓰고, 목데이터는 생긴 단계만(일탈 발생, 승인하면 RCA, 보내면 CAPA) 한 줄씩 늘린다
const processStages = computed(() => props.readOnly || !detail.value || detail.value.currentProcess ? [] : detail.value.real ? processTimelineStages(detail.value, selectedCardState.value, batchCase[detail.value.no]) : mockProcessStages(detail.value.kind, flow))
// 실제 서버 카드: 사건 상태가 발생 보고서 단계를 지났으면 이미 승인된 것이다
const serverApproved = computed(() => !!detail.value?.real && !!selectedCardState.value?.data?.workflow?.status && !/^발생보고서/.test(selectedCardState.value.data.workflow.status))
// 승인한 뒤 서버의 RCA가 도는 동안. 첫 진행을 받기 전(RCA 진행 중인데 아직 스냅샷이 없을 때)도 도는 것으로 본다. 연결이 끊겼거나 실패했으면 아니다
const serverRcaRunning = computed(() => {
  const data = serverApproved.value ? selectedCardState.value.data : null
  if (!data?.rca) return false
  return !!data.rca.running || data.incident?.status === 'RCA 진행 중' && !data.rca.snapshot && !data.rca.error && !['missing', 'denied', 'error'].includes(data.rca.connection)
})
const incidentApproved = computed(() => !detail.value?.real && (!!batchCase[detail.value?.no]?.rcaWorkflow?.status || incidentIsApproved(batchCase[detail.value?.no]?.incidentIdentity)))
const incidentReportTarget = computed(() => {
  if (detail.value?.real) return serverIncidentTarget(selectedCardState.value?.data, route, props.readOnly) ?? detail.value.actions.reportTo
  if (props.readOnly) return null
  const report = batchCase[detail.value?.no]?.incidentIdentity
  return report ? reportNavigationTarget(report, '/reports/' + report.batch, { path: route.path, query: { ...route.query, code: code.value, batch: String(detail.value.no), month: month.value || undefined, from: from.value, to: to.value, span: span.value == null ? undefined : String(span.value) } }, {}, 'incident') : { path: '/reports/' + detail.value?.no, query: { code: code.value } }
})
function blocksProcessScroll() {
  const selection = { code: code.value, batch: open.value }
  return processFocus.blocksBatchScroll(window.history.state, selection) || incidentFocus.blocksBatchScroll(window.history.state, selection)
}
const processReportTarget = computed(() => {
  if (detail.value?.real) return yieldRcaTargets(selectedCardState.value?.data, route, props.readOnly, auth.user?.personId).report
  const report = batchCase[detail.value?.no]?.reportIdentity
  return report ? reportNavigationTarget(report, '/reports/' + report.batch + '/rca', { path: route.path, query: { ...route.query, code: code.value, batch: String(detail.value.no), month: month.value || undefined, from: from.value, to: to.value, span: span.value == null ? undefined : String(span.value) } }) : null
})
const processAnalysisTarget = computed(() => {
  if (detail.value?.real) return yieldRcaTargets(selectedCardState.value?.data, route, props.readOnly, auth.user?.personId).analysis
  const report = batchCase[detail.value?.no]?.reportIdentity
  return report && processReportTarget.value ? { ...processReportTarget.value, path: '/rca/' + report.batch } : null
})
function clearProcessReturn() {
  if (props.readOnly) return
  processFocus.reset(); incidentFocus.reset(); returnBatch.value = null
  if (window.history.state?.processRcaFocus || window.history.state?.processIncidentFocus) {
    const state = { ...window.history.state }; delete state.processRcaFocus; delete state.processIncidentFocus
    window.history.replaceState(state, '')
  }
}
function focusProcessRca({ identity, element }) {
  if (props.readOnly || !['/monitoring', '/monitoring/history'].includes(route.path)) return
  const state = processFocus.consume(window.history.state, { code: code.value, batch: open.value }, identity, element?.isConnected)
  if (!state) return
  window.history.replaceState(state, '')
  element.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
  element.focus({ preventScroll: true })
}
function focusProcessIncident({ identity, element }) {
  if (props.readOnly || !['/monitoring', '/monitoring/history'].includes(route.path)) return
  const state = incidentFocus.consume(window.history.state, { code: code.value, batch: open.value }, identity, element?.isConnected)
  if (!state) return
  window.history.replaceState(state, '')
  element.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
  element.focus({ preventScroll: true })
}
function openProcessRcaReturn() {
  if (props.readOnly) return false
  const incidentTarget = processIncidentSelection(data.value, route, window.history.state)
  const target = incidentTarget ?? processRcaSelection(data.value, route, window.history.state)
  if (!target) return !!returnBatch.value && (processFocus.blocksBatchScroll(window.history.state, route.query) || incidentFocus.blocksBatchScroll(window.history.state, route.query))
  if (target.path !== route.path) {
    router.replace({ path: target.path, query: route.query, state: incidentTarget ? { processIncidentFocus: target.identity } : { processRcaFocus: target.identity } })
    return true
  }
  code.value = target.identity.code
  returnBatch.value = { code: code.value, batch: Number(target.identity.batch) }
  if (target.month && month.value !== target.month) setMonth(target.month)
  else if (!target.month) month.value = ''
  if (target.period) { from.value = target.period.from; to.value = target.period.to; span.value = target.period.span }
  picked.value = Number(target.identity.batch); open.value = picked.value
  return true
}
function openFromQuery() {
  if (REAL_YIELD) {
    if (data.value?.products[route.query.code]) code.value = String(route.query.code)
    const no = route.query.batch ? String(route.query.batch) : null
    picked.value = no
    const b = detailBatches().find(item => String(item.no) === no && (!item.filler || isCurrentBatch(item)))
    if (!b) picked.value = null
    open.value = b && (b.state === 'done' || isCurrentBatch(b)) ? b.no : null
    const m = /^\d{4}-\d{2}$/.test(route.query.month ?? '') ? route.query.month : ''
    if (m && month.value !== m) setMonth(m)
    return
  }
  if (!data.value) return
  if (openProcessRcaReturn()) return
  if (props.readOnly && data.value.products[route.query.code]) code.value = String(route.query.code)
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
  const candidates = route.query.code ? codes.value.filter((k) => k === String(route.query.code)) : codes.value
  const c = candidates.find((k) => data.value.products[k].runs.some((r) => r.batches.some((b) => b.no === no)))
  // 자료에 없는 배치 번호는 주소에서 지운다. 배치와 달이 같이 있으면 배치를 따르고 달은 지운다
  if (!c) return router.replace({ query: { ...route.query, batch: undefined } })
  if (m) return router.replace({ query: { ...route.query, month: undefined, code: undefined } })
  if (props.readOnly && !route.query.code) return router.replace({ query: { ...route.query, code: c } })
  if (month.value) leaveMonth()
  code.value = c
  // 그 배치가 든 연속 생산이 있는 탭으로 맞춘다(진행 중이면 수율 대시보드, 끝났으면 과거 이력)
  const want = (props.readOnly ? '/qa' : '') + (liveRuns.value.some((r) => r.batches.some((b) => b.no === no)) ? '/monitoring' : '/monitoring/history')
  if (route.path !== want) return router.replace({ path: want, query: route.query })
  // 끝난 배치만 카드를 연다. 타정 중이거나 시작 전인 배치는 값이 없으므로 고르기만 한다
  const b = data.value.products[c].runs.flatMap((r) => r.batches).find((v) => v.no === no)
  if (isYieldPlaceholder(b)) {
    picked.value = null; open.value = null
    return router.replace({ query: { ...route.query, batch: undefined } })
  }
  const sameSelection = picked.value === no && open.value === no
  picked.value = no; open.value = b.state === 'done' || isCurrentBatch(b) ? no : null
  // 끝난 연속 생산의 배치인데 지금 기간 밖이면 기간을 전체로 넓힌다
  const own = data.value.products[c].runs.find((r) => r.batches.some((v) => v.no === no))
  if (!isLive(own) && span.value !== 0 && !(own.batches[0].start.slice(0, 10) <= pastTo.value && own.batches[own.batches.length - 1].end.slice(0, 10) >= from.value)) setSpan(0)
  if (!sameSelection) focusRun()
}
// 탭을 옮기면 펼친 카드를 비운 뒤 주소를 다시 읽는다. 주소에 배치가 있으면 그 카드가 다시 열린다
watch([() => route.query.code, () => route.query.batch, () => route.query.month], () => { if (REAL_YIELD) openFromQuery() }, { immediate: true })
watch([data, () => past.key], () => { if (REAL_YIELD && route.query.batch) openFromQuery() })
watch([data, () => route.path, () => route.query.batch, () => route.query.month, () => route.query.code], (now, old) => {
  if (REAL_YIELD) {
    if (old && now[1] !== old[1]) { open.value = null; picked.value = null; if (route.query.batch) openFromQuery() }
    return
  }
  if (old && now[1] !== old[1]) { open.value = null; picked.value = null }
  openFromQuery()
})
watch(open, (v) => { if (!props.readOnly && v == null && route.query.batch) router.replace({ query: { ...route.query, batch: undefined } }) })
// 기간이나 달을 바꿔 고른 배치가 화면의 목록에서 빠지면 카드도 닫는다
watch([sections, pastReady], ([ss]) => {
  // 과거 이력을 받는 동안에는 목록이 비어 있으므로 닫지 않는다
  // 받기에 실패했을 때도 닫지 않는다(다시 불러오면 그 카드가 그대로 있어야 한다)
  if (loading.value || !pastReady.value || (onHistory.value && past.error)) return
  if (picked.value != null && !ss.some((q) => q.runs.some((r) => r.batches.some((b) => b.no === picked.value)))) { open.value = null; picked.value = null }
})
// 최초 응답이나 기간 전환으로 그래프가 생긴 뒤 실제 표시 폭을 다시 읽는다.
watch([sections, loading, () => past.loading], measurePlot, { flush: 'post' })
// 처음에는 아무 배치도 펼치지 않는다. 배치를 누르거나 알림에서 배치 번호를 달고 들어왔을 때만 펼친다
// 다음에 같은 줄 수만큼 스켈레톤을 그리려고, 다 받은 뒤의 줄 수를 적어 둔다
watch(() => sections.value.map((sec) => [sec.kind, sec.runs.length, !loading.value && !error.value && (sec.kind !== 'past' || (pastReady.value && !past.error))]), (list) => list.forEach(([kind, n, ready]) => ready && skSeen('runs:' + kind, n)), { immediate: true })
</script>

<template>
  <TopBar>
    <template #middle>
      <nav class="pagetabs" aria-label="수율 대시보드 화면">
        <RouterLink :to="{ path: readOnly ? '/qa/monitoring' : '/monitoring', query: REAL_YIELD ? route.query : undefined }" :class="{ on: !route.path.endsWith('/history') }">수율 대시보드</RouterLink>
        <RouterLink :to="{ path: readOnly ? '/qa/monitoring/history' : '/monitoring/history', query: REAL_YIELD ? route.query : undefined }" :class="{ on: route.path.endsWith('/history') }">과거 이력 조회</RouterLink>
      </nav>
    </template>
  </TopBar>
  <div ref="chartCard" class="body" :class="{ fit: month && !pickNo }" :style="{ '--fit': fitScale }">
    <!-- 탭마다 구역 하나: 실시간(아직 끝나지 않은 연속 생산)이나 과거 이력(날짜로 찾아본다). 제품은 수율 대시보드 탭에서 고른 것이 과거 이력에도 이어진다 -->
    <template v-for="sec in sections" :key="sec.kind">
    <section class="card chartcard" :class="sec.kind" :data-sec="sec.kind" :style="{ order: sec.kind === 'past' ? 3 : 1 }">
      <!-- 제품 목록과 하한선도 서버에서 온다. 받기 전에는 머리 줄 전체가 스켈레톤이다 -->
      <header v-if="catalogLoading || firstAll" class="chart-head" :style="skKind(sec) === 'month' ? monthHead() : null" aria-hidden="true">
        <template v-if="sec.kind === 'past'">
          <Sk class="sk-h2" w="78px" h="30px" /><Sk w="57px" h="23px" />
          <span class="sk-tabs"><Sk v-for="i in 4" :key="i" w="47px" h="34px" /></span>
          <Sk w="276px" h="32px" /><Sk class="sk-end" w="51px" h="27px" />
        </template>
        <template v-else>
          <Sk class="sk-h2" w="56px" h="30px" />
          <span class="sk-tabs"><Sk v-for="i in 3" :key="i" w="76px" h="34px" /></span>
          <span class="legend"><Sk v-for="i in (sec.kind === 'live' ? 5 : 4)" :key="i" w="64px" h="21px" /></span>
        </template>
      </header>
      <header v-else-if="sec.kind === 'month'" class="chart-head">
        <h2 class="num">{{ month.slice(0, 4) }}년 {{ Number(month.slice(5)) }}월</h2>
        <div class="tabs" role="tablist" aria-label="제품">
          <button v-for="c in codes" :key="c" type="button" role="tab" :aria-selected="code === c" :title="data?.products[c]?.name" class="tab" :class="{ on: code === c }" @click="pick(c)">Code {{ c }}</button>
        </div>
        <span v-if="!error" class="pstat num"><b>{{ monthStat.n }}</b>배치<template v-if="monthStat.low">, 하한 아래 <b class="red">{{ monthStat.low }}</b></template></span>
        <span class="legend">
          <span><i class="lg act"></i>조치 필요</span>
          <span><i class="lg closed"></i>종결</span>
          <span><i class="lg ok"></i>정상</span>
          <span v-if="limit != null || runs.some(r => r.limit != null)"><i class="lg dash"></i>하한선</span>
        </span>
        <button type="button" class="tab leave" @click="leaveMonth">전체 보기</button>
      </header>
      <header v-else-if="sec.kind === 'live'" class="chart-head">
        <h2>실시간</h2>
        <div class="tabs" role="tablist" aria-label="제품">
          <button v-for="c in codes" :key="c" type="button" role="tab" :aria-selected="code === c" :title="data?.products[c]?.name" class="tab" :class="{ on: code === c }" @click="pick(c)">Code {{ c }}</button>
        </div>
        <span class="legend">
          <span><i class="lg act"></i>조치 필요</span>
          <span><i class="lg closed"></i>종결</span>
          <span><i class="lg ok"></i>정상</span>
          <span v-if="REAL_YIELD"><i class="lg going"></i>현재 공정</span>
          <span v-if="limit != null || runs.some(r => r.limit != null)"><i class="lg dash"></i>하한선</span>
        </span>
      </header>
      <header v-else class="chart-head">
        <h2>과거 이력</h2>
        <span v-if="code" class="pcode num">Code {{ code }}</span>
        <div class="tabs" aria-label="기간">
          <button v-for="m in [3, 6, 12, 0]" :key="m" type="button" class="tab" :class="{ on: span === m }" :aria-pressed="span === m" @click="clearProcessReturn(); setSpan(m)">{{ m ? (m === 12 ? '1년' : m + '달') : '전체' }}</button>
        </div>
        <label class="dates num"><input v-model.lazy="from" type="date" :max="to" aria-label="조회 시작 날짜" @change="clearProcessReturn(); fromChanged()" /><i>~</i><input v-model.lazy="to" type="date" :min="from" :max="REAL_YIELD ? undefined : today" aria-label="조회 끝 날짜" @change="clearProcessReturn(); span = REAL_YIELD ? null : span === 0 ? 0 : null" /></label>
        <!-- 겉 요소는 늘 두어야 처음 채워질 때도 화면 낭독기가 읽는다 -->
        <span class="pstat num" :class="{ stale: !pastReady }" role="status"><template v-if="!error && !past.error && past.key"><b>{{ pastShown.n }}</b>배치<template v-if="pastShown.low">, 하한 아래 <b class="red">{{ pastShown.low }}</b></template></template></span>
      </header>

      <div v-if="loading || firstLoad || caseHold || (onHistory && !pastReady && (!past.key || !past.runs.length))" class="runs" :class="{ one: sec.opened || !!detail || skOne }" :style="skKind(sec) === 'month' ? monthBox() : null" aria-busy="true"><ChartSk v-for="i in ((caseHold && sec.opened) || skOne ? 1 : skCount('runs:' + skKind(sec), skKind(sec) === 'past' ? 1 : 2))" :key="i" :n="sec.kind === 'live' ? 6 + i * 2 : 10" :seed="i + (sec.kind === 'live' ? 0 : 1)" :flat="skKind(sec) === 'month'" :tall="skKind(sec) === 'month' ? monthTall() : 0" /></div>
      <LoadFail v-if="!(loading || firstLoad) && error" :error="error" @retry="reload" />
      <LoadFail v-else-if="!(loading || firstLoad) && onHistory && past.error" :error="past.error" @retry="retryPast" />
      <p v-else-if="!(loading || firstLoad || caseHold || (onHistory && !pastReady && (!past.key || !past.runs.length))) && !sec.runs.length" class="norun">{{ sec.kind === 'live' ? '진행 중인 연속 생산이 없습니다' : sec.kind === 'month' ? '이 달에 연속 생산이 없습니다' : '이 기간에 끝난 연속 생산이 없습니다' }}</p>

      <!-- 다시 받는 동안에는 앞 목록을 흐리게 남겨 높이가 튀지 않게 하고, 누르지 못하게 한다 -->
      <div v-else-if="!(loading || firstLoad || (onHistory && !pastReady && (!past.key || !past.runs.length)))" class="runs" :class="{ stale: onHistory && !pastReady, held: caseHold }" :aria-busy="caseHold || (onHistory && !pastReady)" :inert="caseHold || (onHistory && !pastReady)">
        <article v-for="r in sec.runs" v-show="alone(sec, r)" :key="r.id ?? r.from" :data-run="r.from" class="run" :class="{ open: sec.opened === r || r.batches.some((b) => b.no === pickNo) }">
          <div class="row">
            <button type="button" class="info" :disabled="!r.batches.length" :aria-label="'Batch ' + r.from + '부터 ' + r.to + (r.filler ? '' : ' 열기')" :aria-disabled="r.filler || undefined" @click="openRun(r)">
              <p><b>Batch {{ r.from === r.to ? r.from : r.from + '~' + r.to }}</b></p>
              <time class="when num">{{ period(r) }}</time>
              <span v-if="summary(r).active" class="chip danger">조치 필요</span>
              <span v-else-if="!summary(r).done" class="chip">진행 중</span>
              <span v-else-if="summary(r).low" class="chip">종결</span>
              <span v-else class="chip ok">{{ summary(r).label }}</span>
            </button>
            <div class="plot">
              <span v-if="runLimit(r) != null" class="limit-tag num" :style="{ top: y(runLimit(r)) - 12 + 'px' }">하한선 {{ fx(runLimit(r)) }}</span>
              <div class="canvas" :style="{ width: plotWidth(r) + 'px' }">
                <!-- 차트가 펴지는 동안 프레임마다 바뀌는 값은 이 틀 안에서만 읽는다(화면 전체가 프레임마다 다시 그려지지 않게) -->
                <PlotScope>
                <svg :width="plotWidth(r)" :height="H" :class="{ moving }" role="group" :aria-label="'Batch ' + displayOf(r).from + '부터 ' + displayOf(r).to + '까지 타정 수율'">
                  <defs>
                    <!-- 색은 가로로 배치마다 정한다: 하한 아래는 붉게, 정상은 푸르게. 세로로는 아래로 갈수록 옅어진다 -->
                    <linearGradient :id="'ytone-' + r.from" gradientUnits="userSpaceOnUse" x1="0" :x2="plotWidth(r)" y1="0" y2="0"><stop v-for="tone in plotTones(r)" :key="tone.at" :offset="tone.at" :stop-color="tone.color" /></linearGradient>
                    <linearGradient :id="'yfade-' + r.from" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--text-on-accent)" stop-opacity="0.3" /><stop offset="0.45" stop-color="var(--text-on-accent)" stop-opacity="0.14" /><stop offset="1" stop-color="var(--text-on-accent)" stop-opacity="0.02" /></linearGradient>
                    <mask :id="'ymask-' + r.from" maskUnits="userSpaceOnUse" x="0" y="0" :width="plotWidth(r)" :height="H"><rect x="0" :y="TOP - 10" :width="plotWidth(r)" :height="PLOT + 16" :fill="'url(#yfade-' + r.from + ')'" /></mask>
                  </defs>
                  <polygon v-for="(area, areaIndex) in plotAreas(r)" :key="'a' + areaIndex" :points="area" class="area" :fill="'url(#ytone-' + r.from + ')'" :mask="'url(#ymask-' + r.from + ')'" />
                  <line v-if="runLimit(r) != null" x1="0" :x2="plotWidth(r)" :y1="y(runLimit(r))" :y2="y(runLimit(r))" class="limit-line" />
                  <polyline v-for="(segment, segmentIndex) in plotSegments(r)" :key="segmentIndex" :points="segment" class="yline" :style="{ stroke: 'url(#ytone-' + r.from + ')' }" />
                  <g
v-for="(b, i) in slotsOf(r)" :key="b.no" class="b" :class="[b.state, { 'yield-placeholder': isYieldPlaceholder(b), off: !isYieldPlaceholder(b) && month && !inMonth(b), sel: !isYieldPlaceholder(b) && b.no === open, pick: !isYieldPlaceholder(b) && b.no === pickedNo, act: active(b), low: below(b) && !active(b) }]"
                    :tabindex="isYieldPlaceholder(b) ? null : 0" :role="isYieldPlaceholder(b) ? 'img' : 'button'" :aria-disabled="(b.filler || b.demoCurrent) && !isCurrentBatch(b) || undefined" :aria-label="'Batch ' + b.no + (isYieldPlaceholder(b) ? ', 미수신' : b.yield != null ? ', 수율 ' + fx(b.yield) : '')"
                    @click="toggle(b)" @keydown.enter="toggle(b)" @keydown.space.prevent="toggle(b)" @mouseenter="hoverOn(b, $event)" @mouseleave="hover = null" @focus="hoverOn(b, $event)" @blur="hover = null">
                    <rect class="hit" :x="i * cw(r) + 3" y="0" :width="cw(r) - 6" :height="H" rx="14" />
                    <template v-if="b.yield != null">
                      <line v-if="!below(b) && TOP + PLOT + 8 - y(b.yield) > 16" class="drop" :x1="x(i, r)" :x2="x(i, r)" :y1="yy(b, i, r)" :y2="TOP + PLOT + 8" />
                      <template v-if="active(b)">
                        <circle class="wave" :cx="x(i, r)" :cy="yy(b, i, r)" r="7" />
                      </template>
                      <circle class="halo" :cx="x(i, r)" :cy="yy(b, i, r)" r="13" />
                      <circle class="pt" :cx="x(i, r)" :cy="yy(b, i, r)" :r="active(b) ? 6 : 5" />
                      <text :x="x(i, r)" :y="TOP + PLOT + 28" text-anchor="middle" class="val num" :class="{ lowv: below(b) }">{{ b.yield.toFixed(2) }}</text>
                    </template>
                    <template v-if="b.state !== 'done'">
                      <line v-if="isYieldPlaceholder(b) || b.state === 'planned'" :x1="x(i, r)" :x2="x(i, r)" :y1="TOP" :y2="TOP + PLOT + 8" class="stem" />
                      <text :x="x(i, r)" :y="TOP + 16" text-anchor="middle" class="st" :class="b.state">{{ b.state === 'running' ? '현재 공정' : '' }}</text>
                    </template>
                    <circle class="tag" :cx="x(i, r)" :cy="H - 24" r="20" />
                    <text :x="x(i, r)" :y="H - 19" text-anchor="middle" class="no num">{{ b.no }}</text>
                  </g>
                </svg>
                </PlotScope>
                <!-- 풍선 자리는 스크롤마다 바뀐다. 이 틀 안에서만 읽어 화면 전체가 다시 그려지지 않게 한다 -->
                <PlotScope>
                <template v-for="{ b, left, width, top } in tipOf(r)" :key="'t' + b.no">
                  <div
class="tip btip"
                    :style="{ position: 'fixed', left: left + 'px', width: width + 'px', top: top + 'px', transform: 'translateY(-50%)' }">
                    <p class="btip-hd"><b class="num">Batch {{ b.no }}</b><em :class="tipTone(b)">{{ tipState(b) }}</em></p>
                    <template v-if="b.yield != null">
                      <p><span>타정 수율</span><b class="num" :class="{ bad: below(b) }">{{ fx(b.yield) }}</b></p>
                      <p><span>하한</span><b class="num" :title="b.history ? '연속 생산 하한' : undefined">{{ fx(lowerOf(b)) }}</b></p>
                      <p v-if="lowerOf(b) != null"><span>차이</span><b class="num" :class="below(b) ? 'bad' : 'good'">{{ below(b) ? '-' : '+' }}{{ gap(b) }}</b></p>
                    </template>
                    <p v-else><span>타정 수율</span><b class="none">{{ b.state === 'running' ? '타정이 끝나면 나옴' : isYieldPlaceholder(b) || b.state === 'planned' ? '아직 시작 전' : '기록 없음' }}</b></p>
                  </div>
                </template>
                </PlotScope>
              </div>
            </div>
          </div>

        </article>
      </div>
    </section>
    </template>

    <!-- 고른 배치: 위의 줄과 떨어진 따로 된 카드 -->
    <slot name="selection-status" :record-state="selectedCardState" />
    <section v-if="(detail || pendingInfo) && !(month && !picked)" class="card pickedcard" :class="{ held: cardHold }" :aria-busy="cardHold || undefined" :style="{ order: route.path.endsWith('/history') && !month ? 4 : 2 }">
          <!-- 타정 중이거나 예정인 배치를 골랐을 때: 값이 아직 없다는 것을 알린다 -->
          <div v-if="pendingInfo" class="pending">
            <b>{{ pendingInfo.title }}</b>
            <Sk v-if="selectedCardState?.loading" h="56px" />
              <LoadFail v-else-if="selectedCardState?.error" :error="selectedCardState.error" @retry="selectedCard.reload" />
              <div v-else class="steps inpanel" :tabindex="normalSection || detail.currentProcess ? 0 : undefined" aria-label="이 배치의 공정">
                <template v-for="(st, i) in bandSteps" :key="st.name">
                  <i v-if="i" class="conn" :class="{ on: ['done', 'going', 'alert', 'low'].includes(st.tone) }" aria-hidden="true"></i>
                  <div class="step" :class="st.tone">
                    <span class="mark">
                      <i v-if="st.tone === 'alert'" class="ping" aria-hidden="true"></i>
                      <svg v-if="st.tone === 'done' || st.tone === 'low'" width="12" height="10" viewBox="0 0 12 10" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 5.2l3 3 6-6.4" /></svg>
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
            <div v-if="detail" class="detail" :class="[detail.kind, { 'monitoring-timeline-detail': detail.real || readOnly && batchLayout }]">
              <!-- 펼친 칸의 맨 윗줄: 왼쪽에 배치와 판정, 오른쪽에 단추. 내리지 않아도 단추가 보인다 -->
              <div class="dhead">
                <p class="who"><b>Batch {{ detail.no }}</b><span v-if="detail.verdict" class="chip" :class="{ danger: detail.kind === 'active', ok: detail.kind === 'ok' }">{{ detail.verdict }}</span></p>
                <span class="sp"></span>
                <slot v-if="!detail.currentProcess" name="batch-actions" :detail="detail" :code="code" :record-state="selectedCardState" :incident-report-to="incidentReportTarget" :rca-analysis-to="processAnalysisTarget">
                <template v-if="!readOnly && (detail.kind === 'active' || detail.real && incidentReportTarget)">
                  <RouterLink v-if="incidentReportTarget" class="btn btn-lg" :to="incidentReportTarget">발생 보고서 보기</RouterLink>
                  <button v-else type="button" class="btn btn-lg" disabled :title="unavailableYieldAction">발생 보고서 보기</button>
                  <DashboardIncidentApproval v-if="detail.real && REAL_INCIDENT_REPORT && selectedCardState?.data && [INCIDENT_STATUS.DRAFT, INCIDENT_STATUS.REVIEW].includes(selectedCardState.data.incident?.status)" :key="selectedCardState.data.incident.incident_id" :card="selectedCardState.data" @approved="selectedCard.reload()" />
                  <button v-else-if="serverRcaRunning" class="btn btn-lg tonal think-btn" type="button" aria-disabled="true"><AgentThinking label="RCA 분석 중" /></button>
                  <template v-else-if="!detail.real && detail.kind === 'active' && !batchCase[detail.no]?.rcaWorkflow?.status">
                  <button v-if="!incidentApproved" ref="rcaBtn" class="btn primary btn-lg" type="button" :disabled="REAL_INCIDENT_REPORT || approvingIncident || !batchCase[detail.no]?.incidentIdentity" :title="detail.actions?.reason" @click="approve(detail.no)">승인하기</button>
                  <button v-else-if="rcaRunning" ref="rcaBtn" class="btn btn-lg tonal think-btn" type="button" aria-disabled="true"><AgentThinking label="RCA 분석 중" /></button>
                  <button v-else-if="!flow.analysed" ref="rcaBtn" class="btn btn-lg tonal" type="button" @click="agent.start(detail.no)"><svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 0l1.8 5.2a1.6 1.6 0 0 0 1 1L16 8l-5.2 1.8a1.6 1.6 0 0 0-1 1L8 16l-1.8-5.2a1.6 1.6 0 0 0-1-1L0 8l5.2-1.8a1.6 1.6 0 0 0 1-1z" /></svg>RCA 분석하기</button>
                  </template>
                </template>
                </slot>
                <button class="fold" type="button" aria-label="접기" title="접기" @click="closeSelection"><svg width="22" height="13" viewBox="0 0 18 11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9.5l7-7 7 7" /></svg></button>
              </div>
              <component :is="normalSection || detail.currentProcess ? BatchTimeline : batchLayout || PlainBatchContent" v-bind="normalSection || detail.currentProcess ? { standalone: true, standaloneLabel: detail.currentProcess ? '현재 공정' : '정상' } : batchLayoutProps" :batch="detail" :code="code" :record-state="selectedCardState">
              <component :is="detail.currentProcess || detail.real || detail.kind === 'active' ? BatchCase : PlainBatchContent" :current-process="detail.currentProcess" :timeline-stages="processStages" :read-only="readOnly" :code="code" :no="detail.no" :record-state="selectedCardState" :summary="detail.kind === 'active' ? undefined : detail.currentProcess ? { ...detail, limit: detailLimit } : detail" :extra-info="detail.kind === 'active' ? undefined : summaryInfo" :report-to="processReportTarget" :analysis-to="processAnalysisTarget" @incident-ready="focusProcessIncident" @rca-ready="focusProcessRca" @loaded="receiveBatchCase" @settled="caseSettled = $event">
              <Sk v-if="selectedCardState?.loading" h="56px" />
              <LoadFail v-else-if="selectedCardState?.error" :error="selectedCardState.error" @retry="selectedCard.reload" />
              <div v-else class="steps inpanel" :tabindex="normalSection || detail.currentProcess ? 0 : undefined" aria-label="이 배치의 공정">
                <template v-for="(st, i) in bandSteps" :key="st.name">
                  <i v-if="i" class="conn" :class="{ on: ['done', 'going', 'alert', 'low'].includes(st.tone) }" aria-hidden="true"></i>
                  <div class="step" :class="st.tone">
                    <span class="mark">
                      <i v-if="st.tone === 'alert'" class="ping" aria-hidden="true"></i>
                      <svg v-if="st.tone === 'done' || st.tone === 'low'" width="12" height="10" viewBox="0 0 12 10" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 5.2l3 3 6-6.4" /></svg>
                      <template v-else-if="st.tone === 'alert'">!</template>
                      <span v-else-if="st.tone === 'going'" class="spin"></span>
                    </span>
                    <div><p><b>{{ st.name }}</b><strong v-if="st.value" class="num">{{ st.value }}</strong></p><small v-if="st.note">{{ st.note }}</small></div>
                  </div>
                </template>
              </div>
              <div v-if="!detail.currentProcess && !detail.real && detail.kind !== 'active'" class="sum">
                <p class="big num">{{ fx(detail.yield) }}<small>%</small></p>
                <p class="line kw"><span>하한 {{ fx(detailLimit, 3) }}</span><b :class="{ bad: detail.yield != null && detailLimit != null && detail.yield < detailLimit }"><svg v-if="detailGap != null" width="9" height="8" viewBox="0 0 10 8" :class="{ dn: detail.yield < detailLimit }"><path d="M5 0l5 8H0z" fill="currentColor" /></svg>{{ detailGap == null ? '기록 없음' : detailGap + '%p' }}</b></p>
                <dl>
                  <dt>{{ usualLabel }}</dt><dd class="num" :title="detail.usual ? '이번 배치를 제외한 ' + detail.usual.count + '배치 평균' : undefined">{{ fx(usualYield, 2) }}<template v-if="usualYield != null">%</template> <small v-if="usualDifference != null">{{ usualDifference }} {{ usualYield > detail.yield ? '낮음' : '높음' }}</small></dd>
                  <dt>원료 번호</dt><dd class="num">{{ detail.lot ?? '기록 없음' }}</dd>
                  <dt>생산 기간</dt><dd class="num">{{ shortDate(detail.start) }} ~ {{ shortDate(detail.end) }}</dd>
                </dl>
              </div>
              </component>
              </component>
            </div>
          </Transition>
    </section>
  </div>
</template>

<style scoped>
.chartcard { color: #2b3a31; --soft-num: ui-rounded, 'SF Pro Rounded', 'Noto Sans KR Variable', system-ui, sans-serif; }
.chartcard .num, .chartcard text { font-family: var(--soft-num); letter-spacing: 0; }
.chartcard .info b { font-weight: 500; }
.chartcard .chip.danger { font-weight: 500; }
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
/* 공정 띠: 와이어프레임대로 한 줄. 고른 배치가 어디까지 왔는지 */
.steps { display: flex; align-items: center; gap: 14px; padding: 4px 24px 24px; flex-wrap: wrap; }
.step { position: relative; display: flex; align-items: center; gap: 12px; min-width: 150px; height: 56px; padding: 0 20px 0 12px; border: 1px solid var(--line); border-radius: 28px; background: var(--card); }
.step .mark { position: relative; width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; flex: none; font-weight: 700; }
.step p { display: flex; align-items: baseline; gap: 10px; line-height: 1.25; }
.step b { font-size: 17px; font-weight: 500; }
.step small { font-size: 14px; color: var(--gray); }
.step strong { font-size: 18px; font-weight: 700; }
.step.done strong { font-size: 16px; }
.step.done .mark { background: var(--ok); color: #fff; }
.step.wait b, .step.wait small { color: var(--mid); }
.step.wait .mark { box-shadow: inset 0 0 0 1.5px var(--mid); }
.step.going { border: 1.5px solid var(--accent); background: var(--accent-soft); }
.step.going .mark { background: var(--accent); }
.step.going .spin { width: 15px; height: 15px; border-color: rgba(22, 38, 27, 0.2); border-top-color: var(--ink); }
.step.going strong { font-size: 17px; }
.step.going small { color: var(--accent-ink); }
.step.low { border: 1.5px solid var(--danger); }
.step.low .mark { box-shadow: inset 0 0 0 2.5px var(--danger); background: var(--danger); color: #fff; }
.step.low strong { color: var(--danger); }
.step.alert { height: 64px; padding: 0 26px 0 16px; border-radius: 32px; border: 2px solid var(--danger); box-shadow: 0 12px 24px -10px rgba(240, 68, 82, 0.45); }
.step.alert .mark { width: 34px; height: 34px; background: var(--danger); color: #fff; font-size: 18px; }
.step.alert b { font-size: 17px; font-weight: 700; }
.step.alert strong { font-size: 22px; color: var(--danger); }
.step.alert small { color: var(--danger); font-weight: 500; }
/* 타정 중이거나 예정인 배치를 골랐을 때의 안내 */
.pending { display: grid; gap: 4px; margin: 6px 12px 10px 0; padding: 16px 20px; border-radius: 16px; background: var(--card); border: 1px dashed var(--accent); }
.pending b { font-size: 17px; }
/* 안내 카드 안 공정 칩의 표시(동그라미) 글자 크기와 색 */
.pending span { font-size: 15px; color: var(--gray); }
.ping { position: absolute; inset: 0; border-radius: 50%; border: 2px solid var(--danger); animation: ping 2s cubic-bezier(0.2, 0.6, 0.3, 1) infinite; pointer-events: none; }
@keyframes ping { 0% { transform: scale(1); opacity: 0.7; } 100% { transform: scale(1.75); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .ping { display: none; } }
.chart-head { flex-wrap: wrap; row-gap: 12px; }
.think-btn { background: #f3f6ff; cursor: default; }
.btn.think-btn[aria-disabled='true']:active { transform: none; }
.sk-tabs { display: inline-flex; gap: var(--space-8); }
.sk-h2 { margin-right: var(--space-12); }
.sk-end { margin-left: auto; }
.chart-head h2 { font-size: 20px; margin-right: 12px; }
.tabs { display: flex; gap: 8px; }
/* 고르는 칩은 알약이 아니라 단추와 같은 모양(모서리 10, 옅은 회색 바탕)으로 두고, 고른 것만 파랑으로 채운다. 글꼴은 Outfit */
.tab { height: var(--btn-h-sm); padding: 0 var(--space-12); border-radius: var(--radius-10); border: 0; background: var(--action-neutral); font-family: 'Outfit Variable', 'Noto Sans KR Variable', system-ui, sans-serif; font-size: var(--font-14); font-weight: 500; color: var(--text-primary); transition: background 0.15s ease; }
.tab:hover { background: color-mix(in srgb, var(--text-primary) 9%, transparent); }
.tab.on { background: var(--action-primary); color: var(--text-on-accent); font-weight: 600; }
.legend { margin-left: auto; display: flex; gap: 20px; color: var(--gray); font-size: 14px; align-items: center; flex-wrap: wrap; }
.legend span { display: inline-flex; align-items: center; gap: 8px; }
.lg { width: 10px; height: 10px; border-radius: 50%; display: inline-block; box-sizing: border-box; }
.lg.act { background: var(--danger); box-shadow: 0 0 0 4px var(--status-danger-surface); margin: 0 4px; }
.lg.closed { border: 2.5px solid var(--danger); background: #fff; }
.lg.ok { background: var(--action-primary); }
.lg.going { background: var(--accent); }
.lg.dash { width: 22px; height: 0; border-radius: 0; border-top: 2px dotted var(--border-control); }
.runs { display: grid; gap: 4px; padding: 8px 16px 24px; }
/* 배치 카드의 값을 기다리는 동안: 폭은 그대로 두고(그래프가 폭을 잰다) 높이만 없애 스켈레톤 아래에 숨긴다 */
.runs.held { height: 0; padding-block: 0; overflow: hidden; visibility: hidden; }
.run { border-radius: 16px; padding: 10px 8px 6px 20px; position: relative; transition: background 0.15s ease; scroll-margin-top: 108px; }
.run:hover { background: var(--soft); }
.hit { fill: transparent; transition: fill 0.12s ease; }
g.b:hover .hit, g.b:focus-visible .hit { fill: rgba(63, 81, 72, 0.07); }
.row { display: grid; grid-template-columns: 168px minmax(0, 1fr); gap: 12px; }
.info { display: grid; grid-template-rows: 26px 18px 26px; align-items: center; align-content: start; justify-items: start; gap: 6px; padding: 8px 0 0; border: 0; background: none; text-align: left; }
.info p { display: flex; align-items: center; gap: 10px; }
.info b { font-size: 16px; font-weight: 500; white-space: nowrap; }
/* 지금 도는 공정: 공정 칩과 범례의 표시가 같이 쓴다 */
.going { color: var(--accent-ink); font-size: 14px; }
.when { font-size: 14px; color: var(--gray); grid-row: 2; }
.info > p { grid-row: 1; }
.info > .chip { grid-row: 3; }
.plot { position: relative; padding-left: 102px; overflow-x: auto; scrollbar-width: none; overflow-y: visible; padding-top: 8px; margin-top: -8px; }
.plot::-webkit-scrollbar { display: none; }
.canvas { position: relative; }
.plot svg { display: block; overflow: visible; }
/* 하한선은 조용한 점선과 글자 한 줄. 하한 아래로 내려간 것은 점과 숫자의 색으로만 말한다 */
.limit-tag { position: absolute; left: 0; margin-top: 8px; height: 24px; color: var(--text-tertiary); font-size: var(--font-13); display: inline-flex; align-items: center; white-space: nowrap; }
.limit-line { stroke: var(--border-control); stroke-width: 1.5; stroke-dasharray: 1 6; stroke-linecap: round; }
.yline { fill: none; stroke: var(--action-primary); stroke-width: 3; stroke-linejoin: round; stroke-linecap: round; transition: stroke 0.45s ease; }
/* 막 걷힌 참에는 스켈레톤 빛깔의 한 줄이고, 올라가면서 제 색이 들어온다 */
.pt, .area, .val { transition: opacity 0.45s ease; }
/* 조치가 필요한 배치는 점에서 고리가 번져 나간다 */
.wave { fill: none; stroke: var(--status-danger); stroke-width: 1.5; transform-box: fill-box; transform-origin: center; animation: wave 2.6s cubic-bezier(0.2, 0.6, 0.3, 1) infinite; pointer-events: none; }
@keyframes wave { 0% { transform: scale(0.8); opacity: 0.7; } 100% { transform: scale(3.4); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .wave { animation: none; opacity: 0; } .yline, .pt, .area, .val { transition: none; } }
.area { pointer-events: none; }
/* 고른 점: 옅은 원이 둘러싸고 점선이 배치 번호까지 내려온다. 번지는 움직임과 그림자는 쓰지 않는다 */
.halo { fill: var(--action-primary); opacity: 0; transition: opacity 0.15s ease; pointer-events: none; }
.drop { stroke: var(--action-primary); stroke-width: 2; stroke-dasharray: 1 6; stroke-linecap: round; opacity: 0; transition: opacity 0.15s ease; pointer-events: none; }
g.low .halo, g.act .halo { fill: var(--status-danger); }
g.sel .drop, g.pick .drop { opacity: 1; }
/* 고르면 점에서 번호까지 잇는 선이 위에서 아래로 내려온다 */
@media (prefers-reduced-motion: no-preference) { g.sel .drop, g.pick .drop { transform-box: fill-box; transform-origin: top; animation: drop-down 0.3s var(--ease-out) both; } }
@keyframes drop-down { from { transform: scaleY(0); } }
g.b { outline: none; }
g.b { cursor: pointer; }
.pt { fill: var(--action-primary); stroke: var(--surface-card); stroke-width: 2; }
g.low .pt { fill: var(--surface-card); stroke: var(--status-danger); stroke-width: 2.5; }
g.act .pt { fill: var(--status-danger); stroke: var(--surface-card); stroke-width: 2; }
.tag { fill: #fff; stroke: var(--line); stroke-width: 1; transition: fill 0.15s ease, stroke 0.15s ease; }
.st { font-size: 13px; fill: var(--mid); }
.st.running { fill: var(--accent-ink); font-weight: 700; }
g.yield-placeholder .tag { fill: var(--surface-muted); stroke: var(--border-line); stroke-width: 1; }
g.yield-placeholder .no { fill: var(--text-tertiary); }
g.b.yield-placeholder { opacity: 0.6; cursor: default; }
.stem { stroke: var(--line); stroke-width: 1; stroke-dasharray: 2 3; }
g.pick.act .no, g.pick.running .no { fill: inherit; }
/* 하한 아래로 떨어진 점에서 파장이 천천히 계속 퍼진다 */
g.act .no { fill: #fff; font-weight: 700; }
g.running .no { fill: var(--ink); font-weight: 700; }
/* 값 풍선: 올려 둔 점의 오른쪽 위에, 조금 띄워서 */
.tip { position: absolute; transform: translateX(18px); z-index: 3; display: flex; align-items: baseline; gap: 12px; height: 34px; padding: 0 16px; border-radius: 17px; background: var(--card); border: 1.5px solid var(--line); box-shadow: var(--float); white-space: nowrap; font-size: 14px; color: var(--gray); pointer-events: none; align-items: center; }

.detail { display: grid; grid-template-columns: 260px minmax(0, 1fr); gap: 24px 32px; margin: 10px 12px 10px 0; padding: 24px; background: var(--card); border-radius: 20px; border: 1px solid var(--line); }
.dhead { grid-column: 1 / -1; display: flex; align-items: center; gap: 8px; margin-bottom: -8px; }
.dhead > .sp { flex: 1; }
.btn.btn-lg:active { transform: translateY(0.5px); }
.fold { width: 48px; height: 48px; margin-left: 4px; border-radius: 50%; border: 1px solid rgba(31, 38, 45, 0.14); background: #fff; color: var(--ink); display: grid; place-items: center; cursor: pointer; transition: background 0.15s ease, transform 0.15s ease; }
.fold:hover { background: #f4f5f6; transform: translateY(-1px); }
.fold:focus-visible { outline: 3px solid var(--primary-tint); outline-offset: 2px; }
/* 배치 이름과 접기 단추는 줄지도 꺾이지도 않는다. 좁은 폭에서는 단추의 좌우 여백을 줄여 한 줄에 둔다(단추 글이 바뀔 때 머리 줄 높이가 달라지지 않게) */
.who { display: flex; align-items: center; gap: 10px; flex-shrink: 0; }
.who b { font-size: 18px; white-space: nowrap; }
.dhead > .fold { flex-shrink: 0; }
/* 품질 화면은 단추를 슬롯으로 넣으므로 그쪽에도 같은 여백을 건다 */
@media (max-width: 640px) { .dhead > .btn-lg, .dhead > :slotted(.btn-lg) { padding-inline: var(--space-8); } }
.big { font-size: 44px; font-weight: 700; line-height: 1.15; letter-spacing: -0.02em; margin-top: 6px; }
.big small { font-size: 20px; font-weight: 400; color: var(--gray); margin-left: 4px; }
.line { margin: 2px 0 8px; }
.sum dl { display: grid; grid-template-columns: 92px 1fr; gap: 6px 0; margin: 0; font-size: 15px; }
.sum dt { color: var(--gray); }
.sum dd { margin: 0; }
@media (max-width: 1000px) { .row, .detail { grid-template-columns: 1fr; } }

.kw { display: flex; gap: 8px; align-items: center; }
.kw span, .kw b { display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 13px; border-radius: 15px; font-size: 15px; font-weight: 500; background: rgba(22, 38, 27, 0.06); font-family: 'Lufga', 'Outfit Variable', 'Noto Sans KR Variable', sans-serif; }
.kw b.bad { background: var(--danger); color: #fff; }
.kw svg.dn { transform: rotate(180deg); }
/* 점마다 수율 값 */
.val { font-size: 13px; font-weight: 600; fill: var(--ink); }
.val.lowv { fill: var(--danger); }
/* 값 칸: 벗어나지 않은 칸도 칸으로 보이게 */
.sum dd { font-weight: 500; }
.sum dd small { display: block; font-size: 13px; font-weight: 400; color: var(--gray); }

/* ---- 새 참고 그림의 결: 흰 칸, 가는 숫자, 색은 숫자와 가는 막대에만 ---- */
.step { background: #fff; box-shadow: 0 0 0 1px rgba(31, 38, 45, 0.07); border-color: transparent; }
.step.done { background: #f3f6f4; border-color: transparent; }
.step.wait { background: none; box-shadow: none; border: 1px dashed rgba(31, 38, 45, 0.18); }
.step.alert { background: #fff; background-image: none; border: 0; box-shadow: 0 0 0 1.5px var(--danger), 0 14px 26px -18px rgba(197, 74, 61, 0.7) !important; }
.step.alert b { color: var(--ink); }
.sum .big { font-weight: 300; letter-spacing: -0.03em; }
.val { font-weight: 500; }
/* 묶음 줄을 크게 */
.info { grid-template-rows: 32px 24px 32px; gap: 8px; padding-top: 14px; }
.info b { font-size: 22px; }
.info .when { font-size: 16px; }
.info .chip { height: 30px; font-size: 15px; padding: 0 14px; border-radius: 15px; }
.no { font-size: 15px; } .val { font-size: 16px; } .st { font-size: 15px; }
/* 연속 생산마다 칸으로 띄운다 */
article.run { padding: 20px 24px 22px; margin: 0 0 16px; border-radius: 26px; background: #fafbfc; box-shadow: 0 0 0 1px rgba(25, 31, 40, 0.06); border: 0; }
article.run:last-child { margin-bottom: 0; }
/* 지금 타정 중인 배치: 번호 원이 숨 쉬듯 번지고, "현재 공정" 글자가 깜빡인다 */
g.running .tag { transform-box: fill-box; transform-origin: center; }
.st.running { animation: runblink 1.6s ease-in-out infinite; }
@keyframes runblink { 0%, 100% { opacity: 1; } 50% { opacity: 0.45; } }
.step.going::after { content: ''; position: absolute; inset: -4px; border-radius: inherit; border: 2px solid var(--accent); animation: mon-going 1.8s ease-in-out infinite; pointer-events: none; }
@keyframes mon-going { 0%, 100% { opacity: 0.5; transform: scale(1); } 50% { opacity: 0; transform: scale(1.04); } }
@media (prefers-reduced-motion: reduce) { .st.running, .step.going::after { animation: none; } }
/* 타정 중은 노랑 */
.step.going .mark { color: #191f28; }
/* 공정 줄과 아래 내용 사이를 띄운다 */
.steps.inpanel { margin-bottom: 8px; }
.dhead { margin-bottom: 22px; }
/* 두 카드로 나눔: 위는 연속 생산 줄, 아래는 고른 배치 */
.chartcard { margin-bottom: 0 !important; }
.pickedcard { padding: 26px 28px 28px; scroll-margin-top: 20px; }
/* 위의 그래프가 아직 스켈레톤인 동안에는 카드도 스켈레톤 한 장으로 가린다. 안의 내용은 자리를 지킨 채 그려 두어 걷힐 때 높이가 그대로다 */
/* 가려진 카드의 넓은 내용이 문서 폭을 늘리면 그 위의 스켈레톤이 떠 있는 도중에 다시 놓인다. 가려진 동안에는 카드가 제 칸 폭을 넘지 못하게 한다 */
.pickedcard.held { position: relative; overflow: hidden; contain: inline-size; }
.pickedcard.held > * { visibility: hidden; }
.pickedcard.held::before { content: ''; position: absolute; inset: 26px 28px 28px; border-radius: var(--radius-16); background: var(--surface-muted); animation: skin 0.01s linear 0.15s both; }
/* 펼쳐진 연속 생산 한 줄은 아래에 16의 틈이 있다. 그 자리의 스켈레톤 한 칸도 같게 둔다 */
.runs.one > :deep(.csk) { margin-bottom: var(--space-16); }
.pickedcard .detail { border: 0 !important; background: none; box-shadow: none; padding: 0; margin: 0; border-radius: 0; }
.monitoring-timeline-detail { row-gap: var(--space-12); }
.monitoring-timeline-detail > .dhead { margin-bottom: 0; }
.pickedcard .pending { padding: 0; margin: 0; background: none; border: 0; }
/* 실시간과 과거 이력 */
.pcode { font-size: 15px; color: var(--gray); margin-right: 4px; }
.dates { display: inline-flex; align-items: center; gap: 8px; height: 32px; padding: 0 12px; border-radius: 16px; border: 1px solid var(--line); background: #fff; }
.dates input { border: 0; background: none; font: inherit; font-size: 14px; color: var(--ink); outline: none; }
.dates:focus-within { border-color: var(--primary); }
.dates i { font-style: normal; color: var(--mid); }
/* 비어 있는 동안에도 자리를 지켜, 숫자가 들어올 때 머리 줄의 줄 수가 바뀌지 않게 한다 */
.pstat { margin-left: auto; min-width: 51px; min-height: 27px; font-size: 14px; color: var(--gray); }
.pstat.stale, .runs.stale { opacity: 0.4; }
.pstat b { font-size: 18px; font-weight: 600; color: var(--ink); margin-right: 2px; } .pstat b.red { color: var(--danger); margin-left: 4px; }
.norun { margin: 0; padding: 26px 28px 34px; color: var(--mid); font-size: 15px; }
.chartcard { scroll-margin-top: 16px; }

/* 달 보기: 카드 하나, 스크롤 없이 한 화면. 다른 달에 끝난 배치는 흐리게 */
g.b.off { opacity: 0.32; }
.body.fit .runs { zoom: var(--fit, 1); }
.leave { margin-left: 12px; }
.chart-head .pstat + .legend { margin-left: auto; }
/* 배치 번호는 원, 올리면 한 줄씩 견주는 카드가 뜬다 */
.tag { fill: #f2f4f6; stroke: none; stroke-width: 0; }
.no { fill: #4e5968; font-weight: 600; }
/* 올렸을 때 번호 원의 색은 바꾸지 않는다(칸 바탕이 켜지는 것으로 충분하다) */
g.low .tag { fill: #ffeeee; stroke: none; }
g.low .no { fill: #d22030; }
g.act .tag, g.pick.act .tag, g.sel.act .tag { fill: #f04452; stroke: none; }
g.act .no, g.pick.act .no, g.sel.act .no { fill: #fff; }
g.running .tag { fill: #ffc342; stroke: none; }
g.running .no { fill: #191f28; }
g.planned .tag { fill: #fff; stroke: #e5e8eb; stroke-width: 1; stroke-dasharray: none; }
g.planned .no { fill: #b0b8c1; font-weight: 500; }
.tip.btip { display: grid; gap: 0; align-items: stretch; height: auto; padding: 14px 16px 10px; border-radius: 16px; border: 0; background: #fff; box-shadow: 0 12px 28px -10px rgba(25, 31, 40, 0.28), 0 0 0 1px rgba(2, 32, 71, 0.06); transform: none; animation: btip-in 0.16s ease-out both; }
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
@media (prefers-reduced-motion: reduce) { .unfold-enter-active, .tip.btip { transition: none; animation: none; } }
/* 고른 배치는 번호를 짙은 색으로 채워 알린다(빛 번짐 없이). 붉은색은 조치가 필요하다는 뜻에만 쓰고, 그 배치를 고르면 붉은 채로 조금 커진다 */
.tag { transform-box: fill-box; transform-origin: center; transition: fill 0.15s ease, transform 0.2s var(--ease-out); }
g.act .tag, g.pick.act .tag, g.sel.act .tag { fill: var(--status-danger); }
g.b:hover .halo, g.b:focus-visible .halo { opacity: 0.14; }
@media (prefers-reduced-motion: reduce) { .tag { transition: none; } }
/* 스켈레톤이 걷히면 한 줄을 바로 그리고 곧바로 제 모양으로 바뀐다. 다 바뀐 뒤에야 고리와 깜빡임이 시작된다 */
.moving .wave { animation: none; opacity: 0; }
.moving g.running .tag { animation: none; }
/* 고른 배치는 올렸을 때보다 조금 더 짙은 바탕을 칸 전체에 깐다(테두리와 글은 두지 않는다) */
g.sel .hit, g.pick .hit, g.sel:hover .hit, g.pick:hover .hit { fill: var(--action-neutral); }
/* 고른 배치가 든 연속 생산은 올렸을 때와 같은 바탕에 테두리를 옅은 파랑으로 은은하게 두른다. 고른 배치의 번호 원과 점은 색도 크기도 바꾸지 않는다(칸 바탕만 조금 짙어진다) */
.chartcard .run.open { background: var(--soft); box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--action-primary) 50%, var(--border-control)); transition: box-shadow 0.2s ease; }
</style>
