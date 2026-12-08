import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.resetModules()
})

it.each(['', 'login', 'all'])('로그인은 REAL=%s에서도 서버를 호출하거나 저장하지 않고 실패 후 재시도할 수 있다', async (mode) => {
  vi.stubEnv('VITE_API_REAL', mode)
  const fetch = vi.fn(), setItem = vi.fn()
  vi.stubGlobal('fetch', fetch)
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem, removeItem: vi.fn() })
  const { api } = await import('./api')
  const { role, ROLE } = await import('./role')
  await expect(api.login({ username: 'qa', password: 'wrong' })).rejects.toThrow('일치하지 않습니다')
  expect(role.value).toBeNull()
  await expect(api.login({ username: 'pro', password: '1234' })).resolves.toEqual({ role: ROLE.PROCESS })
  await expect(api.login({ username: 'qa', password: '1234' })).resolves.toEqual({ role: ROLE.QUALITY })
  expect(role.value).toBeNull()
  expect(fetch).not.toHaveBeenCalled()
  expect(setItem).not.toHaveBeenCalled()
})
