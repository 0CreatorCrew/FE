import { afterEach, expect, it, vi } from 'vitest'
import { incidentResponse } from '../tools/fixtures/incidentReport'

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules() })
it('real 발생보고서 GET/PATCH는 쿠키·요청 번호·취소 신호를 공통 HTTP에 전달하고 mock 저장·승인을 차단한다', async () => {
  vi.stubEnv('VITE_API_REAL', 'incidentReport')
  const storage = { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() }; vi.stubGlobal('sessionStorage', storage)
  const fetch = vi.fn(async () => new Response(JSON.stringify(incidentResponse()), { status: 200 }))
  vi.stubGlobal('fetch', fetch)
  const { api } = await import('./api'), { role, ROLE } = await import('./role'), { flow } = await import('./flow')
  role.value = ROLE.PROCESS
  const signal = new AbortController().signal, base = await api.incidentReport({ incidentId: 27 }, { signal })
  const report = structuredClone(base); report.sections[3].rows[0].v = '변경'
  await api.saveIncidentReport({ base, report }, { signal })
  expect(fetch.mock.calls.map(([url]) => url)).toEqual(['/api/v1/incidents/27/report', '/api/v1/incidents/27/report'])
  expect(fetch.mock.calls[1][1]).toMatchObject({ method: 'PATCH', credentials: 'include', body: JSON.stringify({ initial_assessment: '변경' }) })
  for (const [, options] of fetch.mock.calls) expect(options.headers['X-Request-ID']).toBeTruthy()
  const before = flow.confirmed
  await expect(api.approveIncidentReport(report)).rejects.toThrow('후속')
  expect(flow.confirmed).toBe(before)
  expect(storage.setItem).not.toHaveBeenCalled()
  expect(fetch).toHaveBeenCalledTimes(2)
  role.value = ROLE.QUALITY
  await expect(api.saveIncidentReport({ base, report })).rejects.toThrow('권한')
  expect(fetch).toHaveBeenCalledTimes(2)
})
