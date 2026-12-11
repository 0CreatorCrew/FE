import { expect, it, vi } from 'vitest'
import { createRcaReadState } from './rcaReadState'
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { promise, resolve, reject } }
it('동일 초기화는 진행 중 요청을 공유하고 성공 뒤 로딩을 해제한다', async () => {
  const wait = deferred(), fetch = vi.fn(() => wait.promise), state = createRcaReadState(fetch, () => ['pro', 1])
  const first = state.load({ id: 1 }), second = state.load({ id: 1 })
  expect(first).toBe(second); expect(fetch).toHaveBeenCalledTimes(1); expect(state.loading).toBe(true)
  wait.resolve({ batch: '717' }); await first
  expect(state).toMatchObject({ loading: false, error: null, data: { batch: '717' } })
})
it('빠른 범주 전환은 취소를 무시한 늦은 이전 근거를 버린다', async () => {
  const first = deferred(), second = deferred(), signals = []
  const state = createRcaReadState((query, { signal }) => { signals.push(signal); return query.tab === 'method' ? first.promise : second.promise }, () => [1, 1])
  const a = state.load({ id: 1, tab: 'method' }), b = state.load({ id: 1, tab: 'machine' })
  expect(signals[0].aborted).toBe(true)
  second.resolve('new'); await b; first.resolve('old'); await a
  expect(state.data).toBe('new'); expect(state.loading).toBe(false)
})
it('사건 전환 중 이전 요청 실패가 새 로딩·오류를 덮지 않는다', async () => {
  const old = deferred(), next = deferred()
  const state = createRcaReadState(query => query.id === 1 ? old.promise : next.promise, () => [1, 1])
  const a = state.load({ id: 1 }), b = state.load({ id: 2 })
  old.reject(new Error('old')); await a
  expect(state.loading).toBe(true); expect(state.error).toBeNull()
  next.resolve('new'); await b; expect(state.data).toBe('new')
})
it('로그아웃은 표시 자료를 비우고 이전 계정의 늦은 응답을 반영하지 않는다', async () => {
  const wait = deferred(); let user = [1, 1]
  const state = createRcaReadState(() => wait.promise, () => user)
  const pending = state.load({ id: 1 }); user = null; await state.load({ id: 1 })
  wait.resolve('private'); await pending
  expect(state).toMatchObject({ data: null, error: null, loading: false })
})
it('같은 사용자 재로그인의 인증 세대도 분리한다', async () => {
  const old = deferred(), next = deferred(); let user = [1, 1], calls = 0
  const state = createRcaReadState(() => ++calls === 1 ? old.promise : next.promise, () => user)
  const a = state.load({ id: 1 }); user = [1, 2]; const b = state.load({ id: 1 })
  old.resolve('old'); await a; expect(state.data).toBeNull(); expect(state.loading).toBe(true)
  next.resolve('new'); await b; expect(state.data).toBe('new')
})
it('identity 감시 이전에 계정이 바뀌어도 현재 계정 자료로 수락하지 않는다', async () => {
  const wait = deferred(); let user = [1, 1]
  const state = createRcaReadState(() => wait.promise, () => user)
  const pending = state.load({ id: 1 }); user = [2, 2]; wait.resolve('old'); await pending
  expect(state).toMatchObject({ data: null, loading: false })
})
it('화면 이탈·취소 후 늦은 오류와 응답을 버린다', async () => {
  const wait = deferred(), fetch = vi.fn(() => wait.promise), state = createRcaReadState(fetch, () => [1, 1])
  const pending = state.load({ id: 1 }); state.dispose(); wait.reject(new DOMException('cancelled', 'AbortError')); await pending
  expect(fetch.mock.calls[0][1].signal.aborted).toBe(true)
  expect(state).toMatchObject({ data: null, loading: false, error: null })
})
it.each([401, 403, 404, 422, 503, 0])('오류 %s에서 로딩을 끝내고 명시적으로 재시도한다', async status => {
  const error = { status }, fetch = vi.fn().mockRejectedValueOnce(error).mockResolvedValueOnce('retry')
  const state = createRcaReadState(fetch, () => [1, 1]); await state.load({ id: 1 })
  expect(state).toMatchObject({ data: null, loading: false, error })
  await state.reload(); expect(state).toMatchObject({ data: 'retry', loading: false, error: null })
})
it('범주 전환 중 성공 자료를 비우고 빈 응답을 이전 근거와 구분한다', async () => {
  const empty = deferred(), fetch = vi.fn().mockResolvedValueOnce({ rows: ['자재 근거'] }).mockReturnValueOnce(empty.promise)
  const state = createRcaReadState(fetch, () => [1, 'process', 1])
  await state.load({ id: 1, category: 'material' })
  const pending = state.load({ id: 1, category: 'method' })
  expect(state).toMatchObject({ data: null, loading: true, error: null })
  empty.resolve({ rows: [], series: [] }); await pending
  expect(state).toMatchObject({ data: { rows: [], series: [] }, loading: false, error: null })
})
it.each([403, 503, 0])('성공 뒤 real 실패 %s가 이전 사건 자료를 남기지 않는다', async status => {
  const error = { status }, fetch = vi.fn().mockResolvedValueOnce({ batch: '717' }).mockRejectedValueOnce(error)
  const state = createRcaReadState(fetch, () => [1, 'process', 1])
  await state.load({ id: 1 }); await state.load({ id: 2 })
  expect(state).toMatchObject({ data: null, loading: false, error })
})
it('계정·역할 전환 뒤 이전 오류는 새 계정의 빈 결과를 덮지 않는다', async () => {
  const old = deferred(), next = deferred(); let user = [1, 'process', 1], calls = 0
  const state = createRcaReadState(() => ++calls === 1 ? old.promise : next.promise, () => user)
  const a = state.load({ id: 1 }); user = [2, 'quality', 2]; const b = state.load({ id: 1 })
  next.resolve({ rows: [] }); await b; old.reject({ status: 403 }); await a
  expect(state).toMatchObject({ data: { rows: [] }, loading: false, error: null })
})

it('같은 계정·사건·범주의 갱신은 본문을 유지하고 실제 오류면 제거한다', async () => {
  const next = deferred(), fetch = vi.fn().mockResolvedValueOnce({ result: { batch: '851' } }).mockReturnValueOnce(next.promise)
  const state = createRcaReadState(fetch, () => [1, 'quality', 1])
  await state.load({ id: 1 }); const before = state.data
  const pending = state.reload()
  expect(state.data).toBe(before); expect(state.loading).toBe(true)
  next.reject({ status: 503 }); await pending
  expect(state).toMatchObject({data:null,loading:false,error:{status:503}})
})
it('다른 실행이 확인되면 같은 사건이라도 이전 완료 결과를 제거한다', async () => {
  const next = deferred(), run = { run_id: 'old', run_no: 1, status: 'done' }
  const state = createRcaReadState(vi.fn().mockResolvedValueOnce({ result: { run } }).mockReturnValueOnce(next.promise), () => [1, 'process', 1])
  await state.load({id:1,expectedRun:run})
  const pending = state.load({id:1,expectedRun:{...run,run_id:'new',run_no:2}}, true)
  expect(state.data).toBeNull(); next.resolve({result:{run:{...run,run_id:'new',run_no:2}}}); await pending
})
