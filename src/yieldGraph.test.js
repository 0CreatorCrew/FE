import { expect, it } from 'vitest'
import { yieldGraphDomain, yieldRunSummary } from './yieldGraph'
import { YIELD_STATE } from './yieldApi'

it('축은 실제 측정값과 표시할 하한선만 사용하고 상한·미표시 배치 기준은 제외한다', () => {
  const runs = [{ limit: 95, upper: 1000, batches: [{ yield: 98.4, limit: 1, upper: 2000 }] }]
  expect(yieldGraphDomain(runs, [95])).toEqual({ lo: 94.65, hi: 98.65 })
  runs[0].upper = 10000
  runs[0].batches[0].upper = 20000
  expect(yieldGraphDomain(runs, [95])).toEqual({ lo: 94.65, hi: 98.65 })
})

it('다른 연속 생산의 하한과 실제0은 축에 반영하고 미측정·기준 없음은0으로 만들지 않는다', () => {
  const runs = [{ batches: [{ yield: 98.4 }, { yield: null }] }]
  expect(yieldGraphDomain(runs, [80, 95, null])).toEqual({ lo: 79.65, hi: 98.65 })
  expect(yieldGraphDomain([{ batches: [{ yield: 0 }] }], [95])).toEqual({ lo: -0.35, hi: 95.25 })
  expect(yieldGraphDomain([{ batches: [{ yield: null }] }], [null])).toEqual({ lo: 0, hi: 100 })
})

it('서버가 정상으로 준 측정 배치만 정상 배지의 근거로 쓴다', () => {
  const run = { below: 0, measured: 1, needsAction: false, batches: [
    { yield: 98.4, serverState: YIELD_STATE.NORMAL },
    { yield: null, serverState: YIELD_STATE.CURRENT },
  ] }
  expect(yieldRunSummary(run)).toEqual({ low: 0, done: 1, active: false, normal: true })
  expect(yieldRunSummary({ ...run, batches: [{ yield: 98.4, serverState: YIELD_STATE.CLOSED }] }).normal).toBe(false)
})

it('하한 미달 수와 다른 서버 조치 필요 상태를 덮어쓰지 않는다', () => {
  const run = { below: 0, measured: 1, needsAction: true, batches: [{ yield: 101, serverState: YIELD_STATE.ACTION }] }
  expect(yieldRunSummary(run)).toEqual({ low: 0, done: 1, active: true, normal: false })
  expect(yieldRunSummary({ ...run, below: 2, measured: 3 })).toMatchObject({ low: 2, done: 3, active: true })
})

it('미측정 배치가 없거나0개여도 정상 배지를 만들지 않고0%는 실제 측정으로 센다', () => {
  const run = { below: 0, measured: 0, needsAction: false, batches: [] }
  expect(yieldRunSummary(run).normal).toBe(false)
  expect(yieldRunSummary({ ...run, batches: [{ yield: null, serverState: YIELD_STATE.PLANNED }] }).normal).toBe(false)
  expect(yieldRunSummary({ ...run, measured: 1, batches: [{ yield: 0, serverState: YIELD_STATE.NORMAL }] }).normal).toBe(true)
})
