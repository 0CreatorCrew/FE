import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useLoad } from './api'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })
const after = (ms, value) => () => new Promise((resolve) => setTimeout(() => resolve(value), ms))

it('스켈레톤이 나타나기 전(0.15초 안)에 온 자료는 바로 보인다', async () => {
  const list = useLoad(after(100, ['가']))
  await vi.advanceTimersByTimeAsync(100)
  expect([list.loading.value, list.data.value]).toEqual([false, ['가']])
})

it('스켈레톤이 막 나타난 참에 온 자료는 0.3초를 채운 뒤에 보인다', async () => {
  const list = useLoad(after(200, ['가']))
  await vi.advanceTimersByTimeAsync(200)
  expect([list.loading.value, list.data.value]).toEqual([true, null])
  await vi.advanceTimersByTimeAsync(249)
  expect(list.loading.value).toBe(true)
  await vi.advanceTimersByTimeAsync(1)
  expect([list.loading.value, list.data.value]).toEqual([false, ['가']])
})

it('충분히 오래 보인 뒤에 온 자료는 기다리지 않는다', async () => {
  const list = useLoad(after(700, ['가']))
  await vi.advanceTimersByTimeAsync(700)
  expect([list.loading.value, list.data.value]).toEqual([false, ['가']])
})

it('기다리는 동안 다시 불러오면 앞의 자료는 버린다', async () => {
  let n = 0
  const list = useLoad(() => after(200, ['가' + ++n])())
  await vi.advanceTimersByTimeAsync(200)
  list.reload()
  // 앞 자료(가1)는 도중에 한 번도 보이지 않는다
  await vi.advanceTimersByTimeAsync(250)
  expect([list.loading.value, list.data.value]).toEqual([true, null])
  await vi.advanceTimersByTimeAsync(450)
  expect([list.loading.value, list.data.value]).toEqual([false, ['가2']])
})
