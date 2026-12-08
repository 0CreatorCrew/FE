import { describe, expect, it, vi } from 'vitest'
import { activeYield, createYieldApi, yieldNumber, yieldProducts, yieldSegments, YIELD_STATE } from './yieldApi'

const batch = (no, value, extra = {}) => ({ order_id: 21, batch_no: no, process_name: '타정', work_start: '2026-11-24T08:54:00+09:00', work_end: '2026-11-24T14:54:00+09:00', yield_pct: value, yield_lower_limit: '95.000', yield_upper_limit: '100.000', state: YIELD_STATE.NORMAL, incident_id: null, ...extra })
const campaign = (extra = {}) => ({ campaign_id: 7, campaign_no: 'C-7', status: '운영 중', started_at: '2026-11-24T08:54:00+09:00', yield_lower_limit: '96.500', yield_upper_limit: '100.000', batch_count: 5, measured_count: 3, below_limit_count: 1, needs_action: true,
  batches: [batch('00717', '94.002', { incident_id: 3, state: YIELD_STATE.CLOSED }), batch('B-718', '0', { state: YIELD_STATE.ACTION, yield_lower_limit: '97.684' }), batch('B-719', '98.400'), batch('B-720', null, { work_end: null, state: YIELD_STATE.CURRENT }), batch('B-721', null, { work_start: null, work_end: null, state: YIELD_STATE.PLANNED, yield_lower_limit: null, yield_upper_limit: null, process_name: null })], ...extra })
const body = (campaigns = [campaign()]) => ({ product_code: '013', product_name: '제품', campaigns })
const product = (id, code) => ({ product_id: id, product_code: code, product_name: `제품 ${code}`, dosage_form: '정제', description: '' })

describe('운영 캠페인 응답 변환', () => {
  it('문자열 Decimal과 null/0을 구분하고 모든 식별자와 서버 상태를 보존한다', () => {
    const raw = body(), original = structuredClone(raw)
    const result = activeYield(raw), run = result.runs[0]
    expect(result.code).toBe('013')
    expect(run).toMatchObject({ id: 7, campaignNo: 'C-7', count: 5, measured: 3, below: 1, needsAction: true, limit: 96.5, upper: 100 })
    expect(run.batches.map(b => b.yield)).toEqual([94.002, 0, 98.4, null, null])
    expect(run.batches[0]).toMatchObject({ no: '00717', orderId: 21, incidentId: 3, serverState: YIELD_STATE.CLOSED, state: 'done', start: '2026-11-24T08:54:00+09:00', limit: 95 })
    expect(run.batches[1]).toMatchObject({ no: 'B-718', serverState: YIELD_STATE.ACTION, limit: 97.684 })
    expect(run.batches[3].state).toBe('running')
    expect(run.batches[4]).toMatchObject({ state: 'planned', limit: null, upper: null, process: null, start: null })
    expect(raw).toEqual(original)
  })
  it('기준이 없는 제품과 미측정 완료 배치를 0이나 정상·종결로 채우지 않는다', () => {
    const [run] = activeYield(body([campaign({ yield_lower_limit: null, yield_upper_limit: null, batches: [batch('A', null, { yield_lower_limit: null, yield_upper_limit: null, state: YIELD_STATE.ACTION })] })])).runs
    expect(run).toMatchObject({ limit: null, upper: null })
    expect(run.batches[0]).toMatchObject({ yield: null, limit: null, upper: null, state: 'done', serverState: YIELD_STATE.ACTION })
  })
  it('사건이 미측정 배치에 있어도 실제 시작 전이면 현재 공정을 만들지 않는다', () => {
    const b = batch('NEXT', null, { work_start: null, work_end: null, state: YIELD_STATE.ACTION })
    expect(activeYield(body([campaign({ batches: [b] })])).runs[0].batches[0]).toMatchObject({ state: 'planned', serverState: YIELD_STATE.ACTION })
  })
  it('캠페인마다 서로 다른 기준과 서버 요약을 그대로 둔다', () => {
    const runs = activeYield(body([campaign(), campaign({ campaign_id: 8, yield_lower_limit: '80', measured_count: 0, below_limit_count: 0, needs_action: false, batches: [] })])).runs
    expect(runs.map(r => r.limit)).toEqual([96.5, 80])
    expect(runs[1]).toMatchObject({ measured: 0, below: 0, batches: [] })
    expect(activeYield(body([])).runs).toEqual([])
  })
  it.each(['', ' ', 'NaN', 'Infinity', '95%', '0x10', false, {}, []])('잘못된 수치 %j를 성공으로 처리하지 않는다', value => {
    expect(() => yieldNumber(value)).toThrow('응답 형식')
  })
  it('유효한 0과 null만 각각 보존한다', () => {
    expect([yieldNumber('0.000'), yieldNumber(0), yieldNumber(null)]).toEqual([0, 0, null])
    expect(() => activeYield(body([campaign({ measured_count: null })]))).toThrow()
    expect(() => activeYield(body([campaign({ batches: [batch('A', '95', { state: '임의 상태' })] })]))).toThrow()
  })
  it('미측정 구간을 넘는 선을 그리지 않는다', () => {
    expect(yieldSegments([{ yield: 0 }, { yield: 98 }, { yield: null }, { yield: 97 }], (b, i) => `${i},${b.yield}`)).toEqual(['0,0 1,98', '3,97'])
    expect(yieldSegments([{ yield: null }], () => 'point')).toEqual([])
  })
})

describe('제품 페이지와 실제 경로', () => {
  it('기본 20개를 넘어 다음 페이지도 읽고 product_id와 product_code를 분리한다', async () => {
    const rows = Array.from({ length: 23 }, (_, i) => product(i + 1, String(1000 + i)))
    const get = vi.fn().mockResolvedValueOnce({ items: rows.slice(0, 20), total: 23, limit: 20, offset: 0 }).mockResolvedValueOnce({ items: rows.slice(20), total: 23, limit: 20, offset: 20 })
    const result = await yieldProducts({ get })
    expect(result).toEqual(rows)
    expect(get.mock.calls.map(args => args[1])).toEqual([{ limit: 100, offset: 0 }, { limit: 100, offset: 20 }])
    expect(result[0]).toMatchObject({ product_id: 1, product_code: '1000' })
  })
  it('빈 목록에서는 캠페인을 요청하지 않는다', async () => {
    const get = vi.fn().mockResolvedValue({ items: [], total: 0, limit: 100, offset: 0 })
    expect(await createYieldApi({ get }).monitoring()).toMatchObject({ products: {}, selectedCode: '', real: true })
    expect(get).toHaveBeenCalledTimes(1)
  })
  it('서버가 앞 페이지를 반복하거나 빈 미완료 페이지를 주면 중단한다', async () => {
    for (const page of [{ items: [], total: 1, offset: 0, limit: 100 }, { items: [product(1, '13'), product(2, '13')], total: 2, offset: 0, limit: 100 }, { items: [], total: 0, offset: 20, limit: 100 }]) {
      await expect(yieldProducts({ get: async () => page })).rejects.toThrow('응답 형식')
    }
  })
  it('선택한 제품 코드만으로 캠페인을 조회하고 다른 제품 응답을 거부한다', async () => {
    const get = vi.fn().mockResolvedValueOnce({ items: [product(2, '013')], total: 1, offset: 0, limit: 100 }).mockResolvedValueOnce(body())
    const result = await createYieldApi({ get }).monitoring({ code: '013' })
    expect(result.products['013']).toMatchObject({ product_id: 2, product_code: '013' })
    expect(get.mock.calls[1].slice(0, 2)).toEqual(['/campaigns/active', { product_code: '013' }])
    get.mockResolvedValueOnce({ items: [product(2, '013')], total: 1, offset: 0, limit: 100 }).mockResolvedValueOnce({ ...body(), product_code: '13' })
    await expect(createYieldApi({ get }).monitoring({ code: '013' })).rejects.toThrow('응답 형식')
  })
  it('목록에 없는 제품 코드를 다른 제품 그래프로 바꾸지 않는다', async () => {
    const get = vi.fn().mockResolvedValue({ items: [product(2, '013')], total: 1, offset: 0, limit: 100 })
    await expect(createYieldApi({ get }).monitoring({ code: '99' })).rejects.toMatchObject({ status: 404 })
    expect(get).toHaveBeenCalledTimes(1)
  })
  it.each([0, 401, 404, 422, 503])('상태 %s 실패를 mock 성공으로 바꾸지 않는다', async status => {
    const error = Object.assign(new Error('조회 실패'), { status })
    const get = vi.fn().mockResolvedValueOnce({ items: [product(2, '013')], total: 1, offset: 0, limit: 100 }).mockRejectedValueOnce(error)
    await expect(createYieldApi({ get }).monitoring({ code: '013' })).rejects.toBe(error)
  })
})
