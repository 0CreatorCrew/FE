import { expect, it } from 'vitest'
import { riseAt, riseDelay, RISE_SECONDS } from './chartRise'

it('처음에는 한 줄이고, 끝에서는 모든 점이 제 값이다', () => {
  for (const count of [1, 2, 6, 40]) for (let i = 0; i < count; i++) { expect(riseAt(0, i, count)).toBe(0); expect(riseAt(RISE_SECONDS, i, count)).toBe(1) }
})

it('점마다 뒤로 가지 않으며 튕기지 않는다', () => {
  for (const index of [0, 3, 9]) {
    let last = 0
    for (let s = 0; s <= RISE_SECONDS; s += 0.02) { const now = riseAt(s, index, 10); expect(now).toBeGreaterThanOrEqual(last); expect(now).toBeLessThanOrEqual(1); last = now }
  }
})

it('왼쪽 점이 먼저 움직이고 오른쪽 점이 차례로 따라온다', () => {
  expect(riseDelay(0, 6)).toBe(0)
  expect(riseDelay(5, 6)).toBeCloseTo(0.35)
  expect(riseAt(0.2, 0, 6)).toBeGreaterThan(riseAt(0.2, 2, 6))
  expect(riseAt(0.2, 5, 6)).toBe(0)
})

it('점이 많아도 맨 끝 점은 0.6초 안에 움직이기 시작한다', () => {
  expect(riseDelay(39, 40)).toBeCloseTo(0.6)
  expect(riseDelay(0, 1)).toBe(0)
})
