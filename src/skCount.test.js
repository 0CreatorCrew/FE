import { beforeEach, expect, it, vi } from 'vitest'

const fresh = async () => { vi.resetModules(); return import('./skCount') }
beforeEach(() => { vi.unstubAllGlobals() })

it('본 적이 없으면 넘겨준 수를 쓰고, 본 뒤에는 그 수를 쓴다', async () => {
  const { skCount, skSeen } = await fresh()
  expect(skCount('가', 2)).toBe(2)
  skSeen('가', 5)
  expect(skCount('가', 2)).toBe(5)
  expect(skCount('나', 3)).toBe(3)
})

it('줄이 없거나 수가 아니면 적지 않고, 너무 많으면 위쪽 끝까지만 적는다', async () => {
  const { skCount, skSeen } = await fresh()
  for (const bad of [0, -1, 1.5, NaN, undefined]) skSeen('가', bad)
  expect(skCount('가', 2)).toBe(2)
  skSeen('가', 99)
  expect(skCount('가', 2)).toBe(8)
  skSeen('높이', 1318, 4000)
  expect(skCount('높이', 134, 4000)).toBe(1318)
})

it('탭의 저장소에 적어 두어 새로 고친 뒤에도 같은 수를 쓴다', async () => {
  const kept = new Map()
  vi.stubGlobal('sessionStorage', { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) })
  const first = await fresh()
  first.skSeen('가', 4)
  const second = await fresh()
  expect(second.skCount('가', 2)).toBe(4)
  kept.set('sk-count:나', '99')
  expect(second.skCount('나', 2)).toBe(2)
})

it('저장소를 쓰지 못해도 이번 방문 동안은 기억한다', async () => {
  vi.stubGlobal('sessionStorage', { getItem: () => { throw new Error('막힘') }, setItem: () => { throw new Error('막힘') } })
  const { skCount, skSeen } = await fresh()
  expect(skCount('가', 2)).toBe(2)
  skSeen('가', 3)
  expect(skCount('가', 2)).toBe(3)
})

it('여러 자료 가운데 하나라도 받는 중이면 스켈레톤을 두고, 다 온 뒤에는 다시 받아도 걷힌 채로 둔다', async () => {
  const { skAllIn } = await fresh()
  const { nextTick, ref } = await import('vue')
  const head = ref(true), body = ref(true)
  const waiting = skAllIn(() => head.value || body.value)
  expect(waiting.value).toBe(true)
  head.value = false
  await nextTick()
  expect(waiting.value).toBe(true)
  body.value = false
  await nextTick()
  expect(waiting.value).toBe(false)
  body.value = true
  await nextTick()
  expect(waiting.value).toBe(false)
})

it('처음부터 받을 것이 없으면 스켈레톤을 두지 않는다', async () => {
  const { skAllIn } = await fresh()
  expect(skAllIn(() => false).value).toBe(false)
})
