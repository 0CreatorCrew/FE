import { expect, it } from 'vitest'
import { springDone, springStep } from './spring'

const run = (seconds, dt = 1 / 60) => { let s = { x: 0, v: 0 }, peak = 0; for (let t = 0; t < seconds; t += dt) { s = springStep(s, dt); peak = Math.max(peak, s.x) } return { s, peak } }

it('빠르게 펴져 0.3초 안에 목표를 넘고, 넘친 정도는 2할 안쪽이다', () => {
  const { s, peak } = run(0.3)
  expect(s.x).toBeGreaterThan(1)
  expect(peak).toBeLessThan(1.2)
})

it('천천히 가라앉아 2초 뒤에는 멈춘다', () => {
  expect(springDone(run(0.5).s)).toBe(false)
  expect(springDone(run(2).s)).toBe(true)
})

it('프레임이 길게 끊겨도 값이 튀지 않는다', () => {
  const s = springStep({ x: 0, v: 0 }, 0.5)
  expect(s.x).toBeGreaterThan(0.5)
  expect(s.x).toBeLessThan(1.3)
})
