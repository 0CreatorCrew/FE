import { expect, it } from 'vitest'
import { riseAt, RISE_SECONDS } from './chartRise'

it('처음에는 한 줄이고, 끝에서는 제 값이다', () => {
  expect(riseAt(0)).toBe(0)
  expect(riseAt(RISE_SECONDS)).toBe(1)
})

it('뒤로 가지 않으며 튕기지 않는다', () => {
  let last = 0
  for (let s = 0; s <= RISE_SECONDS; s += 0.02) { const now = riseAt(s); expect(now).toBeGreaterThanOrEqual(last); expect(now).toBeLessThanOrEqual(1); last = now }
})

it('점의 차례와 상관없이 같은 때에 같은 만큼 움직인다', () => {
  expect(riseAt(0.2, 0, 10)).toBe(riseAt(0.2, 9, 10))
  expect(riseAt(0.2)).toBeGreaterThan(0)
})
