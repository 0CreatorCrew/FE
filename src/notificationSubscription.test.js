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
  const api = { notificationPage: vi.fn(async () => page(7)), notificationUnreadCount: vi.fn(async () => 5), readNotification: vi.fn(),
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
