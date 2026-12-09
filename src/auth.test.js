import { afterEach, describe, expect, it, vi } from 'vitest'
import { createAuthSession, authRouteRedirect, AUTH_STATE } from './auth'
import { readUser } from './api'
import { createRoleSession, ROLE, ROLE_STORAGE_KEY } from './role'
import { ApiError, http } from './http'
import { nextTick, watch } from 'vue'

const profile = (personId = 7, role = '공정 엔지니어') => ({ person_id: personId, login_id: `person${personId}`, person_name: null, role, department: null })
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { promise, resolve, reject } }
function setup(overrides = {}, selected = '7') {
  const roles = { value: null, login(value) { this.value = value }, clear() { this.value = null } }
  const readProfile = overrides.currentUser ?? (async () => profile())
  const transport = { authStatus: vi.fn(async () => ({ authenticated: true })), login: vi.fn(async () => null), logout: vi.fn(async () => null), ...overrides,
    currentUser: vi.fn(async (options) => readUser(await readProfile(options))) }
  const reload = vi.fn(), selectOwner = vi.fn()
  const state = createAuthSession({ transport, roles, real: true, owner: () => selected, selectOwner, reload })
  return { state, roles, transport, reload, selectOwner }
}
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs() })

describe('서버 사용자와 세션 확인', () => {
  it('서버 역할만 매핑하고 미제공 이름과 부서는 null로 둔다', () => {
    expect(readUser(profile())).toMatchObject({ personId: 7, role: ROLE.PROCESS, name: null, department: null })
    expect(readUser(profile(8, '품질 담당자')).role).toBe(ROLE.QUALITY)
    for (const role of [null, 'admin', 'process', 'qa', 'constructor']) expect(() => readUser(profile(7, role))).toThrow('지원하지 않는')
    expect(() => readUser({ ...profile(), person_id: '7' })).toThrow('내 정보')
  })
  it('확인이 끝나기 전에는 보호 화면 역할을 열지 않고 중복 확인을 합친다', async () => {
    const pending = deferred(), { state, roles, transport } = setup({ authStatus: () => pending.promise })
    roles.value = ROLE.QUALITY
    const first = state.ensure(), second = state.ensure()
    expect(first).toBe(second)
    expect(roles.value).toBeNull()
    expect(state.status).toBe(AUTH_STATE.CHECKING)
    pending.resolve({ authenticated: true })
    await first
    expect(roles.value).toBe(ROLE.PROCESS)
    expect(state.user.personId).toBe(7)
    expect(transport.currentUser).toHaveBeenCalledOnce()
  })
  it('세션 없음은 정상 미로그인이고 내 정보를 조회하지 않는다', async () => {
    const { state, roles, transport } = setup({ authStatus: async () => ({ authenticated: false }) })
    await state.ensure()
    expect([state.status, state.error, roles.value]).toEqual([AUTH_STATE.READY, '', null])
    expect(transport.currentUser).not.toHaveBeenCalled()
  })
  it.each([new ApiError(0, '통신 실패'), new ApiError(503, '서버 실패'), new Error('JSON 오류')])('통신·서버·응답 실패는 미로그인과 구분하고 재시도한다', async (error) => {
    const { state, roles, transport } = setup({ authStatus: vi.fn().mockRejectedValueOnce(error).mockResolvedValue({ authenticated: false }) })
    await state.ensure()
    expect(state.status).toBe(AUTH_STATE.ERROR)
    expect(state.error).toBe(error.message)
    expect(roles.value).toBeNull()
    await state.ensure(true)
    expect(state.status).toBe(AUTH_STATE.READY)
    expect(transport.authStatus).toHaveBeenCalledTimes(2)
  })
  it.each([new ApiError(500, '내 정보 실패'), new ApiError(401, '로그인 필요')])('내 정보 실패 때 정상 진입하지 않는다', async (error) => {
    const { state, roles } = setup({ currentUser: async () => { throw error } })
    await state.ensure()
    expect(state.status).toBe(AUTH_STATE.ERROR)
    expect(roles.value).toBeNull()
    expect(state.user).toBeNull()
  })
  it('미지원 역할은 진입과 재로딩 모두 막는다', async () => {
    const { state, roles, reload } = setup({ currentUser: async () => profile(9, 'admin') })
    await state.ensure()
    expect(state.error).toContain('지원하지 않는')
    expect(roles.value).toBeNull()
    expect(reload).not.toHaveBeenCalled()
  })
  it('서버 사용자와 저장 영역이 다르면 역할을 열기 전에 새 영역으로 다시 불러온다', async () => {
    const { state, roles, reload, selectOwner } = setup({}, '8')
    await state.ensure()
    expect(selectOwner).toHaveBeenCalledWith(7)
    expect(reload).toHaveBeenCalledWith('/monitoring', false)
    expect(roles.value).toBeNull()
    expect(state.reloading).toBe(true)
  })
})

describe('로그인·로그아웃과 늦은 응답', () => {
  it('204 로그인 이후 내 정보를 받고 시작 화면에서 메모리를 다시 만든다', async () => {
    const { state, transport, reload, roles } = setup()
    await state.login({ username: 'user', password: 'test-only' })
    expect(transport.currentUser).toHaveBeenCalledOnce()
    expect(reload).toHaveBeenCalledWith('/monitoring', true)
    expect(roles.value).toBeNull()
  })
  it('로그인 401과 로그인 이후 내 정보 401은 서로 다른 오류다', async () => {
    const invalid = setup({ login: async () => { throw new ApiError(401, '계정 불일치') } })
    await expect(invalid.state.login({})).rejects.toThrow('아이디 또는 비밀번호가 일치하지 않습니다')
    expect(invalid.transport.currentUser).not.toHaveBeenCalled()
    const expired = setup({ currentUser: async () => { throw new ApiError(401, '만료') } })
    await expect(expired.state.login({})).rejects.toThrow('만료')
    expect(expired.reload).not.toHaveBeenCalled()
  })
  it('로그아웃의 서버 성공 후 사용자 상태를 해제하고 로그인으로 다시 불러온다', async () => {
    const { state, roles, transport, reload } = setup()
    await state.ensure()
    await state.logout()
    expect(transport.logout).toHaveBeenCalledOnce()
    expect(state.user).toBeNull()
    expect(roles.value).toBeNull()
    expect(reload).toHaveBeenCalledWith('/login', true)
  })
  it('로그아웃 실패를 성공으로 보고하지 않고 사용자 상태와 재시도 수단을 남긴다', async () => {
    const { state, roles, reload } = setup({ logout: async () => { throw new ApiError(0, '끊김') } })
    await state.ensure()
    await expect(state.logout()).rejects.toThrow('서버 로그아웃을 확인하지 못했습니다')
    expect(state.user.personId).toBe(7)
    expect(roles.value).toBe(ROLE.PROCESS)
    expect(reload).not.toHaveBeenCalled()
  })
  it('로그아웃 뒤 늦게 도착한 이전 내 정보로 사용자를 복원하지 않는다', async () => {
    const pending = deferred(), { state, roles, reload } = setup({ currentUser: () => pending.promise })
    const checking = state.ensure()
    await Promise.resolve()
    await state.logout()
    pending.resolve(profile())
    await checking
    expect(state.user).toBeNull()
    expect(roles.value).toBeNull()
    expect(reload).toHaveBeenCalledTimes(1)
  })
  it('계정 전환 뒤 이전 내 정보와 보호 요청 401을 버린다', async () => {
    const pending = deferred(), currentUser = vi.fn().mockReturnValueOnce(pending.promise).mockResolvedValueOnce(profile(8, '품질 담당자'))
    const { state, roles, reload } = setup({ currentUser })
    const checking = state.ensure(), oldVersion = state.version()
    await Promise.resolve()
    await state.login({})
    pending.resolve(profile())
    await checking
    state.expired(oldVersion)
    expect(reload).toHaveBeenCalledTimes(1)
    expect(reload).toHaveBeenCalledWith('/qa/monitoring', true)
    expect(roles.value).toBeNull()
    expect(state.error).toBe('')
  })
  it('겹친 로그인과 로그아웃은 서버 요청을 순서대로 보내 마지막 요청을 유지한다', async () => {
    const pending = deferred(), { state, transport, reload } = setup({ login: () => pending.promise })
    const login = state.login({})
    await Promise.resolve(); await Promise.resolve()
    const logout = state.logout()
    expect(transport.logout).not.toHaveBeenCalled()
    pending.resolve(null)
    await Promise.all([login, logout])
    expect(transport.currentUser).not.toHaveBeenCalled()
    expect(transport.logout).toHaveBeenCalledOnce()
    expect(reload).toHaveBeenCalledWith('/login', true)
  })
  it('현재 보호 요청 401은 한 번만 역할을 해제한다', async () => {
    const { state, roles } = setup()
    await state.ensure()
    const version = state.version()
    state.expired(version)
    state.expired(version)
    expect(state.version()).toBe(version + 1)
    expect(roles.value).toBeNull()
    expect(state.error).toContain('만료')
  })
  it('실제 모드는 탭 저장 역할만으로 복원하지 않는다', async () => {
    vi.stubEnv('VITE_AUTH_MODE', 'real')
    vi.resetModules()
    vi.stubGlobal('sessionStorage', { getItem: (key) => key === ROLE_STORAGE_KEY ? ROLE.QUALITY : null })
    const { role } = await import('./role')
    expect(role.value).toBeNull()
    expect(createRoleSession({ getItem: () => ROLE.QUALITY }).value).toBe(ROLE.QUALITY)
  })
})

it('로그아웃과 새 로그인은 이전 세션 조회를 취소한다', async () => {
  let signal
  const pending = deferred(), { state } = setup({ currentUser: (options) => { signal = options.signal; return pending.promise } })
  const checking = state.ensure()
  await Promise.resolve()
  expect(signal.aborted).toBe(false)
  await state.logout()
  expect(signal.aborted).toBe(true)
  pending.resolve(profile())
  await checking
  expect(state.user).toBeNull()
})

it('인증 세션이 사라진 뒤 재확인은 현재 역할과 사용자를 해제한다', async () => {
  const { state, transport, roles } = setup()
  await state.ensure()
  transport.authStatus.mockResolvedValueOnce({ authenticated: false })
  await state.ensure(true)
  expect(roles.value).toBeNull()
  expect(state.user).toBeNull()
  expect(state.error).toContain('만료')
})

it('계정 영역을 저장하지 못하면 기존 메모리를 가진 채 정상 진입하지 않는다', async () => {
  const { state, roles, reload } = setup()
  const transport = { login: async () => null, currentUser: async () => readUser(profile()) }
  const session = createAuthSession({ transport, roles, real: true, owner: () => null,
    selectOwner: () => { throw new Error('탭 저장소 사용을 확인해 주세요') }, reload })
  await expect(session.login({})).rejects.toThrow('탭 저장소')
  expect(roles.value).toBeNull()
  expect(state.user).toBeNull()
  expect(reload).not.toHaveBeenCalled()
})

it('authenticated=true만으로 사용자를 확정하지 않고 내 정보 응답까지 기다린다', async () => {
  const pending = deferred(), { state, roles } = setup({ currentUser: () => pending.promise })
  const checking = state.ensure()
  await Promise.resolve()
  expect(state.status).toBe(AUTH_STATE.CHECKING)
  expect(state.user).toBeNull()
  expect(roles.value).toBeNull()
  pending.resolve(profile())
  await checking
  expect(state.status).toBe(AUTH_STATE.READY)
  expect(state.user.personId).toBe(7)
  expect(roles.value).toBe(ROLE.PROCESS)
})

it('재로딩 예외는 로딩을 끝내고 인증 확인을 다시 시도할 수 있게 한다', async () => {
  const roles = { value: null, login(value) { this.value = value }, clear() { this.value = null } }
  const session = createAuthSession({ transport: { authStatus: async () => ({ authenticated: true }), currentUser: async () => readUser(profile()) },
    roles, real: true, owner: () => '8', selectOwner: () => {}, reload: () => { throw new Error('navigation denied') } })
  await session.ensure()
  expect(session.status).toBe(AUTH_STATE.ERROR)
  expect(session.reloading).toBe(false)
  expect(roles.value).toBeNull()
})

it('서버 로그아웃 성공 뒤 재로딩 예외가 나도 이전 사용자를 복원하지 않는다', async () => {
  const roles = { value: null, login(value) { this.value = value }, clear() { this.value = null } }
  const transport = { authStatus: async () => ({ authenticated: true }), currentUser: async () => readUser(profile()), logout: async () => null }
  const session = createAuthSession({ transport, roles, real: true, owner: () => '7', selectOwner: () => {}, reload: () => { throw new Error('navigation denied') } })
  await session.ensure()
  await session.logout().catch(() => {})
  expect(session.user).toBeNull()
  expect(roles.value).toBeNull()
  expect(session.reloading).toBe(false)
  expect(session.error).not.toContain('서버 로그아웃을 확인하지 못했습니다')
})

it.each(['headers', 'body'])('세션 %s 시간 초과는 오류 경로로 끝나고 재시도할 수 있다', async (stage) => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', vi.fn(async (_url, init) => {
    const waitForAbort = () => new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason), { once: true }))
    return stage === 'headers' ? waitForAbort() : { ok: true, status: 200, headers: new Headers(), json: waitForAbort }
  }))
  const { state, roles, transport } = setup({ authStatus: (options) => http.get('/auth/status', undefined, { ...options, timeout: 50 }) })
  const checking = state.ensure()
  await vi.advanceTimersByTimeAsync(50)
  await checking
  expect(state).toMatchObject({ status: AUTH_STATE.ERROR, pending: false, reloading: false, error: '서버가 제때 답하지 않았습니다' })
  expect(state.recoverable).toBe(true)
  expect(authRouteRedirect(state, roles.value, { path: '/monitoring' })).toBeNull()
  transport.authStatus = async () => ({ authenticated: false })
  await state.ensure(true)
  expect(state).toMatchObject({ status: AUTH_STATE.READY, user: null, error: '', pending: false, reloading: false })
})

it('현재 세션 조회 취소는 오류로 끝나며 뒤의 재초기화를 막지 않는다', async () => {
  const { state, roles, transport } = setup({ authStatus: async () => { throw new DOMException('aborted', 'AbortError') } })
  await state.ensure()
  expect(state.status).toBe(AUTH_STATE.ERROR)
  expect(state.error).toContain('취소')
  expect(authRouteRedirect(state, roles.value, { path: '/monitoring' })).toBe('/login')
  transport.authStatus = async () => ({ authenticated: false })
  await state.ensure(true)
  expect(state.status).toBe(AUTH_STATE.READY)
})

it('로그아웃 시간 초과는 pending을 끝내고 이전 사용자와 재시도 수단을 유지한다', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', vi.fn((_url, init) => new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason), { once: true }))))
  const { state, roles, transport, reload } = setup({ logout: () => http.post('/auth/logout', undefined, { authentication: false, timeout: 50 }) })
  await state.ensure()
  const outcome = state.logout().catch((error) => error)
  await vi.advanceTimersByTimeAsync(50)
  expect((await outcome).message).toContain('제때 답하지 않았습니다')
  expect(state).toMatchObject({ status: AUTH_STATE.READY, pending: false, reloading: false })
  expect(roles.value).toBe(ROLE.PROCESS)
  expect(reload).not.toHaveBeenCalled()
  transport.logout = async () => null
  await state.logout()
  expect(reload).toHaveBeenCalledWith('/login', true)
})

it('로그아웃 성공 뒤 이동 실패는 pending 해제 이후에도 로그인 경로로 안내한다', async () => {
  const { state, roles, reload } = setup()
  await state.ensure()
  const redirects = []
  const stop = watch(() => authRouteRedirect(state, roles.value, { path: '/monitoring' }), (path) => redirects.push(path))
  reload.mockImplementation(() => { throw new Error('navigation denied') })
  try {
    await state.logout().catch(() => {})
    await nextTick()
    expect(state).toMatchObject({ user: null, status: AUTH_STATE.ERROR, pending: false, reloading: false })
    expect(redirects.at(-1)).toBe('/login')
  } finally { stop() }
})

it('미인증·로그인 복원·로그아웃 다음 문서는 각 확인이 끝나면 정상 화면 경로가 된다', async () => {
  let authenticated = false, owner = '7'
  const roles = { value: null, login(value) { this.value = value }, clear() { this.value = null } }
  const transport = { authStatus: async () => ({ authenticated }), currentUser: async () => readUser(profile()),
    login: async () => { authenticated = true }, logout: async () => { authenticated = false } }
  const makeDocument = () => createAuthSession({ transport, roles, real: true, owner: () => owner, selectOwner: (id) => { owner = String(id) }, reload: vi.fn() })
  const entry = makeDocument()
  await entry.ensure()
  expect(authRouteRedirect(entry, roles.value, { path: '/monitoring' })).toBe('/login')
  expect(entry.status).toBe(AUTH_STATE.READY)
  await entry.login({})
  const signedIn = makeDocument()
  await signedIn.ensure()
  expect(signedIn).toMatchObject({ status: AUTH_STATE.READY, pending: false, reloading: false })
  expect(authRouteRedirect(signedIn, roles.value, { path: '/login' })).toBe('/monitoring')
  await signedIn.logout()
  const signedOut = makeDocument()
  await signedOut.ensure()
  expect(signedOut).toMatchObject({ status: AUTH_STATE.READY, user: null, pending: false, reloading: false })
  expect(authRouteRedirect(signedOut, roles.value, { path: '/login' })).toBeNull()
})

it('사용자 영역을 바꾼 뒤 재로딩이 실패하면 재확인으로 이전 문서의 격리를 우회하지 않는다', async () => {
  let owner = '8'
  const roles = { value: null, login(value) { this.value = value }, clear() { this.value = null } }
  const reload = vi.fn().mockImplementationOnce(() => { throw new Error('navigation denied') }).mockImplementationOnce(() => {})
  const session = createAuthSession({ roles, real: true, owner: () => owner, selectOwner: (id) => { owner = String(id) }, reload,
    transport: { authStatus: async () => ({ authenticated: true }), currentUser: async () => readUser(profile()) } })
  await session.ensure()
  expect(owner).toBe('7')
  expect(session).toMatchObject({ status: AUTH_STATE.ERROR, user: null, reloading: false })
  await session.ensure(true)
  expect(reload).toHaveBeenCalledTimes(2)
  expect(session.user).toBeNull()
  expect(roles.value).toBeNull()
  expect(session.reloading).toBe(true)
})

it('App의 인증 상태 감시는 최초 보호 상세 주소를 역할 시작 화면으로 덮지 않는다', () => {
  const session = { status: AUTH_STATE.READY, pending: false, reloading: false }
  expect(authRouteRedirect(session, ROLE.QUALITY, { path: '/' })).toBeNull()
  expect(authRouteRedirect(session, ROLE.PROCESS, { path: '/reports/851' })).toBeNull()
})

it('동일 사용자 창 복귀 확인은 역할·화면·세대를 유지하고 동시에 온 확인을 공유한다', async () => {
  const { state, roles, transport } = setup()
  await state.ensure()
  const user = state.user, version = state.version(), pending = deferred()
  transport.authStatus.mockReturnValueOnce(pending.promise)
  const first = state.ensure(true), second = state.ensure(true)
  expect(first).toBe(second)
  expect(state.status).toBe(AUTH_STATE.READY)
  expect(state.user).toBe(user)
  expect(roles.value).toBe(ROLE.PROCESS)
  pending.resolve({ authenticated: true }); await first
  expect(state.user).toBe(user)
  expect(state.version()).toBe(version)
})
it.each([['person', 8, '품질 담당자'], ['role', 7, '품질 담당자']])('창 복귀 후 %s 변경은 이전 세대를 무효화하고 문서 재로딩 전까지 역할을 열지 않는다', async (_kind, personId, role) => {
  const { state, roles, transport, reload } = setup()
  await state.ensure(); const version = state.version()
  transport.currentUser.mockResolvedValueOnce(readUser(profile(personId, role)))
  await state.ensure(true)
  expect(state.version()).toBeGreaterThan(version)
  expect(state).toMatchObject({ user: null, reloading: true })
  expect(roles.value).toBeNull()
  expect(reload).toHaveBeenCalledExactlyOnceWith('/qa/monitoring', true)
})
it('조용한 인증 확인 중 로그아웃한 뒤 늦은 내 정보가 돌아와도 복원하지 않는다', async () => {
  const { state, transport } = setup(); await state.ensure()
  const pending = deferred(); transport.currentUser.mockReturnValueOnce(pending.promise)
  const refresh = state.ensure(true); await Promise.resolve(); await Promise.resolve()
  await state.logout(); pending.resolve(readUser(profile())); await refresh
  expect(state.user).toBeNull()
})
it('창 복귀 확인 실패는 신뢰한 사용자라도 해제하고 오류로 끝낸다', async () => {
  const { state, roles, transport } = setup(); await state.ensure()
  transport.authStatus.mockRejectedValueOnce(new ApiError(503, '확인 실패'))
  await state.ensure(true)
  expect(state).toMatchObject({ user: null, status: AUTH_STATE.ERROR, error: '확인 실패' })
  expect(roles.value).toBeNull()
})

it('창 복귀에서 계정 변경 뒤 문서 이동이 실패해도 재로딩 상태를 해제한다', async () => {
  const { state, roles, transport, reload } = setup(); await state.ensure()
  transport.currentUser.mockResolvedValueOnce(readUser(profile(8, '품질 담당자')))
  reload.mockImplementationOnce(() => { throw new Error('navigation denied') })
  await state.ensure(true)
  expect(state).toMatchObject({ user: null, status: AUTH_STATE.ERROR, reloading: false })
  expect(roles.value).toBeNull()
  expect(state.error).toContain('화면을 다시 열지 못했습니다')
})

it('실제 역할 세션의 동일 사용자 재확인은 보완 요청·화면 key의 세대를 바꾸지 않는다', async () => {
  const values = new Map(), roles = createRoleSession({ getItem: key => values.get(key), setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) })
  const state = createAuthSession({ roles, real: true, owner: () => '7', selectOwner: vi.fn(), reload: vi.fn(),
    transport: { authStatus: async () => ({ authenticated: true }), currentUser: async () => readUser(profile()) } })
  await state.ensure(); const version = roles.version
  await state.ensure(true)
  expect(roles.version).toBe(version)
  expect(state).toMatchObject({ user: { personId: 7 }, status: AUTH_STATE.READY })
})
