import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules() })
const reply = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status })

it('실제 인증 4개 API만 연결하고 204 본문을 읽지 않으며 쿠키를 포함한다', async () => {
  vi.stubEnv('VITE_AUTH_MODE', 'real')
  vi.stubEnv('VITE_API_REAL', '')
  vi.resetModules()
  const fetch = vi.fn().mockResolvedValueOnce(reply(204)).mockResolvedValueOnce(reply(200, { authenticated: true }))
    .mockResolvedValueOnce(reply(200, { person_id: 7, login_id: 'server-user', person_name: null, role: '공정 엔지니어', department: null })).mockResolvedValueOnce(reply(204))
  const setItem = vi.fn()
  vi.stubGlobal('fetch', fetch)
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem })
  const { api } = await import('./api')
  await expect(api.login({ username: 'server-user', password: 'test-only' })).resolves.toBeNull()
  await expect(api.authStatus()).resolves.toEqual({ authenticated: true })
  await expect(api.currentUser()).resolves.toEqual({ personId: 7, loginId: 'server-user', name: null, role: 'process', department: null })
  await expect(api.logout()).resolves.toBeNull()
  expect(fetch.mock.calls.map(([url, init]) => [url, init.method, init.credentials])).toEqual([
    ['/api/v1/auth/login', 'POST', 'include'], ['/api/v1/auth/status', 'GET', 'include'],
    ['/api/v1/users/me', 'GET', 'include'], ['/api/v1/auth/logout', 'POST', 'include'],
  ])
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ login_id: 'server-user', password: 'test-only' })
  for (const [, init] of fetch.mock.calls.slice(1)) expect(init.body).toBeUndefined()
  expect(setItem).not.toHaveBeenCalled()
  const business = await api.incidentReport(851)
  expect(business).toBeTruthy()
  expect(fetch).toHaveBeenCalledTimes(4)
})

it('실제 인증 실패를 임시 계정 성공으로 대체하지 않는다', async () => {
  vi.stubEnv('VITE_AUTH_MODE', 'real')
  vi.resetModules()
  vi.stubGlobal('fetch', vi.fn(async () => reply(401, { detail: '로그인 실패' })))
  const { api } = await import('./api')
  await expect(api.login({ username: 'pro', password: '1234' })).rejects.toMatchObject({ status: 401 })
})

it('앱을 다시 불러오면 이전 계정의 초안·채팅·진행 상태와 제출본이 새 계정에 노출되지 않는다', async () => {
  vi.stubEnv('VITE_AUTH_MODE', 'real')
  const values = new Map([
    ['yield-auth-business-owner', '7'],
    ['yield-user:7:yield-rca-drafts', JSON.stringify({ 'doc|field': '사용자 7의 초안' })],
    ['yield-user:7:yield-rca-chat', JSON.stringify([{ me: true, text: '사용자 7의 질문' }])],
    ['yield-user:7:yield-rca-flow', JSON.stringify({ confirmed: true, sent: true })],
    ['yield-rca-drafts', 'legacy'],
  ])
  vi.stubGlobal('sessionStorage', { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) })
  vi.resetModules()
  const [{ drafts }, { chat }, { flow }, { businessStorage }] = await Promise.all([
    import('./drafts'), import('./chat'), import('./flow'), import('./businessStorage'),
  ])
  expect(drafts.get('doc', 'field')).toContain('사용자 7')
  expect(chat.log[0].text).toContain('사용자 7')
  expect(flow.sent).toBe(true)
  businessStorage.setItem('yield-qa-submissions', '사용자 7의 제출본')
  values.set('yield-auth-business-owner', '8')
  vi.resetModules()
  const [nextDrafts, nextChat, nextFlow, nextStorage] = await Promise.all([
    import('./drafts'), import('./chat'), import('./flow'), import('./businessStorage'),
  ])
  expect(nextDrafts.drafts.values).toEqual({})
  expect(nextChat.chat.log).toEqual([])
  expect(nextFlow.flow.sent).toBe(false)
  expect(nextStorage.businessStorage.getItem('yield-qa-submissions')).toBeNull()
  expect(values.get('yield-user:7:yield-qa-submissions')).toContain('사용자 7')
  expect(values.get('yield-rca-drafts')).toBe('legacy')
})

it.each(['login', 'logout'])('%s는 계약과 다른 200을 204 성공으로 처리하지 않는다', async (name) => {
  vi.stubEnv('VITE_AUTH_MODE', 'real')
  vi.resetModules()
  vi.stubGlobal('fetch', vi.fn(async () => reply(200, {})))
  const { api } = await import('./api')
  await expect(api[name]({ username: 'user', password: 'test-only' })).rejects.toMatchObject({ status: 200, message: expect.stringContaining('예상 204') })
})

it.each(['authStatus', 'currentUser'])('%s는 계약과 다른 204를 정상 정보로 처리하지 않는다', async (name) => {
  vi.stubEnv('VITE_AUTH_MODE', 'real')
  vi.resetModules()
  vi.stubGlobal('fetch', vi.fn(async () => reply(204)))
  const { api } = await import('./api')
  await expect(api[name]()).rejects.toMatchObject({ status: 204, message: expect.stringContaining('예상 200') })
})

it('내 정보 변환과 미지원 역할 거부는 API 계층에서 수행한다', async () => {
  vi.stubEnv('VITE_AUTH_MODE', 'real')
  vi.resetModules()
  vi.stubGlobal('fetch', vi.fn(async () => reply(200, { person_id: 7, login_id: 'server-user', person_name: null, role: 'admin', department: null })))
  const { api } = await import('./api')
  await expect(api.currentUser()).rejects.toThrow('지원하지 않는 사용자 역할')
})
