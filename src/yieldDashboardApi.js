import { http } from './http'

export const YIELD_STATE = Object.freeze({ ACTION: '조치 필요', CLOSED: '종결', NORMAL: '정상', CURRENT: '현재 공정', PLANNED: '예정' })
export const YIELD_PERIOD = Object.freeze({ 3: '3m', 6: '6m', 12: '1y', 0: 'all' })
const PAGE_SIZE = 100
const invalid = () => new Error('수율 조회 응답을 확인하지 못했습니다. 다시 불러와 주세요.')
export function yieldNumber(value) {
  if (value == null || (typeof value === 'string' && !value.trim())) return null
  const number = typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN
  if (!Number.isFinite(number)) throw invalid()
  return number
}
const text = (value) => (value == null ? null : String(value))
const date = (value) => (value == null ? null : String(value))
function batch(row, campaign, history) {
  if (row.batch_no == null) throw invalid()
  const value = yieldNumber(row.yield_pct)
  return {
    no: String(row.batch_no),
    yield: value,
    start: history ? null : date(row.work_start),
    end: date(row.work_end),
    state: history || value != null ? 'done' : row.state === YIELD_STATE.CURRENT ? 'running' : row.state === YIELD_STATE.PLANNED ? 'planned' : null,
    serverState: history ? null : row.state,
    orderId: history ? null : (row.order_id ?? null),
    incidentId: history ? null : (row.incident_id ?? null),
    process: history ? null : (row.process_name ?? null),
    limit: history ? null : yieldNumber(row.yield_lower_limit),
    upper: history ? null : yieldNumber(row.yield_upper_limit),
    campaignLimit: yieldNumber(campaign.yield_lower_limit),
    history,
    real: true,
  }
}
function campaign(row, history) {
  if (row.campaign_id == null || !Array.isArray(row.batches)) throw invalid()
  const batches = row.batches.map((item) => batch(item, row, history))
  return {
    id: row.campaign_id,
    name: text(row.campaign_no),
    status: text(row.status),
    live: row.status === '운영 중',
    startedAt: history ? null : date(row.started_at),
    limit: yieldNumber(row.yield_lower_limit),
    upper: history ? null : yieldNumber(row.yield_upper_limit),
    history,
    needsAction: history ? null : row.needs_action ?? null,
    from: batches[0]?.no ?? '',
    to: batches.at(-1)?.no ?? '',
    batches,
  }
}
function campaigns(body, code, history) {
  if (String(body?.product_code) !== String(code) || !Array.isArray(body.campaigns)) throw invalid()
  return body.campaigns.map((row) => campaign(row, history))
}
export const batchLowerLimit = (b) => (b.real ? (b.history ? b.campaignLimit : b.limit) : undefined)
export function belowYieldLimit(b, fallback) {
  const limit = b.real ? batchLowerLimit(b) : fallback
  return b.yield != null && limit != null && b.yield < limit
}
export function historyQuery({ code, span = 3, from, to }) {
  const query = { product_code: code }
  if (span == null && (from || to)) return { ...query, date_from: from || undefined, date_to: to || undefined }
  return { ...query, period: YIELD_PERIOD[span] ?? 'all' }
}
export function readActiveCampaigns(body, code) {
  return campaigns(body, code, false)
}
// 화면을 채우는 만든 값: 지금 도는 연속 생산 아래에 보일, 그와 상관없는 진행 중 연속 생산 하나.
// 서버 자료가 아니다. 첫 배치는 현재 공정, 나머지 넷은 예정이고 수율은 없다. 번호는 서버의 마지막 배치 번호에서 10 뒤부터 잡는다.
// 누를 수 없다(filler). 서버에 그 배치의 카드가 없기 때문이다. 운영 중인 연속 생산이 없으면 만들지 않는다
export function withFillerCampaign(runs) {
  const top = runs.find((run) => run.live)
  const last = Math.max(...runs.flatMap((run) => run.batches.map((b) => Number(b.no))).filter(Number.isFinite), -Infinity)
  if (!top || !Number.isFinite(last)) return runs
  const first = last + 10
  const nextDay = (value) => { const d = new Date(value); if (Number.isNaN(d.getTime())) return null; d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10) }
  const batches = Array.from({ length: 5 }, (_, at) => ({ no: String(first + at), yield: null, start: null, end: null, state: at ? 'planned' : 'running',
    serverState: at ? YIELD_STATE.PLANNED : YIELD_STATE.CURRENT, orderId: null, incidentId: null, process: null, limit: top.limit, upper: top.upper, campaignLimit: top.limit, history: false, real: true, filler: true }))
  return [...runs, { id: 'filler', name: null, status: top.status, live: true, startedAt: top.startedAt ? nextDay(top.startedAt) : null, limit: top.limit, upper: top.upper, history: false, needsAction: false,
    from: batches[0].no, to: batches.at(-1).no, batches, filler: true }]
}
export function readYieldHistory(body, code) {
  const runs = campaigns(body, code, true)
  if (!Number.isInteger(body.batch_count) || body.batch_count < 0) throw invalid()
  return {
    code: String(code),
    from: body.date_from ?? '',
    to: body.date_to ?? '',
    runs,
    count: body.batch_count,
    below: runs.flatMap((run) => run.batches).filter((b) => belowYieldLimit(b)).length,
  }
}
export function createYieldDashboardApi(transport = http) {
  async function products(options) {
    const result = Object.create(null),
      seen = new Set()
    let offset = 0
    while (true) {
      options?.signal?.throwIfAborted()
      const page = await transport.get('/products', { limit: PAGE_SIZE, offset }, options)
      if (
        !Array.isArray(page?.items) ||
        !Number.isInteger(page.total) ||
        page.total < 0 ||
        page.offset !== offset ||
        !Number.isInteger(page.limit) ||
        page.limit < 1
      )
        throw invalid()
      for (const row of page.items) {
        if (row.product_code == null || row.product_id == null || seen.has(String(row.product_code))) throw invalid()
        const code = String(row.product_code)
        seen.add(code)
        result[code] = { id: row.product_id, code, name: row.product_name ?? null, runs: [], real: true }
      }
      if (offset + page.items.length >= page.total) return result
      if (!page.items.length) throw invalid()
      offset += page.items.length
    }
  }
  return {
    products,
    active: async ({ code, signal }) => withFillerCampaign(readActiveCampaigns(await transport.get('/campaigns/active', { product_code: code }, { signal }), code)),
    history: async ({ signal, ...query }) => readYieldHistory(await transport.get('/campaigns/history', historyQuery(query), { signal }), query.code),
  }
}
export const yieldDashboardApi = createYieldDashboardApi()
