const LEFT = 44, RIGHT = 304, TOP = 62, BOTTOM = 124
export function rcaSeriesPlot(chart) {
  const values = chart.values, measured = values.filter(Number.isFinite)
  if (!measured.length) return { points: [], base: '', focus: '' }
  const lo = Math.min(...measured), hi = Math.max(...measured), span = hi - lo || 1
  const points = values.map((value, index) => ({
    value, batch: chart.batches[index],
    x: values.length === 1 ? (LEFT + RIGHT) / 2 : LEFT + index * (RIGHT - LEFT) / (values.length - 1),
    y: !Number.isFinite(value) ? null : hi === lo ? (TOP + BOTTOM) / 2 : BOTTOM - (value - lo) / span * (BOTTOM - TOP),
    focus: chart.focuses ? chart.focuses[index] : index === values.length - 1,
  }))
  let base = '', focus = ''
  points.forEach((point, i) => {
    const previous = points[i - 1]
    if (!previous || previous.y === null || point.y === null) return
    const path = `M${previous.x} ${previous.y.toFixed(1)} L${point.x} ${point.y.toFixed(1)} `
    if ((point.focus || previous.focus) && (!chart.real || chart.used.length)) focus += path
    else base += path
  })
  return { points, base: base.trim(), focus: focus.trim() }
}
