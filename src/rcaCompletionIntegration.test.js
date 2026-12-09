import { afterEach, expect, it, vi } from 'vitest'
import { rcaApprovalFixture, rcaApprovalCapaFixture } from '../tools/fixtures/rcaApproval'
import { rcaReportFixture } from '../tools/fixtures/rcaReport'
import { rawCompletion, closedRaw, completion } from '../tools/fixtures/completionWrite'
import { readRcaReport, canApproveRcaReport, rcaReportPatch } from './rcaReportData'
import { reportFieldPolicy, policyRowReview, FIELD_REVIEW } from './reportFieldPolicy'
import { requireCompletionPatch } from './completionWriteData'
import { completionReportPresentation } from './completionReportPresentation'

const qa = { ready: true, actor: 'quality', personId: 8 }
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules() })
async function publicApi() {
  vi.stubEnv('VITE_AUTH_MODE', 'real'); vi.stubEnv('VITE_RCA_REPORT_API', 'real')
  vi.stubEnv('VITE_API_REAL', 'capaReport,approveCapaReport,completionReport,saveCompletionReport,approveCompletionReport')
  const storage = new Map()
  vi.stubGlobal('sessionStorage', { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) })
  const { api } = await import('./api'), { auth } = await import('./auth'), { role } = await import('./role')
  auth.user = { personId: 8, role: 'quality' }; auth.status = 'ready'; role.value = 'quality'
  return { api, storage }
}
it('RCA 승인·최종 CAPA 승인·완료보고서 저장/종결은 각 공개 API와 HTTP 경로를 유지한다', async () => {
  const { api } = await publicApi(), responses = [rcaApprovalFixture(), rcaApprovalFixture(2, 'CAPA 보고서 작성 중'), rcaApprovalCapaFixture(29), rawCompletion(), closedRaw()]
  const fetch = vi.fn(async () => new Response(JSON.stringify(responses.shift()))); vi.stubGlobal('fetch', fetch)
  const report = await api.serverRcaReport({ incidentId: 2 }); await api.approveServerRcaReport(report)
  await api.approveCapaReport(29); await api.saveCompletionReport(29, { qa_review_comment: 'fixture QA 의견' }); await api.approveCompletionReport(29)
  expect(fetch.mock.calls.map(([url, request]) => [url, request.method])).toEqual([
    ['/api/v1/rca/2/report', 'GET'], ['/api/v1/rca/2/report/approve', 'POST'], ['/api/v1/capa/29/report/approve', 'POST'],
    ['/api/v1/completion/29', 'PATCH'], ['/api/v1/completion/29/approve', 'POST'],
  ])
  for (const [, request] of fetch.mock.calls.filter(([, request]) => request.method === 'POST')) expect(request.body).toBeUndefined()
  expect(JSON.parse(fetch.mock.calls[3][1].body)).toEqual({ qa_review_comment: 'fixture QA 의견' })
  expect(fetch.mock.calls.every(([, request]) => request.credentials === 'include')).toBe(true)
})
it('실제 RCA의 독립 승인권한과 완료보고서 QA5절 정책은 서로 적용되지 않는다', () => {
  const rca = readRcaReport(rcaApprovalFixture(), { incidentId: 2 }), completionReport = completion().report
  expect(rca.serverRcaReport.can_edit).toBe(false); expect(canApproveRcaReport(rca, qa)).toBe(true)
  expect(reportFieldPolicy(rca, 'quality', 'rca').rows.size).toBe(0)
  const policy = reportFieldPolicy(completionReport, 'quality', 'completion')
  expect([...policy.rows.keys()]).toEqual([JSON.stringify([5, '최종 처분 상태']), JSON.stringify([5, 'QA 최종 검토 의견'])])
  expect(policy.serverRca).toBeUndefined(); expect(reportFieldPolicy(completionReport, 'process', 'completion').rows.size).toBe(0)
  expect(policyRowReview(completionReport.sections[0].rows[0], 1, policy, '')).toBe(FIELD_REVIEW.FILLED)
  const sections = completionReportPresentation(completionReport)
  expect(sections[3].rows.some(row => row.k === '최종 처분 상태')).toBe(false)
  expect(sections[4].rows.map(row => row.k)).toEqual(['최종 처분 상태', 'QA 검토 의견 및 종결 승인'])
})
it('서로 다른 보고서의 쓰기 키를 payload에 섞지 않고 잠긴 원본을 보존한다', () => {
  const rca = readRcaReport(rcaReportFixture(), { incidentId: 2 }), before = structuredClone(rca)
  const edited = structuredClone(rca); edited.qa_review_comment = '완료보고서 전용 입력'
  expect(() => rcaReportPatch(rca, edited, { ready: true, actor: 'process', personId: 7 })).toThrow()
  expect(() => requireCompletionPatch({ observed_problem: 'RCA 전용 입력' })).toThrow()
  expect(() => requireCompletionPatch({ final_disposition: '재가공', qa_review_comment: 'QA 의견', actual_yield_pct: 99 })).toThrow()
  expect(rca).toEqual(before)
})
it('공개 API의 기본 평가 prefix와 완료보고서 prefix·계정별 입력을 분리한다', async () => {
  const { api, storage } = await publicApi(), fetch = vi.fn(); vi.stubGlobal('fetch', fetch)
  api.keepCapaEvaluationInput(8, 29, { draft: 'evaluation' }); api.keepCompletionInput(8, 29, { draft: 'completion' }); api.keepCompletionInput(9, 29, { draft: 'other owner' })
  expect(api.capaEvaluationInput(8, 29)).toEqual({ draft: 'evaluation' })
  expect(api.completionInput(8, 29)).toEqual({ draft: 'completion' }); expect(api.completionInput(9, 29)).toEqual({ draft: 'other owner' })
  expect([...storage.keys()].sort()).toEqual(['yield-user:8:yield-capa-evaluation-input:29', 'yield-user:8:yield-completion-input:29', 'yield-user:9:yield-completion-input:29'])
  api.keepCompletionInput(8, 29, null)
  expect(api.capaEvaluationInput(8, 29)).toEqual({ draft: 'evaluation' }); expect(api.completionInput(9, 29)).toEqual({ draft: 'other owner' })
  expect(fetch).not.toHaveBeenCalled()
})
