import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules() })

it('인증 재로딩은 가드가 취소할 hashchange를 만들지 않고 주소를 바꾼다', async () => {
  vi.stubEnv('VITE_AUTH_MODE', 'real')
  vi.resetModules()
  let auth, hash = '#/monitoring'
  const events = [], location = { reload: vi.fn(() => events.push('reload')) }
  Object.defineProperty(location, 'hash', {
    get: () => hash,
    set: (value) => { hash = value; events.push({ event: 'hashchange', guardBlocked: auth.reloading }) },
  })
  const history = { state: { position: 3 }, replaceState: vi.fn((_state, _title, url) => { hash = url; events.push('replaceState') }) }
  vi.stubGlobal('window', { location, history })
  vi.stubGlobal('sessionStorage', { getItem: () => null })
  const { api } = await import('./api')
  vi.spyOn(api, 'logout').mockResolvedValue(null)
  ;({ auth } = await import('./auth'))
  await auth.logout()
  expect(events).toEqual(['replaceState', 'reload'])
  expect(history.replaceState).toHaveBeenCalledWith(history.state, '', '#/login')
})
