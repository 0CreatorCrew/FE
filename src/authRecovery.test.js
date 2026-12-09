import { afterEach, expect, it, vi } from 'vitest'
import { createAuthSession, authRouteRedirect, AUTH_STATE } from './auth'
import { useAuthRecovery } from './authRecovery'
import { createRoleSession, ROLE } from './role'
import { ApiError } from './http'
import { createNotificationCenter } from './notificationCenter'
import { useNotificationSession } from './notificationUi'
import { createAuthenticatedLogout } from './logout'
import { reactive } from 'vue'

const stops = [], profile = { personId: 7, role: ROLE.PROCESS, name: '서버 사용자', department: null }
const flush = async () => { for (let i = 0; i < 30; ++i) await Promise.resolve() }
afterEach(() => { stops.splice(0).forEach(stop => stop()); vi.useRealTimers() })
function setup(real = true) {
  vi.useFakeTimers()
  const target = new EventTarget(), page = Object.assign(new EventTarget(), { hidden: false })
  const roles = createRoleSession({ getItem: () => null, setItem: () => {}, removeItem: () => {} })
  const api = { authStatus: vi.fn(async () => ({ authenticated: true })), currentUser: vi.fn(async () => profile), login: vi.fn(), logout: vi.fn() }
  const reload = vi.fn(), auth = createAuthSession({ transport: api, roles, real: true, owner: () => '7', selectOwner: vi.fn(), reload })
  const connections = [], notices = { notificationPage: vi.fn(async () => ({ items: [{ id: 9, recipientId: 7, read: true, unread: false,
    createdAt: '2026-12-08T00:00:00Z', target: { incidentId: 1, report: 'rca' } }], unreadCount: 0, nextBeforeId: null })), notificationUnreadCount: vi.fn(async () => 0),
    notificationEvents: vi.fn((handlers, options) => {
      const pending = Promise.withResolvers(); connections.push({ pending, handlers, options }); handlers.onOpen(); return pending.promise
    }), readNotification: vi.fn() }
  const center = createNotificationCenter(notices, { live: true })
  const stopNotices = useNotificationSession(auth, center, AUTH_STATE.READY)
  const stopRecovery = useAuthRecovery(auth, { target, page, real })
  stops.push(() => { stopRecovery(); stopNotices() })
  return { auth, roles, api, notices, center, connections, target, page, reload, stopRecovery }
}

it('SSE만 끊기면 인증을 건드리지 않고 목록·건수 재조회와 단일 재연결을 한다', async () => {
  const { auth, api, center, connections, notices } = setup()
  await auth.ensure(); await flush()
  const version = auth.version()
  connections[0].pending.reject(new ApiError(0, '연결 단절')); await flush()
  expect(auth.status).toBe(AUTH_STATE.READY)
  await vi.advanceTimersByTimeAsync(3000)
  expect(api.authStatus).toHaveBeenCalledTimes(1)
  expect(auth.version()).toBe(version)
  expect(notices.notificationEvents).toHaveBeenCalledTimes(2)
  expect(center.items[0].read).toBe(true)
  expect(center.unread).toBe(0)
})

it('online 이벤트가 없어도 오프라인 인증 실패 뒤 GET 확인과 알림·SSE를 자동 복구한다', async () => {
  const { auth, roles, api, center, notices, connections, reload } = setup()
  await auth.ensure(); await flush()
  api.authStatus.mockRejectedValueOnce(new ApiError(0, '통신 실패'))
  await auth.ensure(true); await flush()
  expect(auth.recoverable).toBe(true)
  expect(auth.user).toBeNull(); expect(roles.value).toBeNull()
  expect(center.items).toEqual([]); expect(connections[0].options.signal.aborted).toBe(true)
  expect(authRouteRedirect(auth, roles.value, { path: '/monitoring', query: { batch: '851' } })).toBeNull()
  await vi.advanceTimersByTimeAsync(2999)
  expect(api.authStatus).toHaveBeenCalledTimes(2)
  await vi.advanceTimersByTimeAsync(1)
  expect(auth).toMatchObject({ status: AUTH_STATE.READY, recoverable: false, user: profile })
  expect(notices.notificationEvents).toHaveBeenCalledTimes(2)
  expect(center.items[0].recipientId).toBe(7); expect(center.unread).toBe(0)
  expect(api.login).not.toHaveBeenCalled(); expect(reload).not.toHaveBeenCalled()
})

it('focus·online·visibilitychange·수동 재시도를 합치고 타이머는 하나만 유지한다', async () => {
  const { auth, api, target, page, notices } = setup(), pending = Promise.withResolvers()
  await auth.ensure(); await flush()
  api.authStatus.mockRejectedValueOnce(new ApiError(0, '통신 실패'))
  await auth.ensure(true); await flush()
  api.authStatus.mockReturnValueOnce(pending.promise)
  target.dispatchEvent(new Event('online')); target.dispatchEvent(new Event('focus'))
  page.dispatchEvent(new Event('visibilitychange'))
  const check = auth.ensure(true)
  expect(api.authStatus).toHaveBeenCalledTimes(3)
  await vi.advanceTimersByTimeAsync(30000)
  expect(api.authStatus).toHaveBeenCalledTimes(3)
  pending.resolve({ authenticated: true }); await check; await flush()
  expect(notices.notificationEvents).toHaveBeenCalledTimes(2)
  await vi.advanceTimersByTimeAsync(60000)
  expect(api.authStatus).toHaveBeenCalledTimes(3)
})

it.each(['none', '401'])('복구 GET에서 실제 세션 %s이면 재연결하지 않고 로그인 안내를 유지한다', async mode => {
  const { auth, roles, api, notices } = setup()
  await auth.ensure(); await flush()
  api.authStatus.mockRejectedValueOnce(new ApiError(0, '통신 실패'))
  await auth.ensure(true)
  if (mode === 'none') api.authStatus.mockResolvedValueOnce({ authenticated: false })
  else api.currentUser.mockRejectedValueOnce(new ApiError(401, '만료'))
  await vi.advanceTimersByTimeAsync(3000)
  expect(auth.user).toBeNull(); expect(auth.recoverable).toBe(false)
  expect(authRouteRedirect(auth, roles.value, { path: '/monitoring' })).toBe('/login')
  const calls = api.authStatus.mock.calls.length
  await vi.advanceTimersByTimeAsync(60000)
  expect(api.authStatus).toHaveBeenCalledTimes(calls)
  expect(notices.notificationEvents).toHaveBeenCalledTimes(1)
})

it.each(['logout', 'login', '401'])('복구 도중 %s는 이전 응답·예약·이벤트가 사용자를 되살리지 못하게 한다', async operation => {
  const { auth, roles, api, center, connections, notices } = setup(), pending = Promise.withResolvers()
  await auth.ensure(); await flush()
  api.authStatus.mockRejectedValueOnce(new ApiError(0, '통신 실패'))
  await auth.ensure(true)
  api.currentUser.mockReturnValueOnce(pending.promise)
  await vi.advanceTimersByTimeAsync(3000)
  const oldVersion = auth.version()
  if (operation === 'logout') await auth.logout()
  if (operation === 'login') { api.currentUser.mockResolvedValueOnce({ ...profile, personId: 8, role: ROLE.QUALITY }); await auth.login({}) }
  if (operation === '401') auth.expired(oldVersion)
  pending.resolve(profile); await flush()
  connections[0].handlers.onEvent({ notification: { id: 99, recipientId: 7 }, unreadCount: 99 })
  await vi.advanceTimersByTimeAsync(60000)
  expect(auth.user).toBeNull(); expect(roles.value).toBeNull()
  expect(center.items).toEqual([])
  expect(notices.notificationEvents).toHaveBeenCalledTimes(1)
})

it('반복 실패는 3·6·12·24·30초 backoff로 GET만 재확인하고 폐기하면 예약을 지운다', async () => {
  const { auth, api, stopRecovery, target } = setup()
  api.authStatus.mockRejectedValue(new ApiError(0, '시간 초과'))
  await auth.ensure()
  for (const delay of [3000, 6000, 12000, 24000, 30000, 30000]) {
    const count = api.authStatus.mock.calls.length
    await vi.advanceTimersByTimeAsync(delay - 1)
    expect(api.authStatus).toHaveBeenCalledTimes(count)
    await vi.advanceTimersByTimeAsync(1)
    expect(api.authStatus).toHaveBeenCalledTimes(count + 1)
  }
  stopRecovery()
  const count = api.authStatus.mock.calls.length
  target.dispatchEvent(new Event('online'))
  await vi.advanceTimersByTimeAsync(60000)
  expect(api.authStatus).toHaveBeenCalledTimes(count)
  expect(api.login).not.toHaveBeenCalled(); expect(api.logout).not.toHaveBeenCalled()
})

it('mock 모드의 창 복귀는 실제 인증 GET이나 복구 타이머를 만들지 않는다', async () => {
  const { auth, api, target } = setup(false)
  api.authStatus.mockRejectedValueOnce(new ApiError(0, '통신 실패'))
  await auth.ensure()
  target.dispatchEvent(new Event('online')); target.dispatchEvent(new Event('focus'))
  await vi.advanceTimersByTimeAsync(60000)
  expect(api.authStatus).toHaveBeenCalledTimes(1)
})

it('역할이 비워진 복구 중 명시적 로그아웃도 인증 경계를 종료한다', async () => {
  const { auth, api, roles } = setup()
  await auth.ensure(); await flush()
  api.authStatus.mockRejectedValueOnce(new ApiError(0, '통신 실패'))
  await auth.ensure(true)
  const state = reactive({ processing: false, authenticating: false, error: '' })
  const actions = createAuthenticatedLogout(state, roles, auth, vi.fn())
  await actions.logout()
  expect(api.logout).toHaveBeenCalledTimes(1)
  expect(auth.recoverable).toBe(false)
  await vi.advanceTimersByTimeAsync(60000)
  expect(auth.user).toBeNull()
})

it('세션은 확인됐지만 내 정보가 실패하면 사용자 확정 뒤에만 SSE를 재개한다', async () => {
  const { auth, api, notices } = setup()
  await auth.ensure(); await flush()
  api.currentUser.mockRejectedValueOnce(new ApiError(0, '내 정보 시간 초과'))
  await auth.ensure(true)
  expect(auth.user).toBeNull(); expect(auth.recoverable).toBe(true)
  expect(notices.notificationEvents).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(3000)
  expect(api.authStatus).toHaveBeenCalledTimes(3)
  expect(api.currentUser).toHaveBeenCalledTimes(3)
  expect(auth.user).toEqual(profile)
  expect(notices.notificationEvents).toHaveBeenCalledTimes(2)
})

it('취소를 무시한 이전 복구가 끝나도 새 세대의 진행 중 인증 요청 공유를 해제하지 않는다', async () => {
  const { auth, api } = setup(), old = Promise.withResolvers(), fresh = Promise.withResolvers()
  await auth.ensure(); await flush()
  api.authStatus.mockRejectedValueOnce(new ApiError(0, '연결 단절'))
  await auth.ensure(true)
  api.currentUser.mockReturnValueOnce(old.promise).mockReturnValueOnce(fresh.promise)
  await vi.advanceTimersByTimeAsync(3000)
  auth.expired(auth.version())
  const checking = auth.ensure(true); await flush()
  old.resolve({ ...profile, personId: 99 }); await flush()
  expect(auth.ensure(true)).toBe(checking)
  fresh.resolve(profile); await checking; await flush()
  expect(auth.user).toEqual(profile)
  expect(api.authStatus).toHaveBeenCalledTimes(4)
})

it('로그인 POST 실패는 예전 서버 세션을 자동 복구하거나 로그인 POST를 반복하지 않는다', async () => {
  const { auth, api, target } = setup()
  await auth.ensure(); await flush()
  api.login.mockRejectedValueOnce(new ApiError(0, '로그인 통신 실패'))
  await expect(auth.login({ username: '다른 사용자' })).rejects.toThrow('로그인 통신 실패')
  expect(auth.recoverable).toBe(false)
  target.dispatchEvent(new Event('online')); target.dispatchEvent(new Event('focus'))
  await vi.advanceTimersByTimeAsync(60000)
  expect(api.authStatus).toHaveBeenCalledTimes(1)
  expect(api.login).toHaveBeenCalledTimes(1)
  expect(auth.user).toBeNull()
})

it('정상 동일 사용자 재확인은 역할 세대·알림 cursor·단일 연결을 바꾸지 않는다', async () => {
  const { auth, roles, notices, connections } = setup()
  await auth.ensure(); await flush()
  const version = auth.version(), roleVersion = roles.version, user = auth.user
  await Promise.all([auth.ensure(true), auth.ensure(true)]); await flush()
  expect(auth.user).toBe(user)
  expect(auth.version()).toBe(version); expect(roles.version).toBe(roleVersion)
  expect(notices.notificationEvents).toHaveBeenCalledTimes(1)
  expect(connections[0].options.signal.aborted).toBe(false)
})

it('오프라인 인증 중 알림을 숨기고 요청·쓰기를 막으며 같은 사용자 복구만 cursor·읽음을 재사용한다', async () => {
  const { auth, api, center, notices, connections } = setup()
  await auth.ensure(); await flush()
  const old = connections[0], version = auth.version()
  old.handlers.onEvent({ notification: { id: 31, recipientId: 7, read: true, unread: false,
    createdAt: '2026-12-09T00:00:00Z', target: { incidentId: 1, report: 'rca' } }, unreadCount: 99 })
  await flush()
  api.currentUser.mockRejectedValueOnce(new ApiError(0, '내 정보 연결 실패'))
  await auth.ensure(true); await flush()
  expect(auth.user).toBeNull(); expect(auth.recoverable).toBe(true)
  expect(old.options.signal.aborted).toBe(true)
  expect(center.items).toEqual([]); expect(center.unread).toBeNull()
  const reads = notices.notificationPage.mock.calls.length
  await center.load(); await center.loadMore(); await center.visit({ id: 31 }); center.toggle()
  expect(center.open).toBe(false); expect(notices.notificationPage).toHaveBeenCalledTimes(reads)
  expect(notices.readNotification).not.toHaveBeenCalled()
  old.handlers.onEvent({ notification: { id: 999, recipientId: 7 }, unreadCount: 999 })
  await vi.advanceTimersByTimeAsync(3000); await flush()
  expect(auth.version()).toBe(version)
  expect(auth.recoverable).toBe(false)
  expect(notices.notificationEvents).toHaveBeenCalledTimes(2)
  expect(connections[1].options.afterId).toBe(31)
  expect(center.items.find(item => item.id === 31).read).toBe(true)
  expect(center.items.some(item => item.id === 999)).toBe(false)
  expect(api.login).not.toHaveBeenCalled(); expect(notices.readNotification).not.toHaveBeenCalled()
})

it.each(['none', '401', 'changed'])('중단된 사용자 복구에서 %s이면 이전 cursor·읽음 사본을 폐기한다', async mode => {
  const { auth, api, center, connections, notices } = setup()
  await auth.ensure(); await flush()
  connections[0].handlers.onEvent({ notification: { id: 31, recipientId: 7, read: true, unread: false,
    createdAt: '2026-12-09T00:00:00Z', target: { incidentId: 1, report: 'rca' } }, unreadCount: 0 })
  api.authStatus.mockRejectedValueOnce(new ApiError(0, '오프라인'))
  await auth.ensure(true)
  if (mode === 'none') api.authStatus.mockResolvedValueOnce({ authenticated: false })
  if (mode === '401') api.currentUser.mockRejectedValueOnce(new ApiError(401, '만료'))
  if (mode === 'changed') api.currentUser.mockResolvedValueOnce({ ...profile, personId: 8, role: ROLE.QUALITY })
  await vi.advanceTimersByTimeAsync(3000); await flush()
  expect(auth.user).toBeNull(); expect(center.items).toEqual([])
  expect(auth.recoveryIdentity).toBeNull()
  expect(notices.notificationEvents).toHaveBeenCalledTimes(1)
})
