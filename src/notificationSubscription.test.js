import { afterEach, expect, it, vi } from 'vitest'
import { createNotificationCenter } from './notificationCenter'
import { ApiError } from './http'
import { notificationRetry } from './notificationSubscription'

const centers = []
afterEach(() => { centers.splice(0).forEach(center => center.dispose()); vi.useRealTimers() })
const item = (id = 9, person = 7) => ({ id, recipientId: person, read: false, unread: true, createdAt: new Date(id * 1000).toISOString(),
  title: '서버 제목', text: '서버 요약', target: { batchNo: 'LOT-007', orderId: 4, incidentId: 12, report: 'rca' } })
const page = person => ({ items: [item(9, person)], unreadCount: 4, nextBeforeId: 9 })
const flush = async () => { for (let i = 0; i < 25; ++i) await Promise.resolve() }
function setup(live = true) {
  const connections = []
  const api = { notificationPage: vi.fn(async query => query?.beforeId ? { items: [], unreadCount: 0, nextBeforeId: null } : page(7)), notificationUnreadCount: vi.fn(async () => 5), readNotification: vi.fn(),
    notificationEvents: vi.fn((handlers, options) => {
      const pending = Promise.withResolvers()
      connections.push({ handlers, options, pending })
      handlers.onOpen()
      return pending.promise
    }) }
  const center = createNotificationCenter(api, { live })
  centers.push(center)
  return { api, center, connections }
}
const emit = (connection, id, person = 7) => connection.handlers.onEvent({ notification: item(id, person), unreadCount: 999 })

it('초기 조회 후 연결 직전 새 알림을 after_id로 받고 닫힌 센터의 배지도 갱신한다', async () => {
  const { api, center, connections } = setup(), list = Promise.withResolvers()
  api.notificationPage.mockReturnValueOnce(list.promise)
  center.setUser(7, 1); await flush()
  expect(api.notificationEvents).not.toHaveBeenCalled()
  list.resolve(page(7)); await flush()
  expect(connections[0].options.afterId).toBe(9)
  expect(center.open).toBe(false)
  emit(connections[0], 31); await flush()
  expect(center.items.map(n => n.id)).toEqual([31, 9])
  expect(center.unread).toBe(5)
  emit(connections[0], 31); await flush()
  center.setUser(7, 1); center.toggle(); center.close(); await flush()
  expect(api.notificationEvents).toHaveBeenCalledTimes(1)
  expect(center.items.filter(n => n.id === 31)).toHaveLength(1)
  expect(api.readNotification).not.toHaveBeenCalled()
})

it('빈 첫 목록의 시작 cursor는 0이며 실제 새 알림을 놓치지 않는다', async () => {
  const { api, center, connections } = setup()
  api.notificationPage.mockResolvedValue({ items: [], unreadCount: 0, nextBeforeId: null })
  center.setUser(7, 1); await flush()
  expect(connections[0].options.afterId).toBe(0)
  emit(connections[0], 42); await flush()
  expect(center.items.map(n => n.id)).toEqual([42])
})

it('종료 후 서버 retry의 하한을 지키고 마지막 유효 ID로 한 번만 재연결한다', async () => {
  vi.useFakeTimers()
  const { api, center, connections } = setup()
  center.setUser(7, 1); await flush()
  emit(connections[0], 31)
  connections[0].handlers.onRetry(0)
  connections[0].pending.resolve(); await flush()
  expect(center.error).toMatchObject({ status: 0 })
  expect(center.countError).toBeNull()
  expect(center.unread).toBe(5)
  expect(center.items.map(n => n.id)).toEqual([31, 9])
  await vi.advanceTimersByTimeAsync(999)
  expect(api.notificationEvents).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(1)
  expect(api.notificationEvents).toHaveBeenCalledTimes(2)
  expect(connections[1].options.afterId).toBe(31)
  expect(center.error).toBeNull()
  expect(api.notificationUnreadCount.mock.calls.length).toBeGreaterThanOrEqual(2)
  emit(connections[1], 31); await flush()
  expect(center.items.filter(n => n.id === 31)).toHaveLength(1)
  expect(notificationRetry(100000, 5)).toBe(30000)
  expect(notificationRetry(3000, 1)).toBe(6000)
})

it.each([401, 403, 404, 422])('HTTP %s는 자동 재연결하지 않고 기존 오류·재시도를 쓴다', async status => {
  vi.useFakeTimers()
  const { api, center } = setup()
  api.notificationEvents.mockRejectedValueOnce(new ApiError(status, '서버 연결 오류', 'test'))
  center.setUser(7, 1); await flush()
  expect(center.error.status).toBe(status)
  await vi.advanceTimersByTimeAsync(60000)
  expect(api.notificationEvents).toHaveBeenCalledTimes(1)
  await center.load(); await flush()
  expect(api.notificationEvents).toHaveBeenCalledTimes(2)
})

it('이전 A 연결이 취소를 무시해도 A→B→A 목록·cursor·예약을 바꾸지 못한다', async () => {
  vi.useFakeTimers()
  const { api, center, connections } = setup()
  center.setUser(7, 1); await flush()
  const a = connections[0]
  emit(a, 31)
  api.notificationPage.mockImplementation(async () => page(8))
  center.setUser(8, 2); await flush()
  expect(a.options.signal.aborted).toBe(true)
  expect(connections[1].options.afterId).toBe(9)
  api.notificationPage.mockImplementation(async () => page(7))
  center.setUser(7, 3); await flush()
  const next = connections[2]
  emit(a, 999)
  a.pending.resolve(); await flush()
  expect(center.items.map(n => n.id)).toEqual([9])
  expect(next.options.afterId).toBe(9)
  next.pending.reject(new ApiError(503, '일시 장애', 'test')); await flush()
  center.setUser(null, 4)
  await vi.advanceTimersByTimeAsync(60000)
  expect(api.notificationEvents).toHaveBeenCalledTimes(3)
  expect(center.items).toEqual([])
  expect(center.unread).toBeNull()
})

it('잘못된 수신자의 이벤트는 반영하거나 cursor로 처리하지 않는다', async () => {
  vi.useFakeTimers()
  const { center, connections } = setup()
  center.setUser(7, 1); await flush()
  let error
  try { emit(connections[0], 31, 8) } catch (cause) { error = cause }
  expect(error.name).toBe('NotificationStreamError')
  connections[0].pending.reject(error); await flush()
  expect(center.items.map(n => n.id)).toEqual([9])
  await center.load(); await flush()
  expect(connections[1].options.afterId).toBe(9)
})

it('mock 모드는 HTTP 알림 상태를 써도 실서버 구독을 시작하지 않는다', async () => {
  const { api, center } = setup(false)
  center.setUser(7, 1); await center.load()
  expect(api.notificationEvents).not.toHaveBeenCalled()
})

it('실제 팝업은 첫 목록을 제외하고 새 SSE 자료만 큐에 넣으며 닫기는 읽음과 분리한다', async () => {
  const { api, center, connections } = setup(); center.setUser(7, 1, 'process'); await flush()
  expect(center.alarm.item).toBeNull()
  emit(connections[0], 31); emit(connections[0], 32); emit(connections[0], 31); await flush()
  expect(center.alarm.item).toMatchObject({ id: 31, title: '서버 제목', target: { report: 'rca', incidentId: 12 } })
  expect(center.items.filter(n => n.id === 31)).toHaveLength(1)
  center.alarm.close(); expect(center.alarm.item.id).toBe(32)
  center.alarm.close(); expect(center.alarm.item).toBeNull()
  center.toggle(); await center.load(); emit(connections[0], 32); await flush()
  expect(center.alarm.item).toBeNull(); expect(api.readNotification).not.toHaveBeenCalled()
  expect(api.notificationEvents).toHaveBeenCalledTimes(1)
})
it('팝업과 센터는 읽음·이동을 공유하고 이동 실패 뒤 읽음을 되돌리지 않는다', async () => {
  const { api, center, connections } = setup(); center.setUser(7, 1, 'process'); await flush(); emit(connections[0], 31)
  const read = { ...item(31), read: true, unread: false }
  api.readNotification.mockResolvedValue({ notification: read, unreadCount: 0 })
  const nav = { current: () => true, valid: () => true, resolve: vi.fn(async () => ({ path: '/reports/incidents/12/rca' })), navigate: vi.fn(async () => { throw new Error('이동 오류') }) }
  await center.alarm.visit(center.alarm.item, nav)
  expect(center.alarm.item.read).toBe(true); expect(center.alarm.message(31)).toBe('이동 오류')
  expect(api.readNotification).toHaveBeenCalledTimes(1)
  api.notificationPage.mockResolvedValue({ items: [read], unreadCount: 0, nextBeforeId: null }); nav.navigate.mockResolvedValue(true)
  await center.alarm.visit(center.alarm.item, nav)
  expect(center.alarm.item).toBeNull(); expect(api.readNotification).toHaveBeenCalledTimes(1)
})
it('팝업은 같은 수신자 자료라도 서버 유형·제목을 임의 필터링하지 않고 계정/역할 경계에서 비운다', async () => {
  const { api, center, connections } = setup(); center.setUser(7, 1, 'process'); await flush()
  connections[0].handlers.onEvent({ notification: { ...item(31), type: '서버가 확정할 유형', popupTitle: '실제 제목', text: '실제 요약' }, unreadCount: 999 })
  expect(center.alarm.item).toMatchObject({ popupTitle: '실제 제목', text: '실제 요약' })
  center.suspend(7, 1, 'process'); expect(center.alarm.item).toBeNull()
  center.setUser(7, 1, 'process'); await flush(); emit(connections[0], 999); expect(center.alarm.item).toMatchObject({ id: 31 })
  expect(center.items.some(item => item.id === 999)).toBe(false)
  api.notificationPage.mockResolvedValue(page(8)); center.setUser(8, 2, 'quality'); await flush()
  expect(center.alarm.item).toBeNull(); expect(center.items.every(n => n.recipientId === 8)).toBe(true)
})

it.each([['RCA 완료', 7, 'process'], ['RCA 승인', 7, 'process']])('%s는 담당 계정의 같은 상태·배지·팝업 경로를 사용한다 (A 계약 fixture)', async (type, person, role) => {
  const { api, center, connections } = setup(); api.notificationPage.mockImplementation(async query => query?.beforeId ? { items: [], unreadCount: 0, nextBeforeId: null } : page(person))
  center.setUser(person, 1, role); await flush()
  connections[0].handlers.onEvent({ notification: { ...item(31, person), type, popupTitle: type, target: { batchNo: 'LOT-007', orderId: 4, incidentId: 12, report: 'rca' } }, unreadCount: 999 })
  await flush()
  if (type === 'RCA 승인') expect(center.alarm.item).toBeNull()
  else expect(center.alarm.item).toMatchObject({ id: 31, type, recipientId: person, target: { report: 'rca' } })
  expect(center.items.some(n => n.id === 31)).toBe(true); expect(center.unread).toBe(1)
  expect(api.notificationEvents).toHaveBeenCalledTimes(1); expect(api.readNotification).not.toHaveBeenCalled()
})

it('숨김 이벤트도 cursor를 전진시키고 재접속에서 다시 팝업하지 않는다', async () => {
  vi.useFakeTimers()
  const { center, connections } = setup(); center.setUser(7, 1, 'process'); await flush()
  connections[0].handlers.onEvent({ notification: { ...item(200), type: 'CAPA 완료' }, unreadCount: 999 })
  expect(center.items.some(n => n.id === 200)).toBe(false); expect(center.alarm.item).toBeNull()
  connections[0].pending.resolve(); await flush(); await vi.advanceTimersByTimeAsync(3000)
  expect(connections[1].options.afterId).toBe(200)
  connections[1].handlers.onEvent({ notification: { ...item(200), type: 'CAPA 완료' }, unreadCount: 999 })
  expect(center.alarm.item).toBeNull()
})

it('공정 새 수율 일탈 SSE는 전면 알림으로 전달하고 동일 이벤트는 반복하지 않는다', async () => {
  const { center, connections } = setup()
  center.setUser(7, 1, 'process'); await flush()
  const notification = { ...item(83), type: '수율 일탈', kind: 'deviation',
    target: { batchNo: '851', orderId: 41, incidentId: 10, report: 'incident' } }
  connections[0].handlers.onEvent({ notification, unreadCount: 1 }); await flush()
  expect(center.alarm.item).toMatchObject({ id: 83, type: '수율 일탈' })
  center.alarm.close()
  connections[0].handlers.onEvent({ notification, unreadCount: 1 }); await flush()
  expect(center.alarm.item).toBeNull()
})


it('닫은 일탈 전면 알림은 같은 계정 인증 복구 뒤 재표시하지 않는다', async () => {
  const { center, connections } = setup()
  center.setUser(7, 1, 'process'); await flush()
  connections[0].handlers.onEvent({ notification: { ...item(83), type: '수율 일탈', target: { batchNo: '851', report: 'incident', incidentId: 10 } }, unreadCount: 1 })
  expect(center.alarm.item?.id).toBe(83)
  center.alarm.close()
  center.suspend(7, 1, 'process')
  center.setUser(7, 1, 'process'); await flush()
  expect(center.alarm.item).toBeNull()
})
