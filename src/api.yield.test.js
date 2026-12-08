import { afterEach, expect, it, vi } from 'vitest'
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.resetModules()
})
it.each(['monitoring', 'yieldHistory', 'yieldDashboard'])('%s 설정은 제품·운영 중·이력을 같은 real 출처로 전환한다', async (mode) => {
  vi.stubEnv('VITE_API_REAL', mode)
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({ items: [], total: 0, offset: 0, limit: 100 })))
    .mockResolvedValueOnce(new Response(JSON.stringify({ product_code: '13', campaigns: [] })))
    .mockResolvedValueOnce(new Response(JSON.stringify({ product_code: '13', campaigns: [], batch_count: 0, date_from: null, date_to: null })))
  vi.stubGlobal('fetch', fetch)
  const { api } = await import('./api')
  expect(Object.keys(await api.yieldProducts())).toEqual([])
  expect(await api.monitoring({ code: '13' })).toEqual([])
  expect(await api.yieldHistory({ code: '13', span: 0 })).toMatchObject({ count: 0, runs: [] })
  expect(fetch.mock.calls.map((call) => call[0])).toEqual([
    '/api/v1/products?limit=100&offset=0',
    '/api/v1/campaigns/active?product_code=13',
    '/api/v1/campaigns/history?product_code=13&period=all',
  ])
})
it('real 수율 실패는 mock 성공으로 대체하지 않는다', async () => {
  vi.stubEnv('VITE_API_REAL', 'monitoring')
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: '서버 오류' }), { status: 503 })))
  const { api } = await import('./api')
  await expect(api.monitoring({ code: '13' })).rejects.toMatchObject({ status: 503 })
})
