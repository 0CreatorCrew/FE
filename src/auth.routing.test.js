import { afterEach, expect, it, vi } from 'vitest'
import { nextTick, watch } from 'vue'

vi.mock('vue-router', async (original) => {
  const router = await original()
  return { ...router, createWebHashHistory: () => router.createMemoryHistory() }
})
vi.mock('./views/RoleSelection.vue', () => ({ default: {} }))
vi.mock('./views/Monitoring.vue', () => ({ default: {} }))
vi.mock('./views/QaReport.vue', () => ({ default: {} }))
vi.mock('./views/QaMonitoring.vue', () => ({ default: {} }))
vi.mock('./views/NotFound.vue', () => ({ default: {} }))
vi.mock('./views/IncidentReport.vue', () => ({ default: {} }))

let stopWatching
async function setup(authenticated = false, selectedRole = 'process') {
  vi.stubEnv('VITE_AUTH_MODE', 'real')
  vi.resetModules()
  const values = new Map([['yield-auth-business-owner', '7']])
  vi.stubGlobal('sessionStorage', { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) })
  const reload = vi.fn()
  vi.stubGlobal('window', { addEventListener: vi.fn(), location: { reload }, history: { state: null, replaceState: vi.fn() } })
  const { api } = await import('./api')
  vi.spyOn(api, 'authStatus').mockImplementation(async () => ({ authenticated }))
  vi.spyOn(api, 'currentUser').mockResolvedValue({ personId: 7, loginId: 'test', name: null, role: selectedRole, department: null })
  vi.spyOn(api, 'logout').mockImplementation(async () => { authenticated = false })
  const { auth, authRouteRedirect } = await import('./auth')
  const { role } = await import('./role')
  const { default: router } = await import('./router')
  let navigation = Promise.resolve()
  stopWatching = watch(() => authRouteRedirect(auth, role.value, router.currentRoute.value), (path) => {
    if (path) navigation = router.replace(path)
  })
  const settle = async () => { await nextTick(); await navigation }
  return { auth, api, role, router, reload, settle }
}
afterEach(() => {
  stopWatching?.()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.resetModules()
})

it('실제 라우터 가드와 App 이동 감시가 미인증 최초 진입을 로그인으로 끝낸다', async () => {
  const { router, auth, api, settle } = await setup()
  await router.push('/monitoring')
  await settle()
  expect(router.currentRoute.value.path).toBe('/login')
  expect(auth).toMatchObject({ status: 'ready', user: null, pending: false, reloading: false })
  expect(api.authStatus).toHaveBeenCalledTimes(1)
  expect(api.currentUser).not.toHaveBeenCalled()
})

it('실제 라우터 가드는 세션과 내 정보 조회 뒤에 보호 화면으로 끝난다', async () => {
  const { router, auth, role, api, settle } = await setup(true)
  await router.push('/monitoring')
  await settle()
  expect(router.currentRoute.value.path).toBe('/monitoring')
  expect(auth).toMatchObject({ status: 'ready', pending: false, reloading: false })
  expect(role.value).toBe('process')
  expect(api.authStatus).toHaveBeenCalledTimes(1)
  expect(api.currentUser).toHaveBeenCalledTimes(1)
})

it.each(['process', 'quality'])('%s의 네트워크 복구는 원래 경로·query를 보존하고 다른 보호 이동을 막는다', async selectedRole => {
  const { router, auth, api, role, reload, settle } = await setup(true, selectedRole)
  const { ApiError } = await import('./http')
  const path = selectedRole === 'quality' ? '/qa/monitoring?code=17&batch=717' : '/monitoring?code=13&batch=851'
  await router.push(path); await settle()
  api.authStatus.mockRejectedValueOnce(new ApiError(0, '연결 단절'))
  await auth.ensure(true); await settle()
  expect(auth).toMatchObject({ recoverable: true, user: null })
  expect(role.value).toBeNull()
  expect(router.currentRoute.value.fullPath).toBe(path)
  const movement = await router.push(selectedRole === 'quality' ? '/qa/reports' : '/reports')
  expect(movement).toBeTruthy()
  expect(router.currentRoute.value.fullPath).toBe(path)
  await auth.ensure(true); await settle()
  expect(auth.recoverable).toBe(false)
  expect(router.currentRoute.value.fullPath).toBe(path)
  expect(reload).not.toHaveBeenCalled()
})

it('품질 담당자 세션의 최초 상세 주소도 순환 이동 없이 보존한다', async () => {
  const { router, settle } = await setup(true, 'quality')
  const path = '/qa/reports/13/851/doc/submission'
  await router.push(path)
  await settle()
  expect(router.currentRoute.value.path).toBe(path)
})

it('창 복귀 확인에서 세션이 사라지면 실제 가드와 이동 감시가 로그인으로 끝난다', async () => {
  const { router, auth, api, settle } = await setup(true)
  await router.push('/monitoring')
  api.authStatus.mockResolvedValueOnce({ authenticated: false })
  await auth.ensure(true)
  await settle()
  expect(router.currentRoute.value.path).toBe('/login')
  expect(auth).toMatchObject({ status: 'ready', user: null, pending: false, reloading: false })
})

it('로그아웃 서버 실패는 현재 화면과 재시도 가능한 상태를 남긴다', async () => {
  const { router, auth, api, settle } = await setup(true)
  await router.push('/monitoring')
  api.logout.mockRejectedValueOnce(new Error('통신 실패'))
  await expect(auth.logout()).rejects.toThrow('서버 로그아웃')
  await settle()
  expect(router.currentRoute.value.path).toBe('/monitoring')
  expect(auth).toMatchObject({ status: 'ready', pending: false, reloading: false })
})

it('로그아웃 성공 뒤 문서 이동이 실패해도 실제 가드가 로그인 오류 화면으로 끝난다', async () => {
  const { router, auth, reload, settle } = await setup(true)
  await router.push('/monitoring')
  reload.mockImplementation(() => { throw new Error('navigation denied') })
  await auth.logout().catch(() => {})
  await settle()
  expect(router.currentRoute.value.path).toBe('/login')
  expect(auth).toMatchObject({ status: 'error', user: null, pending: false, reloading: false })
})


it.each(['unauthenticated', 'failure'])('화면 오류 후 %s 세션 확인도 가드를 끝내고 로그인에서 화면 오류를 해제한다', async mode => {
  const { router, auth, api, settle } = await setup(true)
  const { installCrashGuard, crash } = await import('./crash')
  installCrashGuard({ config: {} }, router)
  await router.push('/monitoring')
  crash.broken = true
  let finish
  api.authStatus.mockImplementationOnce(() => new Promise((resolve, reject) => { finish = () => mode === 'failure' ? reject(new Error('통신 실패')) : resolve({ authenticated: false }) }))
  const checking = auth.ensure(true)
  expect(auth.status).toBe('ready')
  expect(auth.user.personId).toBe(7)
  expect(crash.broken).toBe(true)
  finish()
  await checking
  await settle()
  expect(router.currentRoute.value.path).toBe('/login')
  expect(auth).toMatchObject({ status: mode === 'failure' ? 'error' : 'ready', user: null, pending: false, reloading: false })
  expect(crash.broken).toBe(false)
})


it.each(['process', 'quality'].flatMap(role => ['/missing', '/qa/missing'].map(path => [role, path])))('%s 세션 확인 뒤 미등록 경로 %s는 역할 알림과 함께 404로 남는다', async (selectedRole, path) => {
  const { router, auth, api, settle } = await setup(true, selectedRole)
  await router.push(path)
  await settle()
  expect(router.currentRoute.value.path).toBe(path)
  expect(router.currentRoute.value.meta).toMatchObject({ missing: true, qa: selectedRole === 'quality' })
  expect(auth).toMatchObject({ status: 'ready', pending: false, reloading: false })
  expect(api.currentUser).toHaveBeenCalledOnce()
})

it('미인증 미등록 경로도 서버 확인을 마치고 로그인으로 이동한다', async () => {
  const { router, auth, api, settle } = await setup()
  await router.push('/qa/missing')
  await settle()
  expect(router.currentRoute.value.path).toBe('/login')
  expect(auth).toMatchObject({ user: null, status: 'ready', pending: false, reloading: false })
  expect(api.currentUser).not.toHaveBeenCalled()
})

it('404에서도 세션 만료 확인은 대기 없이 로그인으로 끝난다', async () => {
  const { router, auth, api, settle } = await setup(true, 'quality')
  await router.push('/qa/missing')
  api.authStatus.mockResolvedValueOnce({ authenticated: false })
  await auth.ensure(true)
  await settle()
  expect(router.currentRoute.value.path).toBe('/login')
  expect(auth).toMatchObject({ user: null, status: 'ready', pending: false, reloading: false })
})

it.each(['process', 'quality'])('%s의 #74 실제 상세 경로·복수 query는 인증 일시 실패·같은 사용자 복구 후 유지된다', async selectedRole => {
  const { router, auth, api, settle, reload } = await setup(true, selectedRole)
  const { ApiError } = await import('./http')
  const path = `${selectedRole === 'quality' ? '/qa' : ''}/reports/incidents/1/incident`
  const query = { display_status: ['완료', 'RCA 진행 중'], product_code: ['17', '13'],
    incident_type: ['수율 이상', '수율 일탈'], opened: ['incident:1', 'incident:9'], q: '717', limit: '50', offset: '0' }
  await router.push({ path, query }); await settle()
  expect(router.currentRoute.value.meta.serverIncident).toBe(true)
  const fullPath = router.currentRoute.value.fullPath
  api.authStatus.mockRejectedValueOnce(new ApiError(0, '오프라인'))
  await auth.ensure(true); await settle()
  expect(auth.recoverable).toBe(true)
  expect(router.currentRoute.value.fullPath).toBe(fullPath)
  await router.push(selectedRole === 'quality' ? '/qa/reports' : '/reports')
  expect(router.currentRoute.value.fullPath).toBe(fullPath)
  await auth.ensure(true); await settle()
  expect(router.currentRoute.value).toMatchObject({ path, query })
  expect(auth).toMatchObject({ status: 'ready', recoverable: false, user: { personId: 7 } })
  expect(reload).not.toHaveBeenCalled()
})
