import { afterEach, expect, it, vi } from 'vitest'

vi.mock('vue-router', async original => {
  const router = await original()
  return { ...router, createWebHashHistory: () => router.createMemoryHistory() }
})
vi.mock('./views/IncidentReportList.vue', () => ({ default: { name: 'ServerList' } }))
vi.mock('./views/ReportQueryBoundary.vue', () => ({ default: { name: 'ServerBoundary' } }))
vi.mock('./views/IncidentReport.vue', () => ({ default: { name: 'ServerIncident' } }))
vi.mock('./views/ReportList.vue', () => ({ default: { name: 'MockProcessList' } }))
vi.mock('./views/QaReportList.vue', () => ({ default: { name: 'MockQualityList' } }))
vi.mock('./views/RoleSelection.vue', () => ({ default: {} }))
vi.mock('./views/Monitoring.vue', () => ({ default: {} }))
vi.mock('./views/QaMonitoring.vue', () => ({ default: {} }))
async function setup(role = 'process', authenticated = true, mode = 'real') {
  vi.stubEnv('VITE_AUTH_MODE', 'real'); vi.stubEnv('VITE_REPORT_QUERY_MODE', mode); vi.resetModules()
  vi.stubEnv('VITE_API_REAL', 'incidentReport')
  const values = new Map([['yield-auth-business-owner', '7']])
  vi.stubGlobal('sessionStorage', { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) })
  vi.stubGlobal('window', { addEventListener: vi.fn(), location: { reload: vi.fn() }, history: { state: null, replaceState: vi.fn() } })
  const { api } = await import('./api')
  vi.spyOn(api, 'authStatus').mockResolvedValue({ authenticated })
  vi.spyOn(api, 'currentUser').mockResolvedValue({ personId: 7, loginId: 'test', name: null, role, department: null })
  vi.spyOn(api, 'incidentReport')
  return { router: (await import('./router')).default, api }
}
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules() })
it.each([['process', '/reports'], ['quality', '/qa/reports']])('%s의 실제 목록은 서버 화면을 선택하며 사건 ID를 배치 가드로 해석하지 않는다', async (role, path) => {
  const { router, api } = await setup(role)
  await router.push(path)
  expect(router.currentRoute.value.matched[0].components.default.name).toBe('ServerList')
  await router.push(path + '/incidents/1/incident')
  expect(router.currentRoute.value).toMatchObject({ params: { incidentId: '1' }, meta: { serverIncident: true } })
  expect(router.currentRoute.value.matched[0].components.default.name).toBe('ServerIncident')
  await router.push(path + '/incidents/2/rca')
  expect(router.currentRoute.value).toMatchObject({ path: path + '/incidents/2/rca', params: { incidentId: '2', kind: 'rca' }, meta: { serverReport: true } })
  expect(router.currentRoute.value.matched[0].components.default.name).toBe('ServerBoundary')
  expect(api.incidentReport).not.toHaveBeenCalled()
})

it('사건 ID 경로는 배치 가드와 분리하고 기존 real 배치 경로의 metadata도 보존한다', async () => {
  const { router } = await setup()
  await router.push('/reports/717')
  expect(router.currentRoute.value).toMatchObject({ path: '/reports/717', meta: { incidentDetail: true } })
})
it('미인증 목록은 로그인으로 끝나며 역할이 다른 실제 목록 접근을 차단한다', async () => {
  const anonymous = await setup('process', false)
  await anonymous.router.push('/reports')
  expect(anonymous.router.currentRoute.value.path).toBe('/login')
  const engineer = await setup()
  await engineer.router.push('/qa/reports')
  expect(engineer.router.currentRoute.value.path).toBe('/monitoring')
})
it.each([['process', '/reports', 'MockProcessList'], ['quality', '/qa/reports', 'MockQualityList']])('%s의 명시적 mock 모드는 기존 목록을 보존한다', async (role, path, name) => {
  const { router } = await setup(role, true, 'mock')
  await router.push(path)
  expect(router.currentRoute.value.matched[0].components.default.name).toBe(name)
})

it('미지원 문서 종류는 실제 문서 안내 경로와 매칭하지 않는다', async () => {
  const { router } = await setup()
  for (const path of ['/reports/incidents/2/effectiveness', '/qa/reports/incidents/2/future']) {
    expect(router.resolve(path).meta.serverReport).not.toBe(true)
    expect(router.resolve(path).meta.missing).toBe(true)
  }
})
