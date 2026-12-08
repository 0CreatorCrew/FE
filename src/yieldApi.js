import { http, ApiError } from './http'

const selected = new Set((import.meta.env.VITE_API_REAL ?? '').split(',').map(s => s.trim()))
// 제품 목록과 운영 그래프를 함께 전환한다. 과거 이력은 별도 작업이다.
export const REAL_MONITORING = ['all', 'monitoring'].some(name => selected.has(name))
export const YIELD_STATE = { ACTION: '조치 필요', CLOSED: '종결', NORMAL: '정상', CURRENT: '현재 공정', PLANNED: '예정' }
const BATCH_STATE = { DONE: 'done', RUNNING: 'running', PLANNED: 'planned' }
const PAGE_SIZE = 100
const invalid = () => { throw new ApiError(200, '수율 응답 형식을 확인해 주세요', '') }

export function yieldNumber(value) {
  if (value == null) return null
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^[+-]?\d+(\.\d+)?$/.test(value))) return invalid()
  const number = Number(value)
  if (!Number.isFinite(number)) return invalid()
  return number
}
const identifier = value => typeof value === 'string' && value.length ? value : invalid()
const list = value => Array.isArray(value) ? value : invalid()
const count = value => Number.isSafeInteger(value) && value >= 0 ? value : invalid()

export async function yieldProducts(transport = http, options) {
  const items = []
  let total
  do {
    options?.signal?.throwIfAborted()
    const page = await transport.get('/products', { limit: PAGE_SIZE, offset: items.length }, options)
    if (page.offset !== items.length || !Number.isInteger(page.limit) || page.limit < 1) return invalid()
    total = count(page.total)
    const rows = list(page.items)
    if (!rows.length && items.length < total) return invalid()
    items.push(...rows)
  } while (items.length < total)
  if (items.some(p => !Number.isSafeInteger(p.product_id))) return invalid()
  const codes = items.map(p => identifier(p.product_code))
  if (new Set(codes).size !== codes.length) return invalid()
  return items
}

function activeBatch(batch) {
  if (!Object.values(YIELD_STATE).includes(batch.state) || !Number.isSafeInteger(batch.order_id) || batch.incident_id != null && !Number.isSafeInteger(batch.incident_id)) return invalid()
  const state = batch.work_end != null || batch.yield_pct != null ? BATCH_STATE.DONE
    : batch.work_start == null ? BATCH_STATE.PLANNED : BATCH_STATE.RUNNING
  return {
    no: identifier(batch.batch_no), orderId: batch.order_id, incidentId: batch.incident_id,
    process: batch.process_name, start: batch.work_start, end: batch.work_end,
    yield: yieldNumber(batch.yield_pct), limit: yieldNumber(batch.yield_lower_limit), upper: yieldNumber(batch.yield_upper_limit),
    state, serverState: batch.state,
  }
}
function campaignRun(campaign) {
  if (!Number.isSafeInteger(campaign.campaign_id) || typeof campaign.needs_action !== 'boolean') return invalid()
  const batches = list(campaign.batches).map(activeBatch)
  return {
    id: campaign.campaign_id, campaignNo: campaign.campaign_no, status: campaign.status,
    start: campaign.started_at ?? null, limit: yieldNumber(campaign.yield_lower_limit), upper: yieldNumber(campaign.yield_upper_limit),
    from: batches[0]?.no ?? '', to: batches.at(-1)?.no ?? '', batches,
    count: count(campaign.batch_count), measured: count(campaign.measured_count),
    below: count(campaign.below_limit_count), needsAction: campaign.needs_action,
  }
}
export function activeYield(body) {
  return { code: identifier(body.product_code), name: body.product_name, runs: list(body.campaigns).map(c => campaignRun(c)) }
}
export function createYieldApi(transport = http) {
  return {
    async monitoring({ code, signal } = {}) {
      const products = Object.fromEntries((await yieldProducts(transport, { signal })).map(p => [p.product_code, { ...p, runs: [], limit: null }]))
      if (code && Object.keys(products).length && !Object.hasOwn(products, code)) throw new ApiError(404, '제품을 찾을 수 없습니다', '')
      const selectedCode = Object.hasOwn(products, code) ? code : Object.keys(products)[0] ?? ''
      signal?.throwIfAborted()
      if (selectedCode) {
        const active = activeYield(await transport.get('/campaigns/active', { product_code: selectedCode }, { signal }))
        if (active.code !== selectedCode) return invalid()
        products[selectedCode] = { ...products[selectedCode], runs: active.runs }
      }
      return { products, selectedCode, activeDeviations: [], real: true }
    },
  }
}

// 값이 없는 배치를 선으로 잇지 않아 미측정 구간을 구분한다.
export function yieldSegments(batches, point) {
  const segments = [[]]
  batches.forEach((batch, i) => {
    if (batch.yield == null) segments.push([])
    else segments.at(-1).push(point(batch, i))
  })
  return segments.filter(segment => segment.length).map(segment => segment.join(' '))
}
