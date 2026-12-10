import { belowYieldLimit, YIELD_STATE } from './yieldDashboardApi'

const DEFAULT_CELL_WIDTH = 104
const MIN_CELL_WIDTH = 76
export const YIELD_TOOLTIP_WIDTH = 208

export function yieldPlotLayout(batchCount, availableWidth) {
  if (!Number.isInteger(batchCount) || batchCount <= 0) return { width: 0, cellWidth: 0, centers: [] }
  const cellWidth = Number.isFinite(availableWidth) && availableWidth > 0
    ? Math.max(MIN_CELL_WIDTH, availableWidth / batchCount)
    : DEFAULT_CELL_WIDTH
  return { width: batchCount * cellWidth, cellWidth, centers: Array.from({ length: batchCount }, (_, i) => (i + 0.5) * cellWidth) }
}

// 풍선은 올린 칸의 오른쪽 옆에 둔다. 오른쪽에 자리가 없으면 왼쪽 옆에 두고, 양쪽 다 없으면 표시 영역 안으로 당긴다
export function yieldTooltipLayout(box, viewport, gap = 12) {
  if (typeof box === 'number') {
    const width = Math.min(YIELD_TOOLTIP_WIDTH, viewport.width), end = viewport.left + viewport.width - width
    const right = box + 14, left = right <= end ? right : box - 14 - width
    return { left: Math.max(viewport.left, Math.min(end, left)), width }
  }
  const width = Math.min(YIELD_TOOLTIP_WIDTH, viewport.width)
  const start = viewport.left
  const end = viewport.left + viewport.width - width
  const right = box.right + gap
  const left = box.left - gap - width
  const side = right <= end ? 'right' : left >= start ? 'left' : 'right'
  return { left: Math.max(start, Math.min(end, side === 'right' ? right : left)), width }
}

export function yieldAnalysisState(record, { real, analysed, agentRunning }) {
  const running = real ? !!record?.rca?.running : agentRunning
  const done = !!record && !running && (real ? !!record.result : analysed || !!record.rcaWorkflow?.status)
  return { running, done }
}

export function summarizeYieldCampaign(run) {
  const measured = run.batches.filter((batch) => batch.yield != null)
  const low = measured.filter((batch) => belowYieldLimit(batch)).length
  const active = run.needsAction === true || run.batches.some((batch) => batch.serverState === YIELD_STATE.ACTION)
  let label = '진행 중'
  if (active) label = '조치 필요'
  else if (run.history) label = '타정 완료'
  else if (!measured.length) label = '진행 중'
  else if (run.batches.some((batch) => batch.serverState == null)) label = '상태 기록 없음'
  else if (measured.length === run.batches.length) {
    if (measured.every((batch) => batch.serverState === YIELD_STATE.NORMAL)) label = '정상'
    else if (measured.every((batch) => batch.serverState === YIELD_STATE.CLOSED)) label = '종결'
    else if (measured.every((batch) => [YIELD_STATE.NORMAL, YIELD_STATE.CLOSED].includes(batch.serverState))) label = '타정 완료'
  }
  if (low) label = `하한 아래 ${low} / ${measured.length}`
  return { low, done: measured.length, active, label }
}

// 점으로 그리는 수율과 실제 하한선만 축에 넣는다. 배치별 판정 기준은 선이 아니다.
export function yieldPlotDomain(runs, limitForRun = (run) => run.limit) {
  const values = runs.flatMap((run) => [...run.batches.map((batch) => batch.yield), limitForRun(run)]).filter((value) => value != null)
  if (!values.length) return { lo: 0, hi: 100 }
  return { lo: Math.min(...values) - 0.35, hi: Math.max(...values) + 0.25 }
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

// 풍선을 칸 옆에 둘 수 없을 때의 세로 가운데 자리. 칸 아래에 두고, 아래에 자리가 없으면 칸 위에 둔다(칸을 덮지 않게). half는 풍선 높이의 절반
export function yieldTooltipTop(box, viewportHeight, half, gap = 8) {
  return box.bottom + gap + 2 * half <= viewportHeight - gap ? box.bottom + gap + half : Math.max(gap + half, box.top - gap - half)
}
