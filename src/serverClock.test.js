import { expect, it, vi } from 'vitest'
import { currentServerTime, receiveServerTime } from './serverClock'
it('서버 Date와 경과 시간으로 시계를 유지하며 잘못된 헤더는 무시한다', () => {
  const timer = vi.spyOn(performance, 'now').mockReturnValue(100)
  try {
    expect(currentServerTime()).toBeNull()
    receiveServerTime('Thu, 10 Dec 2026 07:30:00 GMT')
    timer.mockReturnValue(1600)
    expect(currentServerTime()).toBe(Date.parse('2026-12-10T07:30:00Z') + 1500)
    receiveServerTime(null)
    expect(currentServerTime()).toBe(Date.parse('2026-12-10T07:30:00Z') + 1500)
  } finally { timer.mockRestore() }
})
