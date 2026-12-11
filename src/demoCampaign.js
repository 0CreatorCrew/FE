// 시연용 합성 캠페인. 서버에 없는 배치 880~887을 수율 대시보드의 운영 중 캠페인 아래에 한 개 더 보여 준다.
//   880~883  타정 완료, 수율 정상      884  타정 진행 중      885~887  예정
// 숫자는 실제 기록이 아니라 지어낸 값이다. 화면에는 서버 배치와 구별하는 표시가 없다 (구별은 이 파일과 음수 order_id뿐).
// 서버 응답과 같은 모양으로 만들어 readActiveCampaigns·readYieldBatchCard를 그대로 지난다 (화면 코드는 모른다).
// 처음 볼 때 한 번 만들어 localStorage에 넣고, 그 뒤로는 저장한 것을 그대로 쓴다 (작업 시각이 볼 때마다 바뀌지 않는다).
// 과거 이력 조회에는 타정이 끝난 880~883을 붙인다. 서버는 이 배치를 모른다: 물어보기, 보고서, RCA에는 나오지 않는다.
import { belowYieldLimit, readActiveCampaigns, readYieldHistory } from './yieldDashboardApi'
import { readYieldBatchCard } from './yieldBatchCard'

export const DEMO_CAMPAIGN_ENABLED = import.meta.env?.VITE_DEMO_CAMPAIGN !== 'off'
export const DEMO_CAMPAIGN_KEY = 'yield-demo-campaign-v1'
export const DEMO_PRODUCT_CODE = '13'
const VERSION = 1
const CAMPAIGN_ID = -920014
const CAMPAIGN_NO = '920014'
const PRESS = '타정기 2'
const MATERIAL_LOT = '206'
const BATCH_SIZE = 1920000 // 정. 제품 13의 제조지시 수량
const RUN_MINUTES = 14 * 60 + 20 // 배치 한 개의 타정 시간
const GAP_MINUTES = 10
const FALLBACK_LIMIT = 95
const PROCESS = ['칭량', '혼합', '타정', '코팅', '포장']
const BATCHES = [
  ['880', 98.612], ['881', 98.905], ['882', 98.377], ['883', 99.041],
  ['884', null, 'running'], ['885', null, 'planned'], ['886', null, 'planned'], ['887', null, 'planned'],
]

const pad = (n) => String(n).padStart(2, '0')
// 서버와 같은 형식 (시간대 없는 현지 시각)
const stamp = (ms) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`
}
const minutes = (n) => n * 60000
const hours = (n) => n * 3600000

// anchor: 첫 배치(880)의 타정 시작 시각(ms)
export function buildDemoCampaign({ anchor, limit = FALLBACK_LIMIT, upper = 100, productName = null }) {
  let start = anchor
  const batches = []
  const cards = {}
  for (const [no, yieldPct, kind = 'done'] of BATCHES) {
    const orderId = -Number(no)
    const end = start + minutes(RUN_MINUTES)
    const began = kind !== 'planned'
    const done = kind === 'done'
    batches.push({
      order_id: orderId, batch_no: no, process_name: '타정',
      work_start: began ? stamp(start) : null, work_end: done ? stamp(end) : null,
      yield_pct: yieldPct, yield_lower_limit: limit, yield_upper_limit: upper,
      state: done ? '정상' : began ? '현재 공정' : '예정', incident_id: null,
    })
    // 칭량·혼합은 타정 전에, 코팅·포장은 타정 뒤에 한다.
    const times = began
      ? [[start - hours(6), start - hours(5)], [start - hours(4), start - hours(1)], [start, done ? end : null],
        done ? [end + hours(2), end + hours(6)] : [null, null], done ? [end + hours(8), end + hours(12)] : [null, null]]
      : PROCESS.map(() => [null, null])
    const steps = PROCESS.map((name, i) => {
      const [from, to] = times[i]
      const tableting = i === 2
      return {
        step_no: i + 1, process_name: name,
        state: to != null ? '완료' : from != null ? '진행 중' : '수행 전',
        on_hold: false, is_current: began && tableting,
        work_start: from == null ? null : stamp(from), work_end: to == null ? null : stamp(to),
        yield_pct: tableting ? yieldPct : null, yield_lower_limit: limit, yield_upper_limit: upper,
        judgment: tableting && yieldPct != null ? '범위 내' : '판정 대기',
      }
    })
    // 같은 로트 평균: 이 배치를 뺀, 타정이 끝난 나머지 배치
    const others = BATCHES.filter(([other, value]) => other !== no && value != null)
    const average = Math.round(others.reduce((sum, [, value]) => sum + value, 0) / others.length * 1000) / 1000
    const minGood = Math.ceil(BATCH_SIZE * limit / 100)
    const good = yieldPct == null ? null : Math.round(BATCH_SIZE * yieldPct / 100)
    cards[no] = {
      order_id: orderId, batch_no: no, product_code: DEMO_PRODUCT_CODE, product_name: productName, incident: null, steps,
      current: began ? {
        step_no: 3, process_name: '타정', yield_pct: yieldPct, yield_lower_limit: limit, yield_upper_limit: upper,
        judgment: steps[2].judgment, shortfall_pct: null, excess_pct: null,
        min_good_qty: minGood, good_qty: good, short_qty: good == null ? null : Math.max(0, minGood - good), qty_unit: '정',
        equipment: [PRESS], material_lots: [MATERIAL_LOT], work_start: steps[2].work_start, work_end: steps[2].work_end,
      } : null,
      lot_comparison: began ? {
        material_lots: [MATERIAL_LOT], batch_nos: others.map(([other]) => other),
        rows: [{ variable: 'yield_pct', label: '타정 수율', unit: '%', value: yieldPct, average,
          diff: yieldPct == null ? null : Math.round((yieldPct - average) * 1000) / 1000, n_used: others.length }],
      } : null,
    }
    if (began) start = end + minutes(GAP_MINUTES)
  }
  const measured = batches.filter((b) => b.yield_pct != null)
  return {
    version: VERSION,
    campaign: {
      campaign_id: CAMPAIGN_ID, campaign_no: CAMPAIGN_NO, status: '운영 중', started_at: batches[0].work_start,
      yield_lower_limit: limit, yield_upper_limit: upper, batch_count: batches.length, measured_count: measured.length,
      below_limit_count: 0, needs_action: false, batches,
    },
    cards,
  }
}

const valid = (value) => value?.version === VERSION && value.campaign?.campaign_id === CAMPAIGN_ID
  && Array.isArray(value.campaign.batches) && value.campaign.batches.length === BATCHES.length
  && BATCHES.every(([no]) => value.cards?.[no]?.batch_no === no)

export function readDemoCampaign(storage = globalThis.localStorage) {
  try {
    const value = JSON.parse(storage?.getItem(DEMO_CAMPAIGN_KEY) ?? 'null')
    return valid(value) ? value : null
  } catch {
    return null
  }
}

// 저장한 것이 있으면 그대로, 없으면 seed()로 만들어 저장한다. 저장에 실패해도(사생활 보호 모드 등) 만든 것은 돌려준다.
export function demoCampaign(seed, storage = globalThis.localStorage) {
  const saved = readDemoCampaign(storage)
  if (saved) return saved
  const made = buildDemoCampaign(seed())
  try {
    storage?.setItem(DEMO_CAMPAIGN_KEY, JSON.stringify(made))
  } catch {
    /* 저장하지 못하면 이번 화면에서만 쓴다 */
  }
  return made
}

const startOf = (run) => {
  const ms = Date.parse(run?.startedAt ?? run?.batches?.find((b) => b.start)?.start ?? '')
  return Number.isFinite(ms) ? ms : null
}

// 운영 중 캠페인 조회 뒤에 시연 캠페인을 붙인다. 서버 캠페인이 하나도 없거나 서버에 같은 번호의 배치가 있으면 붙이지 않는다.
export function withDemoCampaign(active, { storage, now = () => Date.now(), enabled = DEMO_CAMPAIGN_ENABLED } = {}) {
  if (!enabled) return active
  return async (query) => {
    const runs = await active(query)
    if (String(query?.code) !== DEMO_PRODUCT_CODE || !runs.length) return runs
    const taken = new Set(runs.flatMap((run) => run.batches.map((b) => b.no)))
    if (BATCHES.some(([no]) => taken.has(no))) return runs
    const first = runs[0]
    const data = demoCampaign(() => ({
      // 서버 첫 캠페인과 같은 시간대에 다른 타정기에서 도는 것으로 본다. 시각을 모르면 884가 3시간 전에 시작한 것으로 맞춘다.
      anchor: (startOf(first) ?? now() - hours(3) - 4 * minutes(RUN_MINUTES + GAP_MINUTES)) + minutes(20),
      limit: first.limit ?? FALLBACK_LIMIT,
      upper: first.upper ?? 100,
    }), storage)
    return [...runs, ...readActiveCampaigns({ product_code: DEMO_PRODUCT_CODE, campaigns: [data.campaign] }, DEMO_PRODUCT_CODE)]
  }
}

// 시연 배치의 카드는 저장한 것으로 답하고, 나머지는 서버에 묻는다.
export function withDemoBatchCard(card, { storage, enabled = DEMO_CAMPAIGN_ENABLED } = {}) {
  if (!enabled) return card
  return async (query) => {
    const body = String(query?.code) === DEMO_PRODUCT_CODE ? readDemoCampaign(storage)?.cards[String(query.batch)] : null
    if (!body) return card(query)
    query.signal?.throwIfAborted()
    return readYieldBatchCard(body, { code: query.code, batch: query.batch })
  }
}

// 과거 이력 조회 뒤에 타정이 끝난 시연 배치를 붙인다 (조회 기간 안에 끝난 것만). 실시간 화면에서 한 번 만들어 둔 것이 있어야 붙는다.
export function withDemoHistory(history, { storage, enabled = DEMO_CAMPAIGN_ENABLED } = {}) {
  if (!enabled) return history
  return async (query) => {
    const got = await history(query)
    const saved = String(query?.code) === DEMO_PRODUCT_CODE ? readDemoCampaign(storage)?.campaign : null
    if (!saved) return got
    const taken = new Set(got.runs.flatMap((run) => run.batches.map((b) => b.no)))
    const batches = saved.batches.filter((b) => b.yield_pct != null && b.work_end && !taken.has(b.batch_no)
      && (!got.from || b.work_end.slice(0, 10) >= got.from) && (!got.to || b.work_end.slice(0, 10) <= got.to))
    if (!batches.length) return got
    const extra = readYieldHistory({
      product_code: DEMO_PRODUCT_CODE, batch_count: batches.length, date_from: got.from, date_to: got.to,
      campaigns: [{ ...saved, batches: batches.map((b) => ({ batch_no: b.batch_no, work_end: b.work_end, yield_pct: b.yield_pct })) }],
    }, DEMO_PRODUCT_CODE)
    const runs = [...got.runs, ...extra.runs]
    return { ...got, runs, count: got.count + batches.length, below: runs.flatMap((run) => run.batches).filter((b) => belowYieldLimit(b)).length }
  }
}
