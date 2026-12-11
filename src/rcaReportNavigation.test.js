import { afterEach, expect, it, vi } from 'vitest'
import { rcaReportRouteIdentity, serverRcaReportBack } from './rcaReportNavigation'
import { readRcaReport } from './rcaReportData'
import { rcaReportFixture } from '../tools/fixtures/rcaReport'
import { reportRowPresentation } from './reportRowPresentation'
const route = (qa = false) => ({ path: `${qa ? '/qa' : ''}/reports/incidents/2/rca`, params: { incidentId: '2', kind: 'rca' }, query: {}, meta: { qa } })
const history = () => ({ reportQueryTarget: { personId: 7, incidentId: 2, kind: 'rca', documentNo: 'RCA-fixture-2', incidentNo: 'INC-fixture-2', productCode: '013', batchNo: '00851',
  returnTo: { path: '/reports', query: { search: '717', offset: '20', sort: 'updated_at', opened: '2' } } } })
afterEach(() => { vi.unstubAllEnvs(); vi.resetModules() })
it('목록 진입·필터·페이지·복귀는 서버 사건 ID와 문서 참조를 보존한다', () => {
  const identity = rcaReportRouteIdentity(route(), history(), 7), report = readRcaReport(rcaReportFixture(), identity)
  expect(identity).toMatchObject({ incidentId: 2, code: '013', batch: '00851', docNo: 'RCA-fixture-2', incidentNo: 'INC-fixture-2' })
  expect(serverRcaReportBack(report, route(), history(), 7)).toMatchObject({ to: { path: '/reports', query: { offset: '20' }, state: { reportQueryListFocus: { personId: 7, incidentId: 2 } } } })
})
it('직접 URL·새로고침은 query나 history 없이 실제 GET 식별자로 열린다', () => {
  expect(rcaReportRouteIdentity(route(), {}, 7)).toMatchObject({ incidentId: 2 })
  expect(serverRcaReportBack(null, route(true), {}, 8)).toEqual({ label: '보고서 관리', to: { path: '/qa/reports' } })
})
it.each([h => { h.reportQueryTarget.personId = 8 }, h => { h.reportQueryTarget.incidentId = 1 }, h => { h.reportQueryTarget.kind = 'capa' }])('계정·사건·문서 종류가 다른 history 참조는 거부한다', attack => {
  const h = history(); attack(h); expect(() => rcaReportRouteIdentity(route(), h, 7)).toThrow('진입 정보')
})
it('query가 서버와 목록 문서번호를 덮어쓰지 않는다', () => {
  const r = route(); r.query.docNo = '다른 문서'; expect(() => rcaReportRouteIdentity(r, history(), 7)).toThrow('식별자')
})
it('결과의 실제 incident/RCA/batch/문서번호로만 연결하고 제공되지 않은 Code를 만들지 않는다', async () => {
  vi.stubEnv('VITE_RCA_REPORT_API', 'real')
  const { serverRcaReportTarget } = await import('./rcaReportNavigation')
  const result = { incident_id: 2, rca_id: 22, rca_no: 'RCA-fixture-2', batch: '00851', focus: {} }, source = { path: '/rca/incidents/2', query: { tab: 'method' } }
  const target = serverRcaReportTarget(result, false, 7, source)
  expect(target).toMatchObject({ path: '/reports/incidents/2/rca', query: { batch: '00851', rcaId: '22', docNo: 'RCA-fixture-2' } })
  expect(target.query).not.toHaveProperty('code')
  const identity = rcaReportRouteIdentity({ ...route(), query: target.query }, target.state, 7), report = readRcaReport(rcaReportFixture(), identity)
  expect(serverRcaReportBack(report, route(), target.state, 7).to).toEqual(source)
  expect(serverRcaReportTarget(null, false, 7, source)).toBeNull()
  target.state.rcaReportOrigin.personId = 8
  expect(() => rcaReportRouteIdentity(route(), target.state, 7)).toThrow('복귀 정보')
})
it('real 보고서만 기존 목록의 RCA available 문서 링크를 연다', async () => {
  vi.stubEnv('VITE_RCA_REPORT_API', 'real')
  const { incidentReportRows } = await import('./incidentReports')
  const row = { incidentId: 2, incidentNo: 'INC-fixture-2', batchNo: '00851', productCode: '013', assignee: {}, updatedAt: '2026-12-09T13:00:00',
    documents: [{ kind: 'rca', title: 'RCA 보고서', available: true, documentNo: 'RCA-fixture-2' }, { kind: 'capa', title: 'CAPA 보고서', available: true, documentNo: 'CAPA-fixture-2' }, { kind: 'completion', title: '완료 보고서', available: true, documentNo: 'CR-fixture-2' }] }
  const docs = incidentReportRows({ items: [row] }, { offset: '20' }, 8, true)[0].documents
  expect(docs[0].action.to.path).toBe('/qa/reports/incidents/2/rca'); expect(docs[1].action).toBeNull(); expect(docs[2].action).toBeNull()
  const unissued = { ...row, documents: row.documents.map((doc, index) => index ? { ...doc, documentNo: null } : doc) }
  expect(incidentReportRows({ items: [unissued] }, {}, 8, true)[0].documents.map(doc => doc.number)).toEqual(['RCA-fixture-2'])
  vi.stubEnv('VITE_RCA_REPORT_API', 'mock'); vi.resetModules()
  const { incidentReportRows: mockRows } = await import('./incidentReports')
  expect(mockRows({ items: [row] }, {}, 7)[0].documents[0].action).toBeNull()
})
it('공식 5Why 요약은 R1 원인 내용으로 임의 연결하지 않고 기존 mock 묶음은 유지한다', () => {
  const report = readRcaReport(rcaReportFixture(), { incidentId: 2 })
  expect(reportRowPresentation(report, report.sections[4], 'rca')[0]).toMatchObject({ grouped: false, causeId: null })
  const mock = { sections: [{ no: 4, rows: [{ k: 'R1 근본원인', v: '원문' }] }, { no: 5, rows: [{ k: 'Why 1', v: '원문' }] }] }
  expect(reportRowPresentation(mock, mock.sections[1], 'rca')[0]).toMatchObject({ grouped: true, causeId: 'R1' })
})

it('대시보드 직접 진입과 분석 경유 진입 모두 같은 배치 RCA 영역으로 복귀한다', async () => {
  vi.stubEnv('VITE_RCA_REPORT_API', 'real')
  const { yieldRcaTargets } = await import('./yieldDocumentTargets')
  const { serverRcaReportTarget, serverRcaReportBack } = await import('./rcaReportNavigation')
  const result = { incident_id: 2, rca_id: 22, rca_no: 'RCA-fixture-2', batch: '00851', focus: { product_code: '013' } }
  const dashboard = { path: '/monitoring/history', query: { code: '013', batch: '00851', from: '2026-09-11', to: '2026-12-11', span: 'custom' } }
  const card = { code: '013', no: '00851', result }
  const direct = yieldRcaTargets(card, dashboard, false, 7)
  const via = serverRcaReportTarget(result, false, 7, { path: '/rca/incidents/2', query: dashboard.query }, direct.analysis.state)
  const report = { incidentId: 2, code: '013', batch: '00851', rcaId: 22, docNo: 'RCA-fixture-2' }
  for (const target of [direct.report, via]) {
    expect(serverRcaReportBack(report, route(), target.state, 7)).toEqual({ label: '수율 대시보드', to: { ...dashboard,
      state: { processApprovalRcaFocus: { incidentId: 2, code: '013', batch: '00851' } } } })
    expect(serverRcaReportBack(report, route(), target.state, 8).label).toBe('보고서 관리')
  }
})
