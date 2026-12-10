import { reactive } from 'vue'
import { expect, it, vi } from 'vitest'
import { useNotificationSession } from './notificationUi'
import { createNotificationCenter } from './notificationCenter'

const item = (person) => ({ id: 11, recipientId: person, read: true, unread: false, createdAt: '2020-08-26T17:12:00+09:00',
  text: '알림', target: { orderId: 99, batchNo: 'B-001', incidentId: 12, report: 'rca' } })
const page = (person) => ({ items: [item(person)], unreadCount: 0, nextBeforeId: null })

it('로그인 미확정·재확인·pending·reloading에서 동기적으로 비우고 확정된 사용자만 조회한다', async () => {
  let epoch = 1
  const session = reactive({ status: 'checking', user: null, pending: false, reloading: false, version: () => epoch })
  const api = { notificationPage: vi.fn(async () => page(session.user.personId)) }
  const center = createNotificationCenter(api), stop = useNotificationSession(session, center, 'ready')
  expect(api.notificationPage).not.toHaveBeenCalled()
  session.user = { personId: 42 }; session.status = 'ready'
  await center.load()
  expect(center.items[0].recipientId).toBe(42)
  center.toggle()
  ++epoch; session.pending = true
  expect(center.items).toEqual([])
  expect(center.open).toBe(false)
  session.user = { personId: 77 }; session.pending = false
  await center.load()
  expect(center.items[0].recipientId).toBe(77)
  ++epoch; session.reloading = true
  expect(center.items).toEqual([])
  expect(center.unread).toBeNull()
  session.reloading = false; await center.load()
  ++epoch; session.status = 'checking'
  expect(center.items).toEqual([])
  session.user = null; session.status = 'ready'
  expect(center.failed).toBe(true)
  expect(center.unread).toBeNull()
  stop()
})

it('역할만 있고 서버 personId가 없는 mock 로그인으로 실제 알림을 조회하지 않는다', async () => {
  const session = reactive({ status: 'ready', user: { role: 'quality' }, pending: false, reloading: false, version: () => 1 })
  const api = { notificationPage: vi.fn() }, center = createNotificationCenter(api)
  const stop = useNotificationSession(session, center, 'ready')
  center.toggle(); await center.load()
  expect(api.notificationPage).not.toHaveBeenCalled()
  expect(center.error.message).toContain('실제 서버 로그인')
  stop()
})

it('언마운트 정리는 요청을 취소하고 이후 인증 상태 변경으로 재조회하지 않는다', async () => {
  const pending = Promise.withResolvers()
  const api = { notificationPage: vi.fn(() => pending.promise) }
  const session = reactive({ status: 'ready', user: { personId: 42 }, pending: false, reloading: false, version: () => 1 })
  const center = createNotificationCenter(api), stop = useNotificationSession(session, center, 'ready')
  await Promise.resolve()
  const signal = api.notificationPage.mock.calls[0][1].signal
  stop()
  expect(signal.aborted).toBe(true)
  session.user = { personId: 77 }
  pending.resolve(page(42)); await Promise.resolve()
  expect(api.notificationPage).toHaveBeenCalledTimes(1)
  expect(center.items).toEqual([])
})

it('동일 person·version에서도 역할 전환은 이전 방문과 알림 상태를 정리한다', async () => {
  const pending=Promise.withResolvers()
  const session=reactive({status:'ready',user:{personId:42,role:'process'},pending:false,reloading:false,version:()=>1})
  const api={notificationPage:vi.fn(async()=>page(42)),readNotification:vi.fn(()=>pending.promise)}
  const center=createNotificationCenter(api),stop=useNotificationSession(session,center,'ready')
  await center.load();center.toggle();await center.load()
  session.user.role='quality'
  expect(center.open).toBe(false);expect(center.processing).toBe(false)
  stop()
})
