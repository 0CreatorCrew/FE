import { describe, expect, it, vi } from 'vitest'
import { DEMO_CAMPAIGN_KEY, buildDemoCampaign, readDemoCampaign, withDemoBatchCard, withDemoCampaign, withDemoHistory } from './demoCampaign'
import { yieldBatchDetail, yieldProcessSteps } from './yieldBatchCard'

const memory = () => {
  const map = new Map()
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), map }
}
const serverRun = (extra = {}) => ({
  id: 3, name: '920013', live: true, startedAt: '2026-11-24T08:54:00', limit: 95, upper: 100,
  batches: [{ no: '850', yield: 98.4, start: '2026-11-24T08:54:00', real: true }], ...extra,
})

describe('시연 캠페인 880~887', () => {
  it('앞 4개는 정상, 5번째는 현재 공정, 나머지는 예정이다', async () => {
    const storage = memory()
    const runs = await withDemoCampaign(async () => [serverRun()], { storage, enabled: true })({ code: '13' })
    expect(runs).toHaveLength(2)
    const demo = runs[1]
    expect(runs[0].name).toBe('920013')
    expect(demo.name).toBe('920014')
    expect(demo.live).toBe(true)
    expect(demo.batches.map((b) => b.no)).toEqual(['880', '881', '882', '883', '884', '885', '886', '887'])
    expect(demo.batches.map((b) => b.serverState)).toEqual(['정상', '정상', '정상', '정상', '현재 공정', '예정', '예정', '예정'])
    expect(demo.batches.map((b) => b.yield)).toEqual([98.612, 98.905, 98.377, 99.041, null, null, null, null])
    expect(demo.batches.map((b) => b.state)).toEqual(['done', 'done', 'done', 'done', 'running', 'planned', 'planned', 'planned'])
    expect(demo.batches.every((b) => b.yield == null || b.yield >= b.limit)).toBe(true)
    expect(demo.batches[0].start).toBe('2026-11-24T09:14:00')
    expect(demo.batches[4].end).toBeNull()
  })

  it('처음 한 번 만들어 저장하고, 그 뒤로는 저장한 것을 쓴다', async () => {
    const storage = memory()
    const first = await withDemoCampaign(async () => [serverRun()], { storage, enabled: true })({ code: '13' })
    expect(storage.map.has(DEMO_CAMPAIGN_KEY)).toBe(true)
    const later = await withDemoCampaign(async () => [serverRun({ startedAt: '2027-01-01T00:00:00', limit: 90 })], { storage, enabled: true })({ code: '13' })
    expect(later[1]).toEqual(first[1])
  })

  it('다른 제품, 빈 응답, 번호가 겹치는 서버 배치, 꺼 둔 설정에서는 붙이지 않는다', async () => {
    const on = { storage: memory(), enabled: true }
    expect(await withDemoCampaign(async () => [serverRun()], on)({ code: '17' })).toHaveLength(1)
    expect(await withDemoCampaign(async () => [], on)({ code: '13' })).toEqual([])
    const clash = serverRun({ batches: [{ no: '884', yield: 98, real: true }] })
    expect(await withDemoCampaign(async () => [clash], on)({ code: '13' })).toHaveLength(1)
    const active = async () => [serverRun()]
    expect(withDemoCampaign(active, { enabled: false })).toBe(active)
  })

  it('저장한 값이 깨졌으면 버리고 다시 만든다', async () => {
    const storage = memory()
    storage.setItem(DEMO_CAMPAIGN_KEY, '{"version":1,"campaign":{}}')
    expect(readDemoCampaign(storage)).toBeNull()
    const runs = await withDemoCampaign(async () => [serverRun()], { storage, enabled: true })({ code: '13' })
    expect(runs[1].batches).toHaveLength(8)
  })

  it('시작 시각을 모르면 884가 3시간 전에 시작한 것으로 맞춘다', async () => {
    const now = new Date(2026, 11, 10, 12, 0).getTime()
    const run = serverRun({ startedAt: null, batches: [{ no: '850', yield: 98.4, start: null, real: true }] })
    const runs = await withDemoCampaign(async () => [run], { storage: memory(), enabled: true, now: () => now })({ code: '13' })
    expect(runs[1].batches[4].start).toBe('2026-12-10T09:20:00')
  })

  it('시연 배치의 카드는 서버를 부르지 않고, 다른 배치는 서버에 묻는다', async () => {
    const storage = memory()
    await withDemoCampaign(async () => [serverRun()], { storage, enabled: true })({ code: '13' })
    const server = vi.fn(async () => 'server')
    const card = withDemoBatchCard(server, { storage, enabled: true })

    const done = await card({ code: '13', batch: '883' })
    expect(server).not.toHaveBeenCalled()
    expect(yieldProcessSteps(done).map((s) => s.note)).toEqual(['완료', '완료', '완료', '완료', '완료'])
    expect(yieldProcessSteps(done)[2].value).toBe('99.041 %')
    expect(done.glance.shortQty).toBe(0)
    expect(done.glance.press).toBe('타정기 2')
    expect(done.glance.lot).toBe('206')
    expect(done.basic.usual).toEqual({ value: 98.631, count: 3, batches: ['880', '881', '882'] })
    expect(JSON.stringify(done)).not.toContain('시연')
    expect(yieldBatchDetail({ no: '883', yield: 99.041, limit: 95, serverState: '정상', real: true }, done)).toMatchObject({ kind: 'ok', verdict: null })

    const running = await card({ code: '13', batch: '884' })
    expect(yieldProcessSteps(running).map((s) => s.tone)).toEqual(['done', 'done', 'going', 'wait', 'wait'])
    expect(running.glance.y).toBeNull()

    const planned = await card({ code: '13', batch: '886' })
    expect(yieldProcessSteps(planned).map((s) => s.note)).toEqual(['수행 전', '수행 전', '수행 전', '수행 전', '수행 전'])

    expect(await card({ code: '13', batch: '850' })).toBe('server')
    expect(await card({ code: '17', batch: '884' })).toBe('server')
    expect(server).toHaveBeenCalledTimes(2)
  })

  it('만든 값은 서버 응답과 같은 열을 가진다', () => {
    const { campaign, cards } = buildDemoCampaign({ anchor: new Date(2026, 10, 24, 9, 14).getTime() })
    expect(Object.keys(campaign.batches[0]).sort()).toEqual(['batch_no', 'incident_id', 'order_id', 'process_name', 'state', 'work_end', 'work_start', 'yield_lower_limit', 'yield_pct', 'yield_upper_limit'])
    expect(cards['880'].current.min_good_qty).toBe(1824000)
    expect(cards['880'].current.good_qty).toBe(1893350)
    expect(cards['887'].current).toBeNull()
  })

  it('과거 이력에는 조회 기간 안에 끝난 880~883만 붙인다', async () => {
    const storage = memory()
    const server = (from, to) => async () => ({ code: '13', from, to, count: 1, below: 0,
      runs: [{ id: 2, name: '920012', batches: [{ no: '849', yield: 98.002, campaignLimit: 95, history: true, real: true }] }] })
    // 만들어 둔 것이 없으면 그대로
    expect((await withDemoHistory(server('2026-11-01', '2026-11-30'), { storage, enabled: true })({ code: '13' })).count).toBe(1)
    await withDemoCampaign(async () => [serverRun()], { storage, enabled: true })({ code: '13' })

    const all = await withDemoHistory(server('2026-11-01', '2026-11-30'), { storage, enabled: true })({ code: '13' })
    expect(all.count).toBe(5)
    expect(all.below).toBe(0)
    expect(all.runs[1].batches.map((b) => b.no)).toEqual(['880', '881', '882', '883'])
    expect(all.runs[1].batches.every((b) => b.history && b.state === 'done')).toBe(true)

    const part = await withDemoHistory(server('2026-11-01', '2026-11-25'), { storage, enabled: true })({ code: '13' })
    expect(part.runs[1].batches.map((b) => b.no)).toEqual(['880', '881'])
    expect((await withDemoHistory(server('2026-10-01', '2026-10-31'), { storage, enabled: true })({ code: '13' })).runs).toHaveLength(1)
    expect((await withDemoHistory(server('2026-11-01', '2026-11-30'), { storage, enabled: true })({ code: '17' })).count).toBe(1)
  })
})
