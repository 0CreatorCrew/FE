import { expect, it } from 'vitest'
import { riseAt, RISE_SECONDS } from './chartRise'

it('한 줄에서 시작해 제 값에서 끝난다', () => {
  expect(riseAt(0, 0)).toBe(0)
  expect(riseAt(RISE_SECONDS, 0)).toBe(1)
  expect(riseAt(RISE_SECONDS, 30)).toBe(1)
})

it('왼쪽 점이 먼저 움직이고, 뒤로 가지 않으며 튕기지 않는다', () => {
  expect(riseAt(0.2, 0)).toBeGreaterThan(riseAt(0.2, 3))
  let last = 0
  for (let s = 0; s <= RISE_SECONDS; s += 0.02) { const now = riseAt(s, 2); expect(now).toBeGreaterThanOrEqual(last); expect(now).toBeLessThanOrEqual(1); last = now }
})

it('점이 많아도 맨 뒤 점은 정해진 시간 안에 제 값에 닿는다', () => {
  expect(riseAt(8 * 0.045 + 0.7, 40)).toBe(1)
})
