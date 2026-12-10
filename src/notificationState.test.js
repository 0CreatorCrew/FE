import { expect, it, vi } from 'vitest'
import { createNotificationState } from './notificationState'

const notice = (id = 9, recipientId = 7, read = false, incidentId = null) => ({ id, recipientId, read, unread: !read, target: { incidentId, batchNo: '0007' } })
const page = (items = [], unreadCount = 21, nextBeforeId = null) => ({ items, unreadCount, nextBeforeId })
const receipt = (id = 9, recipientId = 7, unreadCount = 8) => ({ notification: notice(id, recipientId, true, 61), unreadCount })
function setup() {
  const transport = { notificationPage: vi.fn(async () => page([notice(9), notice(8)])),
    notificationUnreadCount: vi.fn(async () => 19), readNotification: vi.fn(async (id) => receipt(id)) }
  const state = createNotificationState(transport)
  state.setUser(7, 1)
  return { state, transport }
}

it('사용자 ID 없이 요청하지 않으며 역할명으로 사용자를 대신하지 않는다', async () => {
  const { state, transport } = setup()
  state.setUser(null)
  expect(() => state.setUser('quality')).toThrow()
  expect(await state.load()).toBeNull()
  expect(await state.refreshUnread()).toBeNull()
  expect(await state.markRead(9)).toBeNull()
  expect(transport.notificationPage).not.toHaveBeenCalled()
  expect(state.unreadCount).toBeNull()
})

it('빈 목록에서도 전체 미읽음 수를 표시하고 같은 페이지·건수 요청을 합친다', async () => {
  const { state, transport } = setup(), pending = Promise.withResolvers()
  transport.notificationPage.mockReturnValue(pending.promise)
  const first = state.load()
  expect(state.load()).toBe(first)
  pending.resolve(page([], 31))
  await first
  expect(state.items).toEqual([])
  expect(state.unreadCount).toBe(31)
  const count = state.refreshUnread()
  expect(state.refreshUnread()).toBe(count)
  await count
  expect(state.unreadCount).toBe(19)
  expect(transport.notificationUnreadCount).toHaveBeenCalledTimes(1)
})

it('다음 쪽은 현재 cursor를 쓰고 중복 ID를 갱신하며 마지막 쪽 뒤에는 조회하지 않는다', async () => {
  const { state, transport } = setup()
  transport.notificationPage.mockResolvedValueOnce(page([notice(9)], 40, 9)).mockResolvedValueOnce(page([notice(9, 7, true), notice(8), notice(8)], 39))
  await state.load({ limit: 1 })
  const more = state.loadMore()
  expect(state.loadMore()).toBe(more)
  await more
  expect(transport.notificationPage.mock.calls[1][0]).toEqual({ limit: 1, beforeId: 9 })
  expect(state.items.map((n) => [n.id, n.read])).toEqual([[9, true], [8, false]])
  expect(state.unreadCount).toBe(39)
  expect(await state.loadMore()).toBeNull()
  expect(transport.notificationPage).toHaveBeenCalledTimes(2)
})

it('읽음 성공은 항목을 유지하고 최신 target과 서버 전체 건수를 반환한다', async () => {
  const { state } = setup()
  await state.load()
  const result = await state.markRead(9)
  expect(result.target.incidentId).toBe(61)
  expect(state.items).toHaveLength(2)
  expect(state.items[0]).toMatchObject({ read: true, unread: false, target: { incidentId: 61 } })
  expect(state.unreadCount).toBe(8)
})

it('같은 읽음은 한 번만 보내고 실패하면 입력 목록을 보존해 재시도한다', async () => {
  const { state, transport } = setup(), pending = Promise.withResolvers(), error = Object.assign(new Error('저장 실패'), { status: 403 })
  await state.load()
  transport.readNotification.mockReturnValueOnce(pending.promise)
  const first = state.markRead(9)
  expect(state.markRead(9)).toBe(first)
  expect(state.readingIds).toEqual([9])
  pending.reject(error)
  expect(await first).toBeNull()
  expect(state.readErrors[9]).toBe(error)
  expect(state.items[0].read).toBe(false)
  expect(state.unreadCount).toBe(21)
  expect(state.readingIds).toEqual([])
  expect(await state.markRead(9)).toMatchObject({ read: true })
  expect(state.readErrors[9]).toBeUndefined()
  expect(transport.readNotification).toHaveBeenCalledTimes(2)
})

it('읽음 이전에 시작한 목록·건수를 취소하고 abort를 무시한 늦은 응답도 버린다', async () => {
  const { state, transport } = setup(), list = Promise.withResolvers(), count = Promise.withResolvers()
  await state.load()
  transport.notificationPage.mockReturnValueOnce(list.promise)
  transport.notificationUnreadCount.mockReturnValueOnce(count.promise)
  const oldList = state.load(), oldCount = state.refreshUnread()
  await Promise.resolve()
  const listSignal = transport.notificationPage.mock.calls[1][1].signal, countSignal = transport.notificationUnreadCount.mock.calls[0][0].signal
  await state.markRead(9)
  expect(listSignal.aborted && countSignal.aborted).toBe(true)
  list.resolve(page([notice()], 99)); count.resolve(100)
  expect(await oldList).toBeNull()
  expect(await oldCount).toBeNull()
  expect(state.items[0]).toMatchObject({ read: true, target: { incidentId: 61 } })
  expect(state.unreadCount).toBe(8)
  expect(state.error).toBeNull()
})

it.each([true, false])('목록과 건수의 응답 순서가 역전돼도 최신 요청의 건수를 유지한다: countFirst=%s', async (countFirst) => {
  const { state, transport } = setup(), list = Promise.withResolvers(), count = Promise.withResolvers()
  transport.notificationPage.mockReturnValueOnce(list.promise)
  transport.notificationUnreadCount.mockReturnValueOnce(count.promise)
  const first = countFirst ? state.refreshUnread() : state.load()
  const second = countFirst ? state.load() : state.refreshUnread()
  await Promise.resolve()
  if (countFirst) list.resolve(page([notice()], 8)); else count.resolve(9)
  await second
  if (countFirst) count.resolve(99); else list.resolve(page([notice()], 99))
  await first
  expect(state.unreadCount).toBe(countFirst ? 8 : 9)
  expect(state.items).toHaveLength(1)
})

it('읽음 중 요청한 조회는 쓰기 뒤에 보내고 서로 다른 읽음도 순서대로 보낸다', async () => {
  const { state, transport } = setup(), first = Promise.withResolvers(), second = Promise.withResolvers()
  await state.load()
  transport.readNotification.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise)
  const a = state.markRead(9), b = state.markRead(8), list = state.load(), count = state.refreshUnread()
  await Promise.resolve()
  expect(transport.readNotification).toHaveBeenCalledTimes(1)
  expect(transport.notificationPage).toHaveBeenCalledTimes(1)
  first.resolve(receipt(9, 7, 8)); await a
  await Promise.resolve()
  expect(transport.readNotification).toHaveBeenCalledTimes(2)
  expect(transport.notificationPage).toHaveBeenCalledTimes(1)
  transport.notificationPage.mockResolvedValueOnce(page([notice(9, 7, true), notice(8, 7, true)], 7))
  transport.notificationUnreadCount.mockResolvedValueOnce(6)
  second.resolve(receipt(8, 7, 7))
  await Promise.all([b, list, count])
  expect(state.items.every((n) => n.read)).toBe(true)
  expect(state.unreadCount).toBe(6)
})

it.each([true, false])('사용자 A에서 B를 거쳐 A로 돌아와도 첫 A의 목록·오류를 적용하지 않는다: success=%s', async (success) => {
  const { state, transport } = setup(), old = Promise.withResolvers()
  transport.notificationPage.mockReturnValueOnce(old.promise)
  const a = state.load(); await Promise.resolve()
  const signal = transport.notificationPage.mock.calls[0][1].signal
  state.setUser(8, 2)
  expect(state.items).toEqual([])
  state.setUser(7, 3)
  await state.load()
  if (success) old.resolve(page([notice(88)], 99))
  else old.reject(new Error('첫 A 실패'))
  await a
  expect(signal.aborted).toBe(true)
  expect(state.items.map((n) => n.id)).toEqual([9, 8])
  expect(state.error).toBeNull()
  expect(state.unreadCount).toBe(21)
})

it('동일 사용자·세대의 반복 통지는 진행 중 요청을 초기화하지 않는다', async () => {
  const { state, transport } = setup(), pending = Promise.withResolvers()
  transport.notificationPage.mockReturnValueOnce(pending.promise)
  const load = state.load(); await Promise.resolve()
  state.setUser(7, 1)
  expect(transport.notificationPage.mock.calls[0][1].signal.aborted).toBe(false)
  pending.resolve(page([notice()], 42)); await load
  expect(state.unreadCount).toBe(42)
})

it('이전 건수의 실패는 새 목록이 확인한 건수를 오류로 바꾸지 않으며 실제 건수 실패는 재시도한다', async () => {
  const { state, transport } = setup(), pending = Promise.withResolvers()
  transport.notificationUnreadCount.mockReturnValueOnce(pending.promise)
  const old = state.refreshUnread()
  await state.load()
  pending.reject(new Error('이전 실패')); await old
  expect(state.unreadError).toBeNull()
  transport.notificationUnreadCount.mockRejectedValueOnce(new Error('건수 실패'))
  await state.refreshUnread()
  expect(state.unreadError.message).toBe('건수 실패')
  expect(state.unreadLoading).toBe(false)
  await state.refreshUnread()
  expect(state.unreadCount).toBe(19)
  expect(state.unreadError).toBeNull()
})

it.each(['logout', 'version', 'dispose'])('로그아웃·세션 갱신·폐기는 읽음과 대기 조회를 취소하고 늦은 성공을 버린다: %s', async (action) => {
  const { state, transport } = setup(), pending = Promise.withResolvers()
  await state.load()
  transport.readNotification.mockReturnValueOnce(pending.promise)
  const read = state.markRead(9), list = state.load()
  await Promise.resolve()
  const signal = transport.readNotification.mock.calls[0][1].signal
  if (action === 'logout') state.setUser(null)
  else if (action === 'version') state.setUser(7, 2)
  else state.dispose()
  expect(signal.aborted).toBe(true)
  expect(state.items).toEqual([])
  expect(state.readingIds).toEqual([])
  expect(state.unreadCount).toBeNull()
  pending.resolve(receipt())
  expect(await read).toBeNull()
  expect(await list).toBeNull()
  expect(state.readErrors).toEqual({})
  expect(state.items).toEqual([])
  expect(transport.notificationPage).toHaveBeenCalledTimes(1)
})

it('이전 사용자의 읽음이 끝나지 않아도 새 사용자는 조회·읽음을 진행한다', async () => {
  const { state, transport } = setup(), pending = Promise.withResolvers()
  await state.load()
  transport.readNotification.mockReturnValueOnce(pending.promise)
  const old = state.markRead(9); await Promise.resolve()
  state.setUser(8, 2)
  transport.notificationPage.mockResolvedValueOnce(page([notice(10, 8)], 33))
  transport.readNotification.mockResolvedValueOnce(receipt(10, 8, 32))
  await state.load(); await state.markRead(10)
  expect(await state.markRead(9)).toBeNull()
  pending.resolve(receipt()); await old
  expect(state.items.map((n) => n.id)).toEqual([10])
  expect(state.unreadCount).toBe(32)
})

it('서로 다른 사용자나 다른 알림의 응답은 적용하지 않고 재시도할 수 있다', async () => {
  const { state, transport } = setup()
  transport.notificationPage.mockResolvedValueOnce(page([notice(9, 8)]))
  expect(await state.load()).toBeNull()
  expect(state.error.message).toContain('다른 사용자')
  expect(state.items).toEqual([])
  await state.load()
  transport.readNotification.mockResolvedValueOnce(receipt(9, 8)).mockResolvedValueOnce(receipt(10))
  expect(await state.markRead(9)).toBeNull()
  expect(await state.markRead(9)).toBeNull() // 불명확 응답 뒤 GET으로 아직 미읽음임을 확인한다.
  expect(await state.markRead(9)).toBeNull() // 다른 알림 응답 역시 성공으로 받지 않는다.
  expect(await state.markRead(9)).toBeNull() // 다시 GET으로 확인하고 자동 POST하지 않는다.
  expect(state.items[0].read).toBe(false)
  expect(state.unreadCount).toBe(21)
  expect(await state.markRead(9)).toMatchObject({ id: 9, read: true })
})

it('새 목록 요청이 앞 요청을 대체하며 취소 실패와 실제 실패를 구분한다', async () => {
  const { state, transport } = setup(), pending = Promise.withResolvers()
  transport.notificationPage.mockReturnValueOnce(pending.promise).mockRejectedValueOnce(new Error('실제 실패'))
  const old = state.load({ limit: 1 }); await Promise.resolve()
  const signal = transport.notificationPage.mock.calls[0][1].signal
  await state.load({ limit: 2 })
  pending.reject(new Error('취소된 요청의 실패')); await old
  expect(signal.aborted).toBe(true)
  expect(state.loading).toBe(false)
  expect(state.error.message).toBe('실제 실패')
  await state.load({ limit: 2 })
  expect(state.error).toBeNull()
  expect(state.loaded).toBe(true)
})

it('이미 읽은 이전 페이지 알림도 GET cursor로 확인하며 누락·반복 cursor에서 POST하지 않는다', async () => {
  const source={id:9,recipientId:7,read:true,unread:false,target:{incidentId:null}}
  let mode='load'
  const api={notificationPage:vi.fn(async query=>mode==='load'?{items:[source],unreadCount:0,nextBeforeId:null}:query.beforeId===50?{items:[{...source,target:{incidentId:27}}],unreadCount:0,nextBeforeId:null}:{items:[],unreadCount:0,nextBeforeId:50}),readNotification:vi.fn()}
  const state=createNotificationState(api);state.setUser(7,1);await state.load();mode='refresh'
  expect((await state.markRead(9)).target.incidentId).toBe(27)
  expect(api.notificationPage.mock.calls.at(-1)[0]).toEqual({limit:200,beforeId:50})
  api.notificationPage.mockResolvedValue({items:[],unreadCount:0,nextBeforeId:50})
  expect(await state.markRead(9)).toBeNull()
  expect(state.items[0].read).toBe(true);expect(api.readNotification).not.toHaveBeenCalled()
})

it.each([0, 408, 500, 200])('불명확 읽음 %s 뒤 재확인은 GET만 보내고 실제 read_at·target을 사용한다', async status => {
  const { state, transport } = setup(); await state.load()
  transport.readNotification.mockRejectedValueOnce(Object.assign(new Error('불명확'), { status }))
  expect(await state.markRead(9)).toBeNull()
  transport.notificationPage.mockResolvedValueOnce(page([{ ...notice(9, 7, true, 88), readAt: '2026-12-10T12:00:00+09:00' }], 3))
  expect(await state.markRead(9)).toMatchObject({ read: true, readAt: '2026-12-10T12:00:00+09:00', target: { incidentId: 88 } })
  expect(transport.readNotification).toHaveBeenCalledTimes(1); expect(state.unreadCount).toBe(3)
})
it('불명확 읽음 뒤 GET이 미읽음을 확인해도 그 클릭 안에서 POST를 자동 반복하지 않는다', async () => {
  const { state, transport } = setup(); await state.load()
  transport.readNotification.mockRejectedValueOnce(new Error('응답 단절'))
  await state.markRead(9); expect(await state.markRead(9)).toBeNull()
  expect(transport.readNotification).toHaveBeenCalledTimes(1)
  expect(state.items[0].read).toBe(false)
  expect(await state.markRead(9)).toMatchObject({ read: true }) // 확인 후 사용자의 다음 명시적 방문
  expect(transport.readNotification).toHaveBeenCalledTimes(2)
})

it('인증 중단으로 취소한 읽음도 같은 사용자 복구 시 GET으로 확인하고 늦은 응답을 버린다', async () => {
  const { state, transport } = setup(); await state.load()
  const pending = Promise.withResolvers(); transport.readNotification.mockReturnValueOnce(pending.promise)
  const old = state.markRead(9); await Promise.resolve(); state.suspend()
  transport.notificationPage.mockResolvedValueOnce(page([notice(9, 7, true, 88)], 3))
  expect(await state.markRead(9)).toMatchObject({ read: true, target: { incidentId: 88 } })
  expect(transport.readNotification).toHaveBeenCalledTimes(1)
  pending.resolve(receipt()); expect(await old).toBeNull()
  expect(state.items[0].target.incidentId).toBe(88)
})
