import { describe, expect, it } from 'vitest'
import { demoCurrentBatchConfig, demoCurrentBatchDisplay, hasActualBatchRecord } from './demoCurrentBatch'
import { readActiveCampaigns, withFillerCampaign, YIELD_STATE } from './yieldDashboardApi'
import { summarizeYieldCampaign } from './yieldPresentation'
import { yieldCampaignDisplay, isYieldPlaceholder } from './yieldCampaignDisplay'
import { createYieldRequest } from './yieldRequest'

const config = demoCurrentBatchConfig({ VITE_DEMO_CURRENT_BATCH: 'true' })
const planned = { batch_no: '851', order_id: 42, state: YIELD_STATE.PLANNED, yield_pct: null }
const run = (batch = planned) =>
  readActiveCampaigns(
    {
      product_code: '13',
      campaigns: [
        {
          campaign_id: 1,
          campaign_no: '920013',
          status: '운영 중',
          yield_lower_limit: '95',
          batches: [
            { batch_no: '850', state: YIELD_STATE.NORMAL, yield_pct: '98' },
            ...(batch ? [batch] : []),
            { batch_no: '852', state: YIELD_STATE.PLANNED },
          ],
        },
      ],
    },
    '13',
  )[0]
const show = (source) => demoCurrentBatchDisplay(source, '13', config)

describe('현재 공정 표시 사본', () => {
  it('미설정·빈 값·true는 켜고 명시적 false는 끄며 대상은 설정으로 바꾼다', () => {
    expect(demoCurrentBatchConfig({}).enabled).toBe(true)
    expect(demoCurrentBatchConfig({ VITE_DEMO_CURRENT_BATCH: '' }).enabled).toBe(true)
    expect(demoCurrentBatchConfig({ VITE_DEMO_CURRENT_BATCH: 'true' }).enabled).toBe(true)
    expect(demoCurrentBatchConfig({ VITE_DEMO_CURRENT_BATCH: 'false' }).enabled).toBe(false)
    expect(demoCurrentBatchConfig({ VITE_DEMO_CURRENT_PRODUCT: '', VITE_DEMO_CURRENT_CAMPAIGN: '', VITE_DEMO_CURRENT_BATCH_NO: '' })).toMatchObject({
      product: '13',
      campaign: '920013',
      batch: '851',
    })
    expect(demoCurrentBatchConfig({ VITE_DEMO_CURRENT_BATCH: '1' }).enabled).toBe(false)
    expect(demoCurrentBatchConfig({ VITE_DEMO_CURRENT_PRODUCT: '17', VITE_DEMO_CURRENT_CAMPAIGN: '144', VITE_DEMO_CURRENT_BATCH_NO: '718' })).toMatchObject({
      product: '17',
      campaign: '144',
      batch: '718',
    })
  })
  it.each([planned, null])('예정 제조지시와 없는 배치를 같은 번호 자리로 표시한다: %s', (batch) => {
    const source = run(batch),
      before = structuredClone(source),
      shown = show(source)
    expect(shown.batches.map((b) => b.no)).toEqual(['850', '851', '852'])
    expect(shown.batches[1]).toMatchObject({ no: '851', yield: null, state: 'running', demoCurrent: true })
    expect(shown.batches[1].start ?? null).toBeNull()
    expect(shown.batches[1].incidentId ?? null).toBeNull()
    expect(source).toEqual(before)
    expect(summarizeYieldCampaign(shown.sourceRun)).toEqual(summarizeYieldCampaign(source))
  })
  it('E의 기존 빈 자리와 순서를 재사용한다', () => {
    const source = run(null),
      slots = [source.batches[0], { no: '851', yield: null, placeholder: true }, source.batches[1]]
    expect(demoCurrentBatchDisplay(source, '13', config, slots).batches.map((b) => b.no)).toEqual(['850', '851', '852'])
  })
  it.each([
    { work_start: '2026-12-11T10:00:00+09:00' },
    { work_end: '2026-12-11T11:00:00+09:00' },
    { state: YIELD_STATE.CURRENT },
    { yield_pct: '0' },
    { yield_pct: '98', state: YIELD_STATE.NORMAL },
    { state: YIELD_STATE.ACTION },
    { state: YIELD_STATE.CLOSED },
    { incident_id: 73 },
  ])('실제 근거가 있으면 원본을 우선한다: %s', (fields) => {
    const source = run({ ...planned, ...fields })
    expect(hasActualBatchRecord(source.batches[1])).toBe(true)
    expect(show(source)).toBe(source)
    expect(source.batches.map((b) => b.no)).toEqual(show(run()).batches.map((b) => b.no))
  })
  it('설정 off·다른 제품/캠페인·과거·종료·알 수 없는 상태는 보완하지 않는다', () => {
    const source = run()
    expect(demoCurrentBatchDisplay(source, '13', { ...config, enabled: false })).toBe(source)
    expect(demoCurrentBatchDisplay(source, '17', config)).toBe(source)
    for (const changes of [{ name: '144' }, { history: true }, { live: false }, { filler: true }]) {
      const other = { ...source, ...changes }
      expect(show(other)).toBe(other)
    }
    const unknown = run({ ...planned, state: null })
    expect(show(unknown)).toBe(unknown)
  })
  it('880~887 합성 캠페인은 그대로 유지한다', () => {
    const runs = withFillerCampaign([run()])
    expect(demoCurrentBatchDisplay(runs[1], '13', config)).toBe(runs[1])
    expect(runs[1].batches.map((b) => b.no)).toEqual(['880', '881', '882', '883', '884', '885', '886', '887'])
  })
  it('새로고침·재시연은 조회 결과로만 재계산하며 실제 기록이 남으면 덮지 않는다', () => {
    expect(show(run()).batches[1].demoCurrent).toBe(true)
    expect(show(run({ ...planned, state: YIELD_STATE.NORMAL })).batches[1].demoCurrent).toBeUndefined()
    expect(show(run()).batches[1].demoCurrent).toBe(true)
  })
  it('API 실패는 표시 사본으로 대체하지 않는다', async () => {
    const request = createYieldRequest()
    await expect(request.read(() => Promise.reject(new Error('401'))).then(show)).rejects.toThrow('401')
  })
  it.each(['late', 'account'])('기존 요청 경계에서 늦은 예정 응답을 버린다: %s', async (reason) => {
    const request = createYieldRequest()
    let resolve,
      account = 1
    const old = request
      .read(
        () =>
          new Promise((done) => {
            resolve = done
          }),
        () => account === 1,
      )
      .then(show)
      .catch((e) => e)
    if (reason === 'account') account = 2
    else
      expect(await request.read(() => run({ ...planned, yield_pct: '98', state: YIELD_STATE.NORMAL })).then(show)).toMatchObject({
        batches: expect.arrayContaining([expect.objectContaining({ no: '851', yield: 98 })]),
      })
    resolve(run())
    expect((await old).name).toBe('AbortError')
  })
})

it.each([{ start: '2026-12-11T10:00:00+09:00' }, { end: '2026-12-11T11:00:00+09:00' }, { incidentId: 73 }])(
  '예정 상태라도 실제 근거 %s를 빈 자리로 바꾸지 않는다',
  (fields) => {
    const source = run()
    Object.assign(source.batches[1], fields)
    const slots = yieldCampaignDisplay(source).slots
    expect(isYieldPlaceholder(slots[1])).toBe(false)
    expect(demoCurrentBatchDisplay(source, '13', config, slots)).toBe(source)
  },
)
