import { expect, it } from 'vitest'
import { notificationBadge, notificationRow, notificationEntryMessage, selectNotificationCenter } from './notificationPresentation'
import { reportListDate } from './reportListUi'

const item = { id: 91, read: true, unread: false, createdAt: '2020-08-26T17:12:00+09:00',
  title: '배치 번호 없는 제목', text: '<script>문자열</script>', target: { orderId: 12, batchNo: 'LOT-007', incidentId: 8, stepNo: 3, report: 'rca' } }

it('목록이 있어도 전체 0이면 배지를 숨기며 미조회·실패를 0으로 확정하지 않는다', () => {
  expect(notificationBadge(0)).toMatchObject({ visible: false, text: '0' })
  expect(notificationBadge(37)).toMatchObject({ visible: true, text: '37' })
  expect(notificationBadge(null)).toMatchObject({ visible: true, text: '?' })
  expect(notificationBadge(0, true)).toMatchObject({ visible: true, text: '!' })
})

it('공정·QA의 real 상태는 하나이며 mock 두 출처는 별도로 유지한다', () => {
  const centers = { server: {}, quality: {}, process: {} }
  expect(selectNotificationCenter(true, false, centers)).toBe(centers.server)
  expect(selectNotificationCenter(true, true, centers)).toBe(centers.server)
  expect(selectNotificationCenter(false, false, centers)).toBe(centers.process)
  expect(selectNotificationCenter(false, true, centers)).toBe(centers.quality)
})

it('서버 시각을 기존 날짜 함수로 표시하고 mock 방금이나 HTML을 만들지 않는다', () => {
  const row = notificationRow(item), formatted = reportListDate(Date.parse(item.createdAt))
  expect(`${row.day} ${row.time}`).toBe(formatted)
  expect(row.text).toBe('<script>문자열</script>')
  expect(row.read).toBe(true)
  expect(row).not.toHaveProperty('to')
  expect(notificationRow({ ...item, createdAt: 'invalid' })).toMatchObject({ day: '기록 없음', time: '' })
})

it('문자열 배치와 서버 사건이 있어도 현재 미연결 문서를 mock 주소로 바꾸지 않는다', () => {
  expect(notificationEntryMessage(item)).toContain('Batch LOT-007의 실제 RCA 보고서 화면은 아직 연결되지 않았습니다')
  expect(notificationEntryMessage({ ...item, target: { ...item.target, report: 'https://unsafe.example' } })).toContain('지원하지 않습니다')
  expect(notificationEntryMessage(item)).not.toContain('/reports/')
})

it('null 사건의 실제 배치를 확인하되 다른 order_id·배치를 섞지 않는다', () => {
  const notice = { ...item, target: { ...item.target, incidentId: null } }
  expect(notificationEntryMessage(notice, { orderId: 12, batchNo: 'LOT-007', productCode: '0013' })).toContain('Code 0013, Batch LOT-007')
  expect(() => notificationEntryMessage(notice, { orderId: 91, batchNo: 'LOT-007' })).toThrow('식별자')
  expect(() => notificationEntryMessage(notice, { orderId: 12, batchNo: '7' })).toThrow('식별자')
})
