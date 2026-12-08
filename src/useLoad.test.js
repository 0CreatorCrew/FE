import { expect, it } from 'vitest'
import { useLoad } from './api'

const gate = () => { const calls = []; return { calls, fn: () => new Promise((ok, no) => calls.push({ ok, no })) } }
const tick = () => new Promise(r => setTimeout(r))

it('뒤에서 다시 받는 동안 보이던 자료와 불러오는 중 표시가 바뀌지 않는다', async () => {
  const g = gate(), list = useLoad(g.fn)
  g.calls[0].ok(['가']); await tick()
  list.refresh()
  expect([list.loading.value, list.data.value, list.error.value]).toEqual([false, ['가'], null])
  g.calls[1].ok(['나']); await tick()
  expect([list.loading.value, list.data.value]).toEqual([false, ['나']])
})

it('실패한 채로 뒤에서 다시 받으면 안내가 끊기지 않고, 성공하면 사라진다', async () => {
  const g = gate(), list = useLoad(g.fn), first = new Error('1'), second = new Error('2')
  g.calls[0].no(first); await tick()
  list.refresh()
  expect([list.loading.value, list.error.value]).toEqual([false, first])
  g.calls[1].no(second); await tick()
  expect([list.loading.value, list.error.value, list.data.value]).toEqual([false, second, null])
  list.refresh(); g.calls[2].ok(['가']); await tick()
  expect([list.error.value, list.data.value]).toEqual([null, ['가']])
})

it('자료가 보이던 중 뒤에서 받은 것이 실패하면 자료를 그대로 두고 실패만 따로 적는다', async () => {
  const g = gate(), list = useLoad(g.fn), fail = new Error('x')
  g.calls[0].ok(['가']); await tick()
  list.refresh(); g.calls[1].no(fail); await tick()
  expect([list.error.value, list.data.value, list.stale.value]).toEqual([null, ['가'], fail])
  list.refresh(); g.calls[2].ok(['나']); await tick()
  expect([list.data.value, list.stale.value]).toEqual([['나'], null])
})

it('뒤에서 받는 중에 단추로 다시 불러오면 스켈레톤이 되고 앞 응답은 버린다', async () => {
  const g = gate(), list = useLoad(g.fn)
  g.calls[0].ok(['가']); await tick()
  list.refresh(); list.reload()
  expect(list.loading.value).toBe(true)
  g.calls[1].ok(['옛']); await tick()
  expect(list.loading.value).toBe(true)
  g.calls[2].ok(['새']); await tick()
  expect([list.loading.value, list.data.value]).toEqual([false, ['새']])
})

it('처음 불러오는 중에 온 뒤쪽 요청은 스켈레톤을 그대로 둔다', async () => {
  const g = gate(), list = useLoad(g.fn)
  list.refresh()
  expect(list.loading.value).toBe(true)
  g.calls[1].ok(['가']); await tick()
  expect([list.loading.value, list.data.value]).toEqual([false, ['가']])
})

it('단추로 다시 불러오면 스켈레톤으로 돌아가고 앞의 실패는 지운다', async () => {
  const g = gate(), list = useLoad(g.fn)
  g.calls[0].no(new Error('1')); await tick()
  list.reload()
  expect([list.loading.value, list.error.value]).toEqual([true, null])
})

it('뒤에서 받다가 로그인이 풀렸거나 권한이 없어진 것을 알면 보던 자료를 두지 않고 안내로 바꾼다', async () => {
  for (const status of [401, 403]) {
    const g = gate(), list = useLoad(g.fn), fail = Object.assign(new Error('x'), { status })
    g.calls[0].ok(['가']); await tick()
    list.refresh(); g.calls[1].no(fail); await tick()
    expect([list.error.value, list.data.value, list.stale.value]).toEqual([fail, null, null])
  }
})
