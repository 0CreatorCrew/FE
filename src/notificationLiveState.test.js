import { expect, it, vi } from 'vitest'
import { createNotificationState } from './notificationState'

const notice = (id, read = false, at = id) => ({ id, recipientId: 7, read, unread: !read, readAt: read ? 'read-time' : null,
  createdAt: new Date(at * 1000).toISOString(), target: { incidentId: read ? 61 : null, batchNo: 'LOT-007' } })
const page = (items, unreadCount = 9, nextBeforeId = 3) => ({ items, unreadCount, nextBeforeId })
const event = (id, read = false, at = id) => ({ notification: notice(id, read, at), unreadCount: 999 })
const flush = async () => { for (let i = 0; i < 15; ++i) await Promise.resolve() }
function setup() {
  const api = { notificationPage: vi.fn(async () => page([notice(9), notice(3)])), notificationUnreadCount: vi.fn(async () => 12),
    readNotification: vi.fn(async id => ({ notification: notice(id, true), unreadCount: 8 })) }
  const state = createNotificationState(api)
  state.setUser(7, 1)
  return { api, state }
}

it('늦은 첫 목록·페이지 중복이 새 알림을 지우거나 cursor를 바꾸지 않는다', async () => {
  const { api, state } = setup(), pending = Promise.withResolvers()
  await state.load()
  api.notificationPage.mockReturnValueOnce(pending.promise)
  const old = state.load(); await flush()
  state.receiveNotification(event(31))
  state.receiveNotification(event(22, false, 2))
  expect(state.nextBeforeId).toBe(3)
  pending.resolve(page([notice(9), notice(3)], 99)); await old; await flush()
  expect(state.items.map(n => n.id)).toEqual([31, 9, 3, 22])
  expect(state.unreadCount).toBe(12)
  api.notificationPage.mockResolvedValueOnce(page([notice(3), notice(22, false, 2), notice(1)], 12, 1))
  await state.loadMore()
  expect(state.items.map(n => n.id)).toEqual([31, 9, 3, 22, 1])
  await state.reconcile()
  expect(state.nextBeforeId).toBe(1)
  state.dispose()
})

it('읽음 성공 뒤 오래된 SSE·재조회가 읽음·최신 target·건수를 되돌리지 않는다', async () => {
  const { api, state } = setup()
  await state.load(); await state.markRead(9)
  api.notificationPage.mockResolvedValueOnce(page([notice(31)], 12))
  await state.load()
  state.receiveNotification(event(9))
  await state.load(); await flush()
  expect(state.items.find(n => n.id === 9)).toMatchObject({ read: true, unread: false, readAt: 'read-time', target: { incidentId: 61 } })
  expect(state.unreadCount).toBe(12)
  state.dispose()
})

it('읽음 도중 이벤트가 도착하면 이벤트 건수와 읽음 사본 대신 쓰기 뒤 GET을 쓴다', async () => {
  const { api, state } = setup(), write = Promise.withResolvers()
  await state.load()
  api.readNotification.mockReturnValueOnce(write.promise)
  const reading = state.markRead(9); await flush()
  state.receiveNotification(event(21)); await flush()
  expect(api.notificationUnreadCount).not.toHaveBeenCalled()
  write.resolve({ notification: notice(9, true), unreadCount: 1 }); await reading; await flush()
  expect(state.items.find(n => n.id === 9).read).toBe(true)
  expect(state.items.some(n => n.id === 21)).toBe(true)
  expect(state.unreadCount).toBe(12)
  state.dispose()
})

it('이벤트 동안 진행 중이던 건수 GET은 폐기하고 한 번 더 최신 값을 확인한다', async () => {
  const { api, state } = setup(), count = Promise.withResolvers()
  await state.load()
  api.notificationUnreadCount.mockReturnValueOnce(count.promise)
  state.receiveNotification(event(21)); await flush()
  state.receiveNotification(event(23)); state.receiveNotification(event(25))
  count.resolve(99); await flush()
  expect(state.unreadCount).toBe(12)
  expect(api.notificationUnreadCount).toHaveBeenCalledTimes(2)
  state.dispose()
})

it('계정 전환은 큐에 든 건수 확인과 이전 수신자를 함께 폐기한다', async () => {
  const { api, state } = setup()
  await state.load()
  state.receiveNotification(event(21))
  state.setUser(8, 2); await flush()
  expect(api.notificationUnreadCount).not.toHaveBeenCalled()
  expect(state.items).toEqual([])
  expect(state.unreadCount).toBeNull()
  expect(() => state.receiveNotification(event(23))).toThrow('다른 사용자')
  state.dispose()
})
