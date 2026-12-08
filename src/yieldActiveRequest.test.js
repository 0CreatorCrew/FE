import { expect, it } from 'vitest'
import { createYieldActiveRequest } from './yieldActiveRequest'
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { promise, resolve, reject } }

it('제품을 바꾼 뒤 느린 이전 성공이 새 제품을 덮지 않는다', async () => {
  const request = createYieldActiveRequest(), old = deferred()
  let oldSignal
  const previous = request.read(signal => { oldSignal = signal; return old.promise })
  expect(await request.read(async () => 'new')).toBe('new')
  expect(oldSignal.aborted).toBe(true)
  old.resolve('old')
  expect(await previous).toBeNull()
})
it('화면 이탈·로그아웃 취소 뒤 이전 성공과 실패를 모두 버린다', async () => {
  for (const fail of [false, true]) {
    const request = createYieldActiveRequest(), pending = deferred()
    const result = request.read(() => pending.promise)
    request.cancel()
    if (fail) pending.reject(new Error('old user error'))
    else pending.resolve('old user data')
    expect(await result).toBeNull()
  }
})
it('선택 문맥이 바뀌면 취소를 아직 실행하지 않았어도 이전 값을 버린다', async () => {
  const request = createYieldActiveRequest(), pending = deferred()
  let selected = '13'
  const result = request.read(() => pending.promise, () => selected === '13')
  selected = '17'; pending.resolve('13 data')
  expect(await result).toBeNull()
})
it('현재 요청의 실패는 그대로 전달하고 다시 조회할 수 있다', async () => {
  const request = createYieldActiveRequest(), error = new Error('503')
  await expect(request.read(async () => { throw error })).rejects.toBe(error)
  expect(await request.read(async () => [])).toEqual([])
})
