import { expect, it } from 'vitest'
import { createSseFrames } from './sseFrames'
import { readReportSignal, ReportStreamError } from './reportEvents'

it('실제 최초/변경 프레임·retry·heartbeat를 모든 청크 경계에서 읽는다', () => {
  const input = 'retry: 3000\r\n\r\nevent: incidents\r\ndata: {"type":"incidents"}\r\n\r\n: ping\r\n\r\nevent: incidents\r\ndata: {"type":"incidents"}\r\n\r\n'
  for (let size = 1; size <= input.length; ++size) {
    const frames = createSseFrames(() => new ReportStreamError()), events = []; let retry
    for (let at = 0; at < input.length; at += size) {
      const result = frames(input.slice(at, at + size)); events.push(...result.events)
      if (result.retry !== null) retry = result.retry
    }
    expect(retry).toBe(3000); expect(events).toHaveLength(2)
    events.forEach(frame => expect(readReportSignal(frame)).toBeUndefined())
  }
})
it('id와 payload의 행·수치·경로는 목록 자료나 cursor로 반환하지 않는다', () => {
  expect(readReportSignal({ event: 'incidents', id: '999', data: JSON.stringify({ type: 'incidents', items: [{ incident_id: 777 }], count: 99, path: '/rca/851' }) })).toBeUndefined()
})
it.each([
  { event: 'message', data: '{"type":"incidents"}' }, { event: 'notification', data: '{"type":"notification"}' },
  { event: 'incidents', data: '[DONE]' }, { event: 'incidents', data: 'invalid' },
  { event: 'incidents', data: '{}' }, { event: 'incidents', data: 'null' },
])('알림·POST·잘못된 목록 프레임을 변경 신호로 사용하지 않는다: %j', frame => {
  expect(() => readReportSignal(frame)).toThrow(ReportStreamError)
})
it('끝나지 않은 프레임은 신호를 내지 않고 큰 프레임은 업무별 오류로 중단한다', () => {
  const frames = createSseFrames(() => new ReportStreamError())
  expect(frames('event: incidents\ndata: {"type":"incidents"}').events).toEqual([])
  expect(() => frames('x'.repeat(1024 * 1024))).toThrow(ReportStreamError)
})
