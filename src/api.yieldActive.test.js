import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetModules() })

it('monitoring 선택은 제품·운영 API만 연결하고 과거 이력 mock은 보존한다', async () => {
  vi.stubEnv('VITE_API_REAL', 'monitoring')
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  const fetch = vi.fn(async path => new Response(JSON.stringify(path.includes('/products?')
    ? { items: [{ product_id: 8, product_code: '17', product_name: '제품 17' }], total: 1, limit: 100, offset: 0 }
    : { product_code: '17', product_name: '제품 17', campaigns: [] }), { status: 200 }))
  vi.stubGlobal('fetch', fetch)
  const { api, REAL_MONITORING } = await import('./api')
  expect(REAL_MONITORING).toBe(true)
  expect(await api.monitoring({ code: '17' })).toMatchObject({ real: true, selectedCode: '17', products: { 17: { runs: [], product_id: 8 } } })
  expect(fetch.mock.calls.map(([path]) => path)).toEqual(['/api/v1/products?limit=100&offset=0', '/api/v1/campaigns/active?product_code=17'])
  const legacy = await api.monitoring({ history: true })
  expect(legacy.real).toBeUndefined()
  expect(legacy.products['13'].runs.length).toBeGreaterThan(0)
  expect((await api.yieldHistory({ code: '13', from: '2020-10-22', to: '2021-01-22' })).count).toBe(10)
  expect(fetch).toHaveBeenCalledTimes(2)
  fetch.mockImplementation(async () => new Response(JSON.stringify({ detail: 'DB unavailable' }), { status: 503 }))
  await expect(api.monitoring({ code: '17' })).rejects.toMatchObject({ status: 503 })
})
