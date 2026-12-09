import { afterEach, expect, it, vi } from 'vitest'
import { approvalResponse, incidentResponse } from '../tools/fixtures/incidentReport'

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules() })
it('최초 승인 real과 C 결과·근거·진행 GET이 공존하며 승인 202가 별도 RCA 시작을 유발하지 않는다', async () => {
  vi.stubEnv('VITE_API_REAL', 'incidentReport')
  vi.stubEnv('VITE_RCA_READ_API', 'real')
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() })
  const approval = approvalResponse()
  const result = { incident_id: 27, rca_id: 40, rca_no: 'RCA-TEST-27', run: approval.rca.run, steps: [],
    focus: { batch_no: 'LOT-0007', yield_pct: null, yield_lower_limit: null, shortfall_pct: null },
    cause_candidates: [], factors: [], six_m: [], five_whys: [], hypotheses: [], similar_cases: [], limitations: null }
  const evidence = { incident_id: 27, category_6m: '방법', current_label: '이번', usual_label: '평소', rows: [], series: [] }
  const fetch = vi.fn(async (url, init) => {
    if (init.method === 'POST') return new Response(JSON.stringify(approval), { status: 202 })
    if (url.endsWith('/events')) return new Response(`data: ${JSON.stringify({ type: 'progress', content: { run: approval.rca.run } })}\n\ndata: [DONE]\n\n`, { headers: { 'Content-Type': 'text/event-stream' } })
    return new Response(JSON.stringify(url.includes('/evidence?') ? evidence : url === '/api/v1/rca/27' ? result : incidentResponse()))
  })
  vi.stubGlobal('fetch', fetch)
  const { api } = await import('./api'), { role, ROLE } = await import('./role')
  role.value = ROLE.PROCESS
  const report = await api.incidentReport({ incidentId: 27 })
  const accepted = await api.approveIncidentReport(report)
  expect(accepted.rca.run.status).toBe('running')
  expect(fetch.mock.calls.map(([url]) => url)).toEqual(['/api/v1/incidents/27/report', '/api/v1/incidents/27/approve'])
  const read = await api.rcaResult(27)
  await expect(api.rcaEvidence(27, 'method', read)).resolves.toMatchObject({ id: 'method', incident_id: 27 })
  const receive = vi.fn()
  await api.rcaEvents(27, receive)
  expect(receive).toHaveBeenCalledWith({ type: 'progress', content: { run: approval.rca.run } })
  expect(fetch.mock.calls.map(([url, init]) => [init.method, url])).toEqual([
    ['GET', '/api/v1/incidents/27/report'], ['POST', '/api/v1/incidents/27/approve'],
    ['GET', '/api/v1/rca/27'], ['GET', '/api/v1/rca/27/evidence?category_6m=%EB%B0%A9%EB%B2%95'], ['GET', '/api/v1/rca/27/events'],
  ])
})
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
