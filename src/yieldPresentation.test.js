import { expect, it } from 'vitest'
import { summarizeYieldCampaign, yieldPlotSegments } from './yieldPresentation'
import { YIELD_STATE } from './yieldDashboardApi'
const batch = (values = {}) => ({ real: true, yield: 98, limit: 95, serverState: YIELD_STATE.NORMAL, ...values })
it('수율이 정상 범위여도 사건이 조치 필요이면 조치 필요로 요약한다', () => {
  expect(summarizeYieldCampaign({ batches: [batch({ serverState: YIELD_STATE.ACTION })] })).toMatchObject({ active: true, low: 0, label: '조치 필요' })
})
it('미측정 수율을 측정 수·하한 아래 건수에 넣지 않는다', () => {
  expect(summarizeYieldCampaign({ batches: [batch({ yield: null }), batch({ yield: 94 })] })).toMatchObject({ done: 1, low: 1, label: '하한 아래 1 / 1' })
})
it('과거 이력에는 정상·종결 사건 상태를 만들지 않는다', () => {
  expect(summarizeYieldCampaign({ history: true, batches: [batch({ history: true, campaignLimit: 95, serverState: null })] }).label).toBe('타정 완료')
  expect(summarizeYieldCampaign({ history: true, batches: [batch({ yield: null })] }).label).toBe('타정 완료')
})
it('완료 사건은 정상 수율이라도 종결로 요약한다', () => {
  expect(summarizeYieldCampaign({ batches: [batch({ serverState: YIELD_STATE.CLOSED })] }).label).toBe('종결')
})
it('미측정 배치 양쪽의 실측값을 선으로 이어 추정하지 않는다', () => {
  const batches = [batch(), batch({ yield: null }), batch(), batch()]
  expect(yieldPlotSegments(batches, (_, index) => String(index))).toEqual(['0', '2 3'])
  expect(yieldPlotSegments([batch({ yield: null })], () => '0')).toEqual([])
})
