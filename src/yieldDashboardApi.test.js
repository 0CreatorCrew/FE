import { describe, expect, it, vi } from 'vitest'
import {
  batchLowerLimit,
  belowYieldLimit,
  createYieldDashboardApi,
  withFillerCampaign,
  historyQuery,
  readActiveCampaigns,
  readYieldHistory,
  YIELD_STATE,
  yieldNumber,
} from './yieldDashboardApi'

const row = (values = {}) => ({
  order_id: 12,
  batch_no: '001',
  process_name: '타정',
  work_start: '2026-11-01T10:00:00+09:00',
  work_end: null,
  yield_pct: null,
  yield_lower_limit: '97.000',
  yield_upper_limit: '100.000',
  state: YIELD_STATE.CURRENT,
  incident_id: null,
  ...values,
})
const campaign = (batches, values = {}) => ({
  campaign_id: 1,
  campaign_no: 'C-1',
  status: '운영 중',
  started_at: null,
  yield_lower_limit: '96.000',
  yield_upper_limit: '100.000',
  batches,
  ...values,
})
const response = (campaigns, values = {}) => ({ product_code: '13', product_name: '제품', campaigns, ...values })

describe('수율 응답 변환', () => {
  it('숫자 문자열·null·빈 값·0을 구분하고 잘못된 숫자는 실패한다', () => {
    expect(['97.123', null, '', 0].map(yieldNumber)).toEqual([97.123, null, null, 0])
    expect(() => yieldNumber('수율')).toThrow()
    expect(() => yieldNumber(false)).toThrow()
  })
  it('미측정 수율과 누락 시각·식별자를 만들지 않고 서버 상태를 보존한다', () => {
    const [run] = readActiveCampaigns(response([campaign([row(), row({ batch_no: '002', work_start: null, state: YIELD_STATE.PLANNED })])]), '13')
    expect(run.startedAt).toBeNull()
    expect(run.batches[0]).toMatchObject({ no: '001', yield: null, end: null, state: 'running', serverState: '현재 공정', incidentId: null })
    expect(run.batches[1]).toMatchObject({ start: null, yield: null, state: 'planned' })
  })
  it('운영 중 연속 생산의 모든 수율이 측정돼도 실시간에 남기고 배치별 기준을 구분한다', () => {
    const [run] = readActiveCampaigns(
      response([
        campaign([
          row({ yield_pct: '96.5', state: YIELD_STATE.ACTION, incident_id: 9 }),
          row({ batch_no: '002', yield_pct: '96.5', yield_lower_limit: '95', state: YIELD_STATE.CLOSED }),
        ]),
      ]),
      '13',
    )
    expect(run.live).toBe(true)
    expect(run.limit).toBe(96)
    expect(run.batches.map((b) => belowYieldLimit(b))).toEqual([true, false])
    expect(run.batches.map((b) => b.serverState)).toEqual(['조치 필요', '종결'])
    expect(run.batches[0].incidentId).toBe(9)
  })
  it('사건이 있으면 기준 안 수율도 조치 필요로 보존한다', () => {
    const [run] = readActiveCampaigns(response([campaign([row({ yield_pct: '98', state: YIELD_STATE.ACTION })])]), '13')
    expect(run.batches[0].serverState).toBe(YIELD_STATE.ACTION)
    expect(belowYieldLimit(run.batches[0])).toBe(false)
  })
  it('빈 결과와 기준 없음은 정상 처리하고 다른 제품 응답은 거부한다', () => {
    expect(readActiveCampaigns(response([]), '13')).toEqual([])
    const [run] = readActiveCampaigns(response([campaign([row({ yield_pct: '94', yield_lower_limit: null })])]), '13')
    expect(batchLowerLimit(run.batches[0])).toBeNull()
    expect(belowYieldLimit(run.batches[0])).toBe(false)
    expect(() => readActiveCampaigns(response([]), '17')).toThrow()
  })
  it('과거의 완료 시각을 시작 시각으로 복사하지 않고 사건 상태·배치 기준은 없음으로 둔다', () => {
    const got = readYieldHistory(
      response(
        [
          campaign([
            { batch_no: '001', work_end: '2021-01-01T10:00:00+09:00', yield_pct: '94' },
            { batch_no: '002', work_end: '2021-06-01', yield_pct: null },
          ]),
        ],
        { date_from: '2021-05-01', date_to: '2021-06-01', batch_count: 2 },
      ),
      '13',
    )
    expect(got).toMatchObject({ from: '2021-05-01', to: '2021-06-01', count: 2, below: 1 })
    expect(got.runs[0].batches).toHaveLength(2) // 기간 밖이어도 같은 연속 생산이면 서버 결과를 유지한다.
    expect(got.runs[0].batches[0]).toMatchObject({ start: null, serverState: null, incidentId: null, orderId: null, limit: null, campaignLimit: 96 })
    expect(got.runs[0].batches[1].yield).toBeNull()
  })
})

it.each([
  [3, '3m'],
  [6, '6m'],
  [12, '1y'],
  [0, 'all'],
])('기간 %s는 브라우저 날짜 없이 %s만 보낸다', (span, period) => {
  expect(historyQuery({ code: '13', span, from: '2021-01-01', to: '2021-02-01' })).toEqual({ product_code: '13', period })
})
it('직접 날짜와 한쪽만 있는 범위는 period 없이 보낸다', () => {
  expect(historyQuery({ code: '13', span: null, from: '2021-01-01' })).toEqual({ product_code: '13', date_from: '2021-01-01', date_to: undefined })
  expect(historyQuery({ code: '13', span: null, to: '2021-02-01' })).toEqual({ product_code: '13', date_from: undefined, date_to: '2021-02-01' })
})
it('제품 전체 페이지를 읽고 제품 코드와 ID를 보존한다', async () => {
  const get = vi
    .fn()
    .mockResolvedValueOnce({ items: [{ product_id: 1, product_code: '0013', product_name: '제품' }], total: 2, offset: 0, limit: 1 })
    .mockResolvedValueOnce({ items: [{ product_id: 2, product_code: '17', product_name: '다른 제품' }], total: 2, offset: 1, limit: 1 })
  const signal = new AbortController().signal
  const products = await createYieldDashboardApi({ get }).products({ signal })
  expect(Object.keys(products)).toEqual(['17', '0013'])
  expect(products['0013']).toMatchObject({ id: 1, code: '0013', name: '제품', runs: [] })
  expect(get.mock.calls.map((call) => call[1].offset)).toEqual([0, 1])
  expect(get.mock.calls[1][2]).toEqual({ signal })
})
it('빈 페이지·중복 제품으로 무한 페이지 조회를 만들지 않는다', async () => {
  const get = vi.fn().mockResolvedValue({ items: [], total: 1, offset: 0, limit: 100 })
  await expect(createYieldDashboardApi({ get }).products()).rejects.toThrow()
  expect(get).toHaveBeenCalledTimes(1)
})
it('조회 실패·401을 가짜 성공으로 바꾸지 않고 재조회를 허용한다', async () => {
  const error = Object.assign(new Error('로그인 필요'), { status: 401 })
  const get = vi.fn().mockRejectedValueOnce(error).mockResolvedValueOnce(response([]))
  const api = createYieldDashboardApi({ get })
  await expect(api.active({ code: '13' })).rejects.toBe(error)
  await expect(api.active({ code: '13' })).resolves.toEqual([])
  expect(get.mock.calls[1].slice(0, 2)).toEqual(['/campaigns/active', { product_code: '13' }])
})
it('과거 이력 경로와 직접 날짜를 http에 전달한다', async () => {
  const get = vi.fn().mockResolvedValue(response([], { batch_count: 0, date_from: null, date_to: null }))
  await createYieldDashboardApi({ get }).history({ code: '13', span: null, to: '2021-01-01' })
  expect(get.mock.calls[0].slice(0, 2)).toEqual(['/campaigns/history', { product_code: '13', date_from: undefined, date_to: '2021-01-01' }])
})

it('계정·화면 전환으로 취소되면 다음 제품 페이지를 요청하지 않는다', async () => {
  const controller = new AbortController()
  const get = vi.fn().mockImplementation(async () => {
    controller.abort()
    return { items: [{ product_id: 1, product_code: '13' }], total: 2, offset: 0, limit: 1 }
  })
  await expect(createYieldDashboardApi({ get }).products({ signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' })
  expect(get).toHaveBeenCalledTimes(1)
})
it('겹친 제품 페이지는 누락된 제품이 있는 성공으로 처리하지 않는다', async () => {
  const item = { product_id: 1, product_code: '13' }
  const get = vi
    .fn()
    .mockResolvedValueOnce({ items: [item], total: 2, offset: 0, limit: 1 })
    .mockResolvedValueOnce({ items: [item], total: 2, offset: 1, limit: 1 })
  await expect(createYieldDashboardApi({ get }).products()).rejects.toThrow()
})

it('PR #73 과거 이력의 완료·예정과 배치별 상태·사건·상하한·서버 집계를 보존한다', () => {
  const measured = row({
    batch_no: '850',
    yield_pct: '96',
    yield_lower_limit: '97',
    state: YIELD_STATE.CLOSED,
    incident_id: 7,
    work_end: '2026-11-24T10:00:00+09:00',
  })
  const planned = Array.from({ length: 11 }, (_, i) =>
    row({ batch_no: String(851 + i), order_id: 100 + i, state: YIELD_STATE.PLANNED, work_start: null, work_end: null }),
  )
  const got = readYieldHistory(
    response([campaign([measured, ...planned], { batch_count: 1, planned_count: 11, yield_lower_limit: '95' })], { batch_count: 1 }),
    '13',
  )
  expect(got.count).toBe(1)
  expect(got.below).toBe(1)
  expect(got.runs[0]).toMatchObject({ batchCount: 1, plannedCount: 11 })
  expect(got.runs[0].batches).toHaveLength(12)
  expect(got.runs[0].batches[0]).toMatchObject({ state: 'done', serverState: YIELD_STATE.CLOSED, incidentId: 7, limit: 97, upper: 100, yield: 96 })
  for (const b of got.runs[0].batches.slice(1))
    expect(b).toMatchObject({ state: 'planned', serverState: YIELD_STATE.PLANNED, yield: null, start: null, end: null })
})
it('PR #73의 실제 수율 0은 완료·하한 미달이며 예정 null과 구분한다', () => {
  const got = readYieldHistory(
    response(
      [
        campaign([row({ batch_no: '850', yield_pct: '0', state: YIELD_STATE.NORMAL }), row({ batch_no: '851', state: YIELD_STATE.PLANNED })], {
          batch_count: 1,
          planned_count: 1,
        }),
      ],
      { batch_count: 1 },
    ),
    '13',
  )
  expect(got.runs[0].batches.map((b) => [b.state, b.yield])).toEqual([
    ['done', 0],
    ['planned', null],
  ])
  expect(got).toMatchObject({ count: 1, below: 1 })
})

it('PR #73에서 명시한 배치 하한 null을 캠페인 대표 하한으로 채우지 않는다', () => {
  const got = readYieldHistory(response([campaign([row({ yield_pct: '90', state: YIELD_STATE.NORMAL, yield_lower_limit: null })])], { batch_count: 1 }), '13')
  expect(batchLowerLimit(got.runs[0].batches[0])).toBeNull()
  expect(got.below).toBe(0)
})

describe('화면을 채우는 진행 중 연속 생산', () => {
  const run = { id: 1, live: true, status: '운영 중', startedAt: '2026-11-24', limit: 95, upper: 101, batches: [{ no: '850' }, { no: '851' }] }
  it('운영 중인 연속 생산 아래에 정상 넷, 현재 공정 하나, 예정 셋(Batch 880~887)을 덧붙인다', () => {
    const [, filler] = withFillerCampaign([run])
    expect(filler.filler).toBe(true)
    expect(filler.batches.map((b) => b.no)).toEqual(['880', '881', '882', '883', '884', '885', '886', '887'])
    expect(filler.batches.map((b) => b.state)).toEqual(['done', 'done', 'done', 'done', 'running', 'planned', 'planned', 'planned'])
    expect(filler.batches.slice(0, 4).map((b) => b.yield)).toEqual([98.215, 98.47, 97.97, 98.335])
    expect(filler.batches.slice(0, 4).every((b) => b.serverState === '정상')).toBe(true)
    expect(filler.batches.slice(4).every((b) => b.yield === null)).toBe(true)
    expect(filler.batches.every((b) => b.filler && b.limit === 95)).toBe(true)
    expect(filler.startedAt).toBe('2026-11-25')
  })
  it('하한이 높은 제품에서도 끝난 배치는 하한 위에 놓인다', () => {
    const [, filler] = withFillerCampaign([{ ...run, limit: 98.5 }])
    expect(filler.batches.slice(0, 4).every((b) => b.yield > 98.5 && b.yield < 100)).toBe(true)
  })
  it('서버에 같은 번호의 배치가 있으면 더하지 않는다', () => {
    expect(withFillerCampaign([{ ...run, batches: [{ no: '880' }] }])).toHaveLength(1)
  })
  it('운영 중인 연속 생산이 없으면 아무것도 더하지 않는다', () => {
    expect(withFillerCampaign([])).toEqual([])
    expect(withFillerCampaign([{ ...run, live: false }])).toHaveLength(1)
  })
})
