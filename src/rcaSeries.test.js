import { expect, it } from 'vitest'
import { rcaSeriesPlot } from './rcaSeries'
const chart = (values, other = {}) => ({ values, batches: values.map((_, i) => String(i)), used: [], real: true, focuses: values.map((_, i) => i === values.length - 1), ...other })
it('기존 여섯 배치의 좌표 범위와 간격을 유지한다', () => {
  const plot = rcaSeriesPlot(chart([1, 2, 3, 4, 5, 6], { real: false }))
  expect(plot.points.map(p => p.x)).toEqual([44, 96, 148, 200, 252, 304])
  expect(plot.points[0].y).toBe(124); expect(plot.points.at(-1).y).toBe(62)
})
it('한 값은 가운데 점만 표시하고 없는 연결선은 만들지 않는다', () => {
  expect(rcaSeriesPlot(chart([8]))).toMatchObject({ points: [{ x: 174, y: 93, value: 8 }], base: '', focus: '' })
})
it('null 사이를 잇지 않으며 마지막 배치를 이번 배치라고 추측하지 않는다', () => {
  const p = rcaSeriesPlot(chart([2, null, 4, 8], { focuses: [true, false, false, false], used: ['R1'] }))
  expect(p.points[1].y).toBeNull(); expect(p.focus).toBe('')
  expect(p.base.split('M')).toHaveLength(2)
  expect(p.points[0].focus).toBe(true); expect(p.points.at(-1).focus).toBe(false)
})
it('0·음수·같은 값에서도 유한 좌표를 만들고 미측정만 있으면 빈 그래프다', () => {
  for (const values of [[0, 0], [-4, 0, 2], [2, 2]]) for (const p of rcaSeriesPlot(chart(values)).points) expect(Number.isFinite(p.y)).toBe(true)
  expect(rcaSeriesPlot(chart([null, null]))).toEqual({ points: [], base: '', focus: '' })
})
it('통계적 이상이나 보류만으로 채택 원인의 빨간 선을 만들지 않는다', () => {
  expect(rcaSeriesPlot(chart([1, 2], { used: [] })).focus).toBe('')
  expect(rcaSeriesPlot(chart([1, 2], { used: ['R1'] })).focus).not.toBe('')
})
