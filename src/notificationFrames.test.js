import { expect, it } from 'vitest'
import { createNotificationFrames, NotificationStreamError } from './notificationFrames'
import { readNotificationEvent } from './notificationData'

const raw = { notification_id: 17, recipient_id: 7, notification_type: 'RCA 완료', type_label: '서버 이름', title: '제목', popup_title: '전면 제목',
  summary: '서버 본문', created_at: '2026-12-08T09:00:00+09:00', read: false, read_at: null, yield_detail: null,
  target: { order_id: 3, batch_no: 'LOT-007', step_no: null, incident_id: null, process_name: null, report: null } }
const frame = (patch = {}) => ({ event: 'notification', id: '17', data: JSON.stringify({ type: 'notification', content: raw, unread_count: 3 }), ...patch })

it('문자별 청크·CRLF·여러 data 줄을 합치며 heartbeat와 retry는 알림으로 만들지 않는다', () => {
  const parse = createNotificationFrames(), events = [], retries = []
  for (const char of ': ping\r\n\r\nretry: 4500\r\n\r\nid: 17\r\nevent: notification\r\ndata: {"type":\r\ndata: "notification"}\r\n\r\n') {
    const result = parse(char)
    events.push(...result.events)
    if (result.retry !== null) retries.push(result.retry)
  }
  expect(events).toEqual([{ event: 'notification', id: '17', data: '{"type":\n"notification"}' }])
  expect(retries).toEqual([4500])
})

it('끝나지 않은 이벤트는 전송하지 않으며 ID나 data를 다음 이벤트로 물려주지 않는다', () => {
  const parse = createNotificationFrames()
  expect(parse('id: 17\nevent: notification\ndata: one\n').events).toEqual([])
  expect(parse('\n').events).toEqual([{ event: 'notification', id: '17', data: 'one' }])
  expect(parse('data: two\n\n').events).toEqual([{ event: '', id: null, data: 'two' }])
  expect(parse('retry: -1\nretry: nope\n\n').retry).toBeNull()
})

it('완전한 event ID·payload ID·종류·null과 문자열 배치를 기존 변환으로 검증한다', () => {
  expect(readNotificationEvent(frame())).toMatchObject({ unreadCount: 3, notification: { id: 17, recipientId: 7, target: { batchNo: 'LOT-007', incidentId: null, report: null } } })
})

it.each([{ id: '16' }, { id: '0' }, { id: '17x' }, { id: null }, { event: 'message' }, { data: '[DONE]' },
  { data: JSON.stringify({ type: 'other', content: raw, unread_count: 0 }) },
  { data: JSON.stringify({ type: 'notification', content: raw, unread_count: null }) },
])('처리하지 못한 이벤트는 cursor로 쓰지 않는다: %j', patch => {
  expect(() => readNotificationEvent(frame(patch))).toThrow()
})

it('한도가 넘는 미완성 프레임을 쌓지 않는다', () => {
  expect(() => createNotificationFrames()('data: ' + 'x'.repeat(1024 * 1024))).toThrow(NotificationStreamError)
})
