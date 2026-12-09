import { afterEach, expect, it, vi } from 'vitest'
import { rcaReportFixture } from '../tools/fixtures/rcaReport'
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules() })
it('실제 API 계층은 쿠키·취소·현재 사용자·PATCH JSON·본문 없는 POST를 지키며 mock 흐름·초안을 건드리지 않는다', async () => {
  vi.stubEnv('VITE_RCA_REPORT_API', 'real'); vi.stubEnv('VITE_AUTH_MODE', 'real'); vi.stubEnv('VITE_API_REAL', '')
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: vi.fn() })
  const original = rcaReportFixture(), submitted = { ...original, status: 'RCA 보고서 검토 중', can_edit: false, can_submit: false }
  const fetch = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(original))).mockResolvedValueOnce(new Response(JSON.stringify(original))).mockResolvedValueOnce(new Response(JSON.stringify(submitted)))
  vi.stubGlobal('fetch', fetch)
  const { api } = await import('./api'), { auth } = await import('./auth'), { role } = await import('./role'), { flow } = await import('./flow'), { drafts } = await import('./drafts')
  auth.user = { personId: 7, role: 'process' }; auth.status = 'ready'; role.value = 'process'
  const beforeFlow = JSON.stringify(flow), beforeDrafts = JSON.stringify(drafts.values), options = { signal: new AbortController().signal }
  const base = await api.serverRcaReport({ incidentId: 2 }, options), report = structuredClone(base); report.sections[1].rows[0].v = '편집 원문'
  await api.saveServerRcaReport({ base, report }, options); await api.submitServerRcaReport(base, options)
  expect(fetch.mock.calls.map(([url, init]) => [url, init.method, init.credentials])).toEqual([
    ['/api/v1/rca/2/report', 'GET', 'include'], ['/api/v1/rca/2/report', 'PATCH', 'include'], ['/api/v1/rca/2/report/submit', 'POST', 'include']])
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ fields: { observed_problem: '편집 원문' } }); expect(fetch.mock.calls[2][1].body).toBeUndefined()
  expect(JSON.stringify(flow)).toBe(beforeFlow); expect(JSON.stringify(drafts.values)).toBe(beforeDrafts)
  auth.user = { personId: 8, role: 'quality' }; role.value = 'quality'
  await expect(api.submitServerRcaReport(base, options)).rejects.toThrow('권한'); expect(fetch).toHaveBeenCalledTimes(3)
})
it('실제 보고서 모드를 끄면 사건 보고서를 batch mock으로 대체하지 않는다', async () => {
  vi.stubEnv('VITE_RCA_REPORT_API', 'mock'); vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {} }); const fetch = vi.fn(); vi.stubGlobal('fetch', fetch)
  const { api } = await import('./api')
  await expect(api.serverRcaReport({ incidentId: 2 })).rejects.toBeDefined(); expect(fetch).not.toHaveBeenCalled()
})
