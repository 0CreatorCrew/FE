import { beforeEach, describe, expect, it, vi } from 'vitest'
import { toast } from './toast'

describe('토스트', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    toast.items = []
    toast.last = { text: '', at: 0 }
  })

  it('같은 글은 앞의 것이 떠 있는 5초 동안 다시 띄우지 않고, 다른 글은 바로 띄운다', () => {
    expect(toast.once('fail', '가', 10_000)).toBe(true)
    expect(toast.once('fail', '가', 14_999)).toBe(false)
    expect(toast.once('fail', '나', 14_999)).toBe(true)
    expect(toast.once('fail', '나', 20_000)).toBe(true)
    expect(toast.items.map((i) => i.text)).toEqual(['가', '나', '나'])
  })

  it('실패 토스트는 5초 뒤 닫히지만, 닫기 단추에 초점이 있으면 초점이 떠날 때까지 남는다', () => {
    toast.show('fail', '가')
    toast.show('fail', '나')
    const [a, b] = toast.items.map((i) => i.id)
    toast.hold(b, true)
    vi.advanceTimersByTime(5000)
    expect(toast.items.map((i) => i.id)).toEqual([b])
    toast.hold(b, false)
    expect(toast.items).toEqual([])
    expect(a).not.toBe(b)
  })

  it('초점이 들어왔다 5초 전에 나가면 제때 닫힌다', () => {
    toast.show('fail', '가')
    const id = toast.items[0].id
    toast.hold(id, true)
    toast.hold(id, false)
    expect(toast.items.length).toBe(1)
    vi.advanceTimersByTime(5000)
    expect(toast.items).toEqual([])
  })
})
