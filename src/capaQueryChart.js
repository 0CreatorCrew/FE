import { CAPA_YIELD_CHART, formatCapaMetric } from './qaCapaResult'

export function capaQueryYieldPlot(comparison) {
  const chart = { ...CAPA_YIELD_CHART, width: Math.max(CAPA_YIELD_CHART.width, comparison.points.length * 130) }
  chart.right = chart.width - 30
  const { left, right, top, bottom } = chart
  const values = comparison.points.flatMap(point => [point.yield_pct, point.yield_lower_limit]).filter(Number.isFinite)
  const low = values.length ? Math.floor(Math.min(...values)) : 0
  const high = values.length ? Math.max(low + 1, Math.ceil(Math.max(...values) + 1)) : 1
  const y = value => bottom - (value - low) / (high - low) * (bottom - top)
  const step = (right - left) / Math.max(comparison.points.length, 1)
  const points = comparison.points.map((point, index) => ({ ...point, batch: point.batch_no, label: point.phase, after: point.phase === '조치 후',
    x: left + step * (index + 0.5), y: Number.isFinite(point.yield_pct) ? y(point.yield_pct) : null, text: formatCapaMetric(point.yield_pct, '%') }))
  const segments = points.slice(1).flatMap((point, index) => points[index].y != null && point.y != null
    ? [{ after: point.after, x1: points[index].x, y1: points[index].y, x2: point.x, y2: point.y }] : [])
  const bands = phaseBands(points, step, chart)
  const limits = limitSegments(points, step, y)
  return { chart, points, segments, bands, limits, low, high, empty: !values.length, boundaryX: bands.find(band => band.after)?.x ?? null }
}
function phaseBands(points, step, chart) {
  const groups = []
  for (const point of points) {
    const previous = groups.at(-1)
    if (previous?.after === point.after) previous.width += step
    else groups.push({ label: point.after ? '조치 후' : '조치 전', after: point.after, x: point.x - step / 2, width: step })
  }
  return groups.map(band => ({ ...band, y: chart.bandTop, height: chart.bottom - chart.bandTop, labelX: band.x + band.width / 2 }))
}
export function capaQueryYieldGain(comparison) {
  const before = comparison.points.filter(point => point.phase === '일탈')
  const after = comparison.points.filter(point => point.phase === '조치 후')
  return before.length === 1 && after.length === 1 && Number.isFinite(before[0].yield_pct) && Number.isFinite(after[0].yield_pct)
    ? Number((after[0].yield_pct - before[0].yield_pct).toFixed(3)) : null
}

function limitSegments(points, step, y) {
  const segments = []
  for (const point of points) {
    if (!Number.isFinite(point.yield_lower_limit)) continue
    const x1 = point.x - step / 2, x2 = point.x + step / 2
    const previous = segments.at(-1)
    if (previous?.value === point.yield_lower_limit && Math.abs(previous.x2 - x1) < 1e-8) previous.x2 = x2
    else segments.push({ x1, x2, y: y(point.yield_lower_limit), value: point.yield_lower_limit })
  }
  return segments
}
