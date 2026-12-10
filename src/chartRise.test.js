import { expect, it } from 'vitest'
import { riseAt, HOLD_SECONDS, RISE_SECONDS } from './chartRise'

it('한 줄이 떠오르는 동안에는 움직이지 않고, 끝에서는 제 모양이다', () => {
  expect(riseAt(0)).toBe(0)
  expect(riseAt(HOLD_SECONDS)).toBe(0)
  expect(riseAt(RISE_SECONDS)).toBe(1)
})

it('뒤로 가지 않으며 튕기지 않는다', () => {
  let last = 0
  for (let s = 0; s <= RISE_SECONDS; s += 0.02) { const now = riseAt(s); expect(now).toBeGreaterThanOrEqual(last); expect(now).toBeLessThanOrEqual(1); last = now }
})
