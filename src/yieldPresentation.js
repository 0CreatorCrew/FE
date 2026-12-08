import { belowYieldLimit, YIELD_STATE } from './yieldDashboardApi'

const DEFAULT_CELL_WIDTH = 104
const MIN_CELL_WIDTH = 76
const TOOLTIP_GAP = 14
export const YIELD_TOOLTIP_WIDTH = 208

export function yieldPlotLayout(batchCount, availableWidth) {
  if (!Number.isInteger(batchCount) || batchCount <= 0) return { width: 0, cellWidth: 0, centers: [] }
  const cellWidth = Number.isFinite(availableWidth) && availableWidth > 0
    ? Math.max(MIN_CELL_WIDTH, availableWidth / batchCount)
    : DEFAULT_CELL_WIDTH
  return { width: batchCount * cellWidth, cellWidth, centers: Array.from({ length: batchCount }, (_, i) => (i + 0.5) * cellWidth) }
}

// 스크롤된 표시 영역 안에 풍선을 두어 배치 수와 무관하게 읽을 수 있게 한다.
export function yieldTooltipLayout(point, viewport) {
  const width = Math.min(YIELD_TOOLTIP_WIDTH, viewport.width)
  const end = viewport.left + viewport.width - width
  const right = point + TOOLTIP_GAP
  const left = right <= end ? right : point - TOOLTIP_GAP - width
  return { left: Math.max(viewport.left, Math.min(end, left)), width }
}

export function yieldAnalysisState(record, { real, analysed, agentRunning }) {
  const running = !real && agentRunning
  const done = !!record && !running && (real ? !!record.result : analysed || !!record.rcaWorkflow?.status)
  return { running, done }
}

export function summarizeYieldCampaign(run) {
  const measured = run.batches.filter((batch) => batch.yield != null)
  const low = measured.filter((batch) => belowYieldLimit(batch)).length
  const active = run.needsAction === true || run.batches.some((batch) => batch.serverState === YIELD_STATE.ACTION)
  let label = '정상'
  if (active) label = '조치 필요'
  else if (run.history) label = '타정 완료'
  else if (!measured.length) label = '진행 중'
  else if (run.batches.some((batch) => batch.serverState == null)) label = '상태 기록 없음'
  else if (measured.every((batch) => batch.serverState === YIELD_STATE.CLOSED)) label = '종결'
  if (low) label = `하한 아래 ${low} / ${measured.length}`
  return { low, done: measured.length, active, label }
}

export function yieldPlotSegments(batches, point) {
  const segments = [[]]
  batches.forEach((batch, index) => {
    if (batch.yield == null) {
      if (segments.at(-1).length) segments.push([])
    } else segments.at(-1).push(point(batch, index))
  })
  return segments.filter((segment) => segment.length).map((segment) => segment.join(' '))
}
