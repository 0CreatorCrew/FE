import { beforeEach, expect, it, vi } from 'vitest'
vi.mock('./api', () => ({ api: { notifications: vi.fn(), readRcaRevisionNotice: vi.fn(), closeRcaRevisionNotice: vi.fn() } }))
vi.mock('./toast', () => ({ toast: { show: vi.fn() } }))
import { api } from './api'
import { notify } from './notify'
import { toast } from './toast'
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { promise, resolve, reject } }
beforeEach(() => { vi.clearAllMocks(); notify.deactivate() })
it('로그아웃 전 시작한 알림 조회는 다음 역할의 목록·실패 상태를 바꾸지 않는다', async () => {
  const old = deferred()
  api.notifications.mockReturnValueOnce(old.promise).mockResolvedValueOnce([{ id: 'new', unread: true }])
  const pending = notify.load()
  notify.open = true; notify.deactivate()
  await notify.load()
  old.resolve([{ id: 'old', unread: true }]); await pending
  expect(notify.items.map(n => n.id)).toEqual(['new'])
  expect(notify.open).toBe(false)
  expect(notify.failed).toBe(false)
})
it('늦은 읽음 실패·완료는 다음 역할의 처리 상태와 토스트를 덮어쓰지 않는다', async () => {
  const old = deferred(), item = { id: 'old', revision: true, identity: {} }
  api.readRcaRevisionNotice.mockReturnValue(old.promise)
  notify.items = [item]
  const pending = notify.visit(item)
  notify.deactivate(); notify.processing = true
  old.reject(new Error('이전 역할의 실패'))
  expect(await pending).toBe(false)
  expect(notify.processing).toBe(true)
  expect(toast.show).not.toHaveBeenCalled()
})

it('전면 닫음은 읽음과 처리 상태를 바꾸지 않고 센터 카드를 유지한다', async () => {
  const item = { id: 'close-revision', revision: true, identity: {}, unread: true, read: false }
  notify.items = [item]
  api.closeRcaRevisionNotice.mockResolvedValue(true)
  expect(await notify.closeFront(item)).toBe(true)
  expect(notify.items[0]).toMatchObject({ id: item.id, frontClosed: true, unread: true, read: false })
  expect(api.readRcaRevisionNotice).not.toHaveBeenCalled()
  notify.dismiss(item.id)
  expect(notify.items).toHaveLength(1)
})

it('현재 알림 오류 코드는 안내에 남기고 로그아웃 전 조회의 늦은 실패는 버린다', async () => {
  const old = deferred(), denied = Object.assign(new Error('권한 없음'), { status: 403 })
  api.notifications.mockReturnValueOnce(old.promise).mockRejectedValueOnce(denied)
  const pending = notify.load()
  notify.deactivate()
  await notify.load()
  old.reject(Object.assign(new Error('옛 세션 만료'), { status: 401 })); await pending
  expect(notify.error).toBe(denied)
  expect(notify.failed).toBe(true)
  expect(notify.loading).toBe(false)
  notify.deactivate()
  expect(notify.error).toBeNull()
})
