import { belowYieldLimit, YIELD_STATE } from './yieldDashboardApi'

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
