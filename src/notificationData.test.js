import { expect, it } from 'vitest'
import { readNotificationItem, readNotificationPage, readNotificationCount, readNotificationReceipt, mergeNotifications } from './notificationData'

const item = (changes = {}) => ({
  notification_id: 9, recipient_id: 7, notification_type: '수율 일탈', type_label: '서버 표시명', title: '번호 없는 제목',
  popup_title: '서버 전면 제목', summary: '<img src=x onerror=alert(1)>', created_at: '2026-12-08T09:00:00+09:00', read: false, read_at: null,
  target: { order_id: 21, batch_no: 'LOT-00851', step_no: null, incident_id: null, process_name: null, report: null },
  yield_detail: { process_name: '타정', yield_pct: '94.217', yield_lower_limit: '95.000', shortfall: '0.783', unit: '%p' }, ...changes,
})

it('서버 식별자와 문자열 배치, nullable 필드, 표시 문자열과 감지 당시 값을 보존한다', () => {
  const result = readNotificationItem(item())
  expect(result).toMatchObject({ id: 9, recipientId: 7, batch: 'LOT-00851', read: false, unread: true, readAt: null,
    createdAt: '2026-12-08T09:00:00+09:00', kind: 'deviation', title: '번호 없는 제목', typeLabel: '서버 표시명',
    text: '<img src=x onerror=alert(1)>', target: { orderId: 21, batchNo: 'LOT-00851', stepNo: null, incidentId: null, report: null },
    yieldDetail: { yieldPct: 94.217, yieldLowerLimit: 95, shortfall: 0.783 } })
  expect(result).not.toHaveProperty('to')
  expect(result).not.toHaveProperty('recent')
})

it.each(['새 알림', '__proto__', 'constructor'])('알 수 없는 유형 %s와 이동 대상에 경로나 사건 번호를 만들지 않는다', (type) => {
  const raw = item({ notification_type: type, yield_detail: null })
  raw.target.report = 'https://untrusted.example'
  raw.target.batch_no = '0007'
  expect(readNotificationItem(raw)).toMatchObject({ type, kind: null, batch: '0007', yieldDetail: null,
    target: { incidentId: null, report: 'https://untrusted.example' } })
})

it('상한 초과의 null 부족분과 이상 추세를 구분한다', () => {
  const raw = item({ notification_type: '수율 이상' })
  raw.yield_detail.shortfall = null
  expect(readNotificationItem(raw)).toMatchObject({ kind: 'trend', yieldDetail: { shortfall: null } })
})

it('빈 페이지라도 전체 미읽음 수를 보존하고 페이지 커서와 분리한다', () => {
  expect(readNotificationPage({ items: [], unread_count: 31, next_before_id: null }))
    .toEqual({ items: [], unreadCount: 31, nextBeforeId: null })
  expect(readNotificationCount({ unread_count: 0 })).toBe(0)
})

it('읽음 응답의 최신 사건을 보존하고 같은 ID의 페이지 중복은 최신 항목으로 합친다', () => {
  const raw = item({ read: true, read_at: '2026-12-08T10:00:00+09:00' })
  raw.target.incident_id = 81
  const result = readNotificationReceipt({ notification: raw, unread_count: 23 })
  expect(result).toMatchObject({ notification: { read: true, unread: false, target: { incidentId: 81, stepNo: null } }, unreadCount: 23 })
  expect(mergeNotifications([readNotificationItem(item())], [result.notification, result.notification])).toEqual([result.notification])
})

it.each([
  () => readNotificationCount({ unread_count: -1 }),
  () => readNotificationPage({ items: [], unread_count: 0, next_before_id: 0 }),
  () => readNotificationItem(item({ notification_id: '9' })),
  () => readNotificationItem(item({ read: 'false' })),
  () => readNotificationItem(item({ target: { ...item().target, batch_no: 851 } })),
  () => readNotificationItem(item({ yield_detail: { ...item().yield_detail, yield_pct: '' } })),
  () => readNotificationReceipt({ notification: item(), unread_count: 0 }),
])('잘못된 응답을 빈 목록이나 성공으로 바꾸지 않는다', (read) => expect(read).toThrow('응답'))

it.each([
  ['RCA 완료', 'RCA 보고서 작성 완료', 7],
  ['RCA 승인', 'RCA 보고서 승인 완료', 7],
])('A 작업 계약의 %s는 서버 표시·수신자·rca target을 그대로 보존한다 (fixture)', (type, label, recipient) => {
  const raw = item({ notification_type: type, type_label: label, title: label, popup_title: label, recipient_id: recipient, yield_detail: null })
  raw.target = { ...raw.target, incident_id: 27, report: 'rca' }
  expect(readNotificationItem(raw)).toMatchObject({ type, typeLabel: label, title: label, popupTitle: label, recipientId: recipient, target: { incidentId: 27, report: 'rca' } })
})
