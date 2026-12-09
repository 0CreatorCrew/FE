import { afterEach, expect, it, vi } from 'vitest'
import { approvalResponse, incidentResponse } from '../tools/fixtures/incidentReport'

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules() })
it('real 발생보고서 GET/PATCH/승인은 공통 HTTP를 사용하고 mock 상태·Agent·별도 RCA 시작을 실행하지 않는다', async () => {
  vi.stubEnv('VITE_API_REAL', 'incidentReport')
  const storage = { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() }; vi.stubGlobal('sessionStorage', storage)
  const fetch = vi.fn(async (url, init) => new Response(JSON.stringify(init.method === 'POST' ? approvalResponse() : incidentResponse()), { status: init.method === 'POST' ? 202 : 200 }))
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
  const { agent } = await import('./agent'), start = vi.spyOn(agent, 'start')
  const { reportListChanges } = await import('./reportListChanges'), version = reportListChanges.version.value
  await expect(api.approveIncidentReport(report)).resolves.toMatchObject({ incidentId: 27, rca: { run: { status: 'running' } } })
  expect(flow.confirmed).toBe(before)
  expect(start).not.toHaveBeenCalled()
  expect(reportListChanges.version.value).toBe(version) // 사용자 세대 검증은 state가 맡는다.
  expect(storage.setItem).not.toHaveBeenCalled()
  expect(fetch.mock.calls.map(([url]) => url)).toEqual(['/api/v1/incidents/27/report', '/api/v1/incidents/27/report', '/api/v1/incidents/27/approve'])
  role.value = ROLE.QUALITY
  await expect(api.saveIncidentReport({ base, report })).rejects.toThrow('권한')
  await expect(api.approveIncidentReport(report)).rejects.toThrow('권한')
  expect(fetch).toHaveBeenCalledTimes(3)
})
