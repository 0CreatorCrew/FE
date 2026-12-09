import { afterEach, expect, it, vi } from 'vitest'
import { rcaApprovalFixture } from '../tools/fixtures/rcaApproval'
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules() })
async function setup(mode = 'real') {
  vi.stubEnv('VITE_RCA_REPORT_API', mode); vi.stubEnv('VITE_AUTH_MODE', 'real')
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {} })
  const { api } = await import('./api'), { auth } = await import('./auth'), { role } = await import('./role')
  auth.user = { personId: 8, role: 'quality' }; auth.status = 'ready'; role.value = 'quality'
  return { api, auth, role }
}
it('실제 HTTP 계층의 본문 없는 approve·쿠키·요청 번호를 사용하며 mock 승인·CAPA 시작을 호출하지 않는다', async () => {
  const { api } = await setup(), fetch = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify(rcaApprovalFixture())))
    .mockResolvedValueOnce(new Response(JSON.stringify(rcaApprovalFixture(2, 'CAPA 보고서 작성 중'))))
  vi.stubGlobal('fetch', fetch)
  const { flow } = await import('./flow'), before = JSON.stringify(flow), signal = new AbortController().signal
  const report = await api.serverRcaReport({ incidentId: 2 }, { signal }); await api.approveServerRcaReport(report, { signal })
  expect(fetch.mock.calls.map(([url, init]) => [url, init.method, init.credentials])).toEqual([
    ['/api/v1/rca/2/report', 'GET', 'include'], ['/api/v1/rca/2/report/approve', 'POST', 'include']])
  const request = fetch.mock.calls[1][1]; expect(request.body).toBeUndefined(); expect(request.headers['Content-Type']).toBeUndefined(); expect(request.headers['X-Request-ID']).toBeTruthy()
  expect(JSON.stringify(flow)).toBe(before)
})
it('서버 인증 역할과 화면 역할이 다르면 승인 요청을 전송하지 않는다', async () => {
  const { api, auth } = await setup(); auth.user.role = 'process'; const fetch = vi.fn(); vi.stubGlobal('fetch', fetch)
  const { readRcaReport } = await import('./rcaReportData'), report = readRcaReport(rcaApprovalFixture(), { incidentId: 2 })
  await expect(api.approveServerRcaReport(report)).rejects.toThrow('권한'); expect(fetch).not.toHaveBeenCalled()
})
it('모드가 real이 아니면 실제 승인·mock 승인으로 대체하지 않는다', async () => {
  const { api } = await setup('mock'), fetch = vi.fn(); vi.stubGlobal('fetch', fetch)
  await expect(api.approveServerRcaReport({ incidentId: 2 })).rejects.toBeDefined(); expect(fetch).not.toHaveBeenCalled()
})
it('성공 상태여도 응답 JSON을 읽을 수 없으면 승인 성공으로 전달하지 않는다', async () => {
  const { api } = await setup(), fetch = vi.fn().mockResolvedValue(new Response('not-json', { status: 200 })); vi.stubGlobal('fetch', fetch)
  const { readRcaReport } = await import('./rcaReportData'), report = readRcaReport(rcaApprovalFixture(), { incidentId: 2 })
  await expect(api.approveServerRcaReport(report)).rejects.toMatchObject({ status: 200 }); expect(fetch).toHaveBeenCalledTimes(1)
})
