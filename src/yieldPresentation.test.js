import { expect, it } from 'vitest'
import { summarizeYieldCampaign, yieldAnalysisState, yieldPlotLayout, yieldPlotSegments, yieldTooltipLayout } from './yieldPresentation'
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

it('한 배치는 카드의 가용 폭 전체에 하한선을 놓고 점을 가운데에 둔다', () => {
  expect(yieldPlotLayout(1, 960)).toEqual({ width: 960, cellWidth: 960, centers: [480] })
})
it('두 배치는 같은 전체 폭을 나누고 각각의 칸 가운데에 놓는다', () => {
  expect(yieldPlotLayout(2, 960)).toEqual({ width: 960, cellWidth: 480, centers: [240, 720] })
})
it('여러 배치에서도 반올림 때문에 오른쪽 끝에 남는 빈 폭을 만들지 않는다', () => {
  const plot = yieldPlotLayout(7, 1001)
  expect(plot.width).toBe(1001)
  expect(plot.centers[0]).toBe(plot.cellWidth / 2)
  expect(plot.centers.at(-1) + plot.cellWidth / 2).toBeCloseTo(plot.width)
})
it('좁은 화면에서는 기존 최소 칸 폭을 유지해 가로 스크롤할 수 있다', () => {
  const plot = yieldPlotLayout(10, 320)
  expect(plot.width).toBe(760)
  expect(plot.cellWidth).toBe(76)
  expect(plot.centers).toHaveLength(10)
})
it('창 폭을 바꾸면 점·선택 칸·전체 표시 영역이 같은 비율로 바뀐다', () => {
  const wide = yieldPlotLayout(2, 960), narrow = yieldPlotLayout(2, 480)
  expect(narrow.width).toBe(wide.width / 2)
  expect(narrow.cellWidth).toBe(wide.cellWidth / 2)
  expect(narrow.centers).toEqual(wide.centers.map(x => x / 2))
})
it('배치가 없으면 가짜 칸이나 무한 좌표를 만들지 않는다', () => {
  expect(yieldPlotLayout(0, 960)).toEqual({ width: 0, cellWidth: 0, centers: [] })
})
it.each([undefined, 0, NaN, Infinity, -1])('폭을 아직 읽지 못한 경우(%s) 기존 기본 칸으로 시작한다', width => {
  expect(yieldPlotLayout(2, width)).toEqual({ width: 208, cellWidth: 104, centers: [52, 156] })
})
it('한 점만 있는 응답에 연결할 가짜 배치나 좌표를 추가하지 않는다', () => {
  const plot = yieldPlotLayout(1, 960)
  expect(yieldPlotSegments([batch()], (b, i) => `${plot.centers[i]},${b.yield}`)).toEqual(['480,98'])
})
it('미측정 칸은 위치를 유지하고 값·연결선을 만들지 않는다', () => {
  const batches = [batch(), batch({ yield: null }), batch()]
  const plot = yieldPlotLayout(batches.length, 900)
  expect(yieldPlotSegments(batches, (b, i) => `${plot.centers[i]},${b.yield}`)).toEqual(['150,98', '750,98'])
  expect(yieldPlotSegments(batches.map(() => batch({ yield: null })), () => 'fake')).toEqual([])
})
it('한 배치의 풍선도 넓어진 칸의 끝 대신 점 가까이에 표시한다', () => {
  expect(yieldTooltipLayout(480, { left: -102, width: 1062 })).toEqual({ left: 494, width: 208 })
})
it('오른쪽 점의 풍선은 왼쪽으로 돌려 표시 영역 안에 둔다', () => {
  expect(yieldTooltipLayout(900, { left: -102, width: 1062 })).toEqual({ left: 678, width: 208 })
})
it('좌우로 스크롤해도 풍선이 현재 보이는 영역을 벗어나지 않는다', () => {
  for (const scroll of [0, 228, 456]) {
    const viewport = { left: scroll - 102, width: 304 }
    const tip = yieldTooltipLayout(scroll + 160, viewport)
    expect(tip.left).toBeGreaterThanOrEqual(viewport.left)
    expect(tip.left + tip.width).toBeLessThanOrEqual(viewport.left + viewport.width)
  }
})
it('풍선보다 좁은 표시 영역에서는 영역 폭에 맞춘다', () => {
  expect(yieldTooltipLayout(50, { left: -102, width: 180 })).toEqual({ left: -102, width: 180 })
})

it('실제 배치 카드는 mock 완료·실행·보완 상태를 분석 결과로 사용하지 않는다', () => {
  expect(yieldAnalysisState({ rcaWorkflow: { status: '보완 필요' } }, { real: true, analysed: true, agentRunning: true })).toEqual({ running: false, done: false })
})
it('mock 보완 제출 건은 최초 분석 플래그가 없어도 보관된 결과를 표시한다', () => {
  expect(yieldAnalysisState({ rcaWorkflow: { status: '보완 필요' } }, { real: false, analysed: false, agentRunning: false })).toEqual({ running: false, done: true })
})
it('mock 분석 중에는 완료 결과를 표시하지 않는다', () => {
  expect(yieldAnalysisState({ result: {} }, { real: false, analysed: true, agentRunning: true })).toEqual({ running: true, done: false })
})
it('실제 결과가 있으면 표시하고 상세가 없으면 완료 상태를 만들지 않는다', () => {
  expect(yieldAnalysisState({ result: {} }, { real: true, analysed: false, agentRunning: false })).toEqual({ running: false, done: true })
  expect(yieldAnalysisState(null, { real: false, analysed: true, agentRunning: false })).toEqual({ running: false, done: false })
})
