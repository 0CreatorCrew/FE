import { expect, it } from 'vitest'
import { compile } from '@vue/compiler-dom'
import * as Vue from 'vue'
import monitoringSource from './views/Monitoring.vue?raw'
import { summarizeYieldCampaign, yieldAnalysisState, yieldPlotDomain, yieldPlotLayout, yieldPlotSegments, yieldTooltipLayout, yieldTooltipTop } from './yieldPresentation'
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
it('모든 배치가 측정됐고 모두 정상일 때 정상으로 요약한다', () => {
  expect(summarizeYieldCampaign({ batches: [batch(), batch()] })).toEqual({ active: false, low: 0, done: 2, label: '정상' })
})
it.each(['운영 중', '종료'])('연속 생산 %s 여부와 무관하게 정상·종결 측정 배치 혼합은 타정 완료로 요약한다', status => {
  const batches = [batch(), batch({ serverState: YIELD_STATE.CLOSED })]
  for (const items of [batches, [...batches].reverse()]) {
    expect(summarizeYieldCampaign({ status, batches: items })).toEqual({ active: false, low: 0, done: 2, label: '타정 완료' })
  }
})
it.each([YIELD_STATE.NORMAL, YIELD_STATE.CLOSED])('측정 배치가 %s여도 미측정 현재 공정이 남으면 정상·타정 완료·종결로 요약하지 않는다', serverState => {
  expect(summarizeYieldCampaign({ batches: [batch({ serverState }), batch({ yield: null, serverState: YIELD_STATE.CURRENT })] })).toEqual({ active: false, low: 0, done: 1, label: '진행 중' })
})
it.each([YIELD_STATE.ACTION, YIELD_STATE.CLOSED])('하한 미달 사건이 %s여도 측정 수와 하한 아래 집계를 유지한다', serverState => {
  expect(summarizeYieldCampaign({ batches: [batch(), batch({ yield: 94.217, serverState })] })).toMatchObject({ low: 1, done: 2, label: '하한 아래 1 / 2' })
})
it('빈 배치 목록을 모두 정상으로 판정하지 않는다', () => {
  expect(summarizeYieldCampaign({ batches: [] })).toEqual({ active: false, low: 0, done: 0, label: '진행 중' })
})
it('종료된 연속 생산의 과거 이력은 사건 상태 없이 기존 타정 완료 표시를 유지한다', () => {
  expect(summarizeYieldCampaign({ history: true, status: '종료', batches: [batch({ history: true, campaignLimit: 95, serverState: null })] })).toMatchObject({ label: '타정 완료', low: 0, done: 1 })
})
it('717을 포함한 15배치 과거 이력은 종결과 별개로 하한 아래 1 / 15를 유지한다', () => {
  const batches = Array.from({ length: 15 }, (_, index) => batch({ no: String(704 + index), history: true, campaignLimit: 95, serverState: null, yield: index === 13 ? 94.217 : 98.4 }))
  expect(summarizeYieldCampaign({ history: true, status: '종료', batches })).toEqual({ active: false, low: 1, done: 15, label: '하한 아래 1 / 15' })
})
it('실제 Monitoring 배지 분기가 요약 라벨·미측정·하한 집계를 그대로 표시한다', () => {
  const badges = monitoringSource.match(/<span v-if="summary\(r\)\.active" class="chip danger">[\s\S]*?<span v-else class="chip ok">[\s\S]*?<\/span>/)?.[0]
  expect(badges).toBeTruthy()
  const render = new Function('Vue', compile(badges, { mode: 'function' }).code)(Vue)
  const cases = [
    [{ batches: [batch(), batch()] }, '정상'],
    [{ batches: [batch(), batch({ serverState: YIELD_STATE.CLOSED })] }, '타정 완료'],
    [{ batches: [batch({ serverState: YIELD_STATE.CLOSED }), batch({ serverState: YIELD_STATE.CLOSED })] }, '종결'],
    [{ batches: [batch(), batch({ yield: 94.217, serverState: YIELD_STATE.ACTION })] }, '하한 아래 1 / 2'],
    [{ batches: [batch(), batch({ yield: 94.217, serverState: YIELD_STATE.CLOSED })] }, '하한 아래 1 / 2'],
    [{ batches: [batch(), batch({ yield: null, serverState: YIELD_STATE.CURRENT })] }, '진행 중'],
    [{ batches: [batch({ serverState: null })] }, '상태 기록 없음'],
    [{ history: true, status: '종료', batches: [batch({ history: true, campaignLimit: 95, serverState: null })] }, '타정 완료'],
    [{ history: true, batches: [] }, '진행 중'],
    [{ batches: [] }, '진행 중'],
  ]
  for (const [run, expected] of cases) {
    const vnode = render({ r: run, summary: summarizeYieldCampaign }, [])
    expect(vnode.children).toBe(expected)
  }
})
it.each([
  [{ serverState: YIELD_STATE.ACTION }, '조치 필요'],
  [{ yield: 101, serverState: YIELD_STATE.ACTION }, '조치 필요'],
  [{ yield: 94.217, serverState: YIELD_STATE.CLOSED }, '하한 아래 1 / 2'],
  [{ serverState: null }, '상태 기록 없음'],
])('정상 배치가 섞여도 다른 상태 %j를 정상으로 덮지 않는다', (values, label) => {
  expect(summarizeYieldCampaign({ batches: [batch(), batch(values)] }).label).toBe(label)
})
it('미측정 현재 공정·예정 배치를 정상 측정으로 세지 않는다', () => {
  expect(summarizeYieldCampaign({ batches: [batch({ yield: null, serverState: YIELD_STATE.CURRENT }), batch({ yield: null, serverState: YIELD_STATE.PLANNED })] })).toEqual({ active: false, low: 0, done: 0, label: '진행 중' })
})
it('연속 생산의 조치 필요 표식을 정상·종결 혼합으로 지우지 않는다', () => {
  expect(summarizeYieldCampaign({ needsAction: true, batches: [batch(), batch({ serverState: YIELD_STATE.CLOSED })] })).toMatchObject({ active: true, label: '조치 필요' })
})
it('선으로 표시하지 않는 배치별 하한은 축의 아래·위 범위를 넓히지 않는다', () => {
  const run = { limit: 95, batches: [batch({ yield: 98, limit: 80 }), batch({ yield: 97, limit: 99 })] }
  expect(yieldPlotDomain([run])).toEqual({ lo: 94.65, hi: 98.25 })
})
it('표시 수율과 각 연속 생산 하한선은 기존 여백 안에 모두 유지한다', () => {
  const runs = [{ limit: 95, batches: [batch({ yield: 94.217 })] }, { limit: 99, batches: [batch({ yield: 98.4 })] }]
  const domain = yieldPlotDomain(runs)
  expect(domain.lo).toBeCloseTo(94.217 - 0.35)
  expect(domain.hi).toBe(99.25)
  for (const value of [94.217, 95, 98.4, 99]) {
    expect(value).toBeGreaterThan(domain.lo)
    expect(value).toBeLessThan(domain.hi)
  }
})
it('mock에서도 실제 선에 쓰는 제품 하한을 축 기준으로 사용한다', () => {
  expect(yieldPlotDomain([{ limit: 80, batches: [batch()] }], () => 96)).toEqual({ lo: 95.65, hi: 98.25 })
})
it('미측정 값은 축에 넣지 않고 기준선만 있으면 보존하며 빈 범위는 유지한다', () => {
  expect(yieldPlotDomain([{ limit: 95, batches: [batch({ yield: null, limit: 80 })] }])).toEqual({ lo: 94.65, hi: 95.25 })
  expect(yieldPlotDomain([{ limit: null, batches: [batch({ yield: null, limit: 80 })] }])).toEqual({ lo: 0, hi: 100 })
  expect(yieldPlotDomain([])).toEqual({ lo: 0, hi: 100 })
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
it('풍선은 올린 칸의 오른쪽 옆에 둔다', () => {
  expect(yieldTooltipLayout({ left: 400, right: 500 }, { left: 0, width: 1200 })).toEqual({ left: 512, width: 208 })
})
it('오른쪽에 자리가 없으면 칸의 왼쪽 옆에 둔다', () => {
  expect(yieldTooltipLayout({ left: 1050, right: 1150 }, { left: 0, width: 1200 })).toEqual({ left: 830, width: 208 })
})
it('오른쪽에 꼭 맞게 들어가면 오른쪽에 둔다', () => {
  expect(yieldTooltipLayout({ left: 880, right: 980 }, { left: 0, width: 1200 })).toEqual({ left: 992, width: 208 })
})
it('양쪽 다 자리가 없으면 표시 영역 안으로 당긴다', () => {
  for (const box of [{ left: 20, right: 120 }, { left: 100, right: 200 }, { left: 200, right: 300 }]) {
    const viewport = { left: 8, width: 304 }
    const tip = yieldTooltipLayout(box, viewport)
    expect(tip.left).toBeGreaterThanOrEqual(viewport.left)
    expect(tip.left + tip.width).toBeLessThanOrEqual(viewport.left + viewport.width)
  }
})
it('풍선보다 좁은 표시 영역에서는 영역 폭에 맞춘다', () => {
  expect(yieldTooltipLayout({ left: 40, right: 60 }, { left: -102, width: 180 })).toMatchObject({ left: -102, width: 180 })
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

it('풍선을 옆에 둘 수 없으면 칸 아래에, 아래에도 자리가 없으면 칸 위에 둔다', () => {
  // 칸 587~771, 화면 높이 1200: 아래에 자리가 있다(771 + 8 + 85)
  expect(yieldTooltipTop({ top: 587, bottom: 771 }, 1200, 85)).toBe(864)
  // 화면 높이 900: 아래에 170이 들어가지 않아 칸 위(587 - 8 - 85)
  expect(yieldTooltipTop({ top: 587, bottom: 771 }, 900, 85)).toBe(494)
  // 위에도 자리가 없으면 화면 위 끝에서 멈춘다
  expect(yieldTooltipTop({ top: 60, bottom: 244 }, 300, 85)).toBe(93)
})

it('기존 실연동 대시보드의 숫자 좌표도 동일한 풍선 배치를 유지한다', () => {
  expect(yieldTooltipLayout(100, { left: 0, width: 500 })).toEqual({ left: 114, width: 208 })
  expect(yieldTooltipLayout(450, { left: 0, width: 500 })).toEqual({ left: 228, width: 208 })
})
