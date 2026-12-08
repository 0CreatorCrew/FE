import { expect, it } from 'vitest'
import { createYieldRequest } from './yieldRequest'
const deferred = () => {
  let resolve
  const promise = new Promise((done) => {
    resolve = done
  })
  return { promise, resolve }
}
it('제품·기간 변경 때 앞 요청을 취소하고 취소를 무시한 늦은 결과도 버린다', async () => {
  const request = createYieldRequest(),
    first = deferred()
  let signal
  const old = request
    .read((s) => {
      signal = s
      return first.promise
    })
    .catch((error) => error)
  expect(await request.read(() => '새 제품')).toBe('새 제품')
  expect(signal.aborted).toBe(true)
  first.resolve('이전 제품')
  expect((await old).name).toBe('AbortError')
})
it('계정 세대가 달라지면 이미 진행 중이던 결과를 버린다', async () => {
  const request = createYieldRequest(),
    pending = deferred()
  let account = 1
  const old = request
    .read(
      () => pending.promise,
      () => account === 1,
    )
    .catch((error) => error)
  account = 2
  pending.resolve('첫 계정')
  expect((await old).name).toBe('AbortError')
})
it('화면 해제·과거 이력 이탈 때 요청을 취소한다', async () => {
  const request = createYieldRequest(),
    pending = deferred()
  const old = request.read(() => pending.promise).catch((error) => error)
  request.cancel()
  pending.resolve('늦은 결과')
  expect((await old).name).toBe('AbortError')
})
