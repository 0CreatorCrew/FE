import { expect, it, vi } from 'vitest'
import { incidentRouteIdentity, serverIncidentBack, serverIncidentDashboard } from './incidentReportNavigation'
import { createRouteGuard } from './routeGuard'
import { ROLE } from './role'

const report = { incidentId: 27, code: '0017', batch: 'LOT-0007', docNo: 'INC-SERVER-27' }
const route = { params: { incidentId: '27' }, query: {}, meta: { qa: false } }
const reference = { personId: 42, incidentId: 27, incidentNo: 'INC-SERVER-27', documentNo: 'INC-SERVER-27', kind: 'incident', productCode: '0017', batchNo: 'LOT-0007',
  returnTo: { path: '/reports', query: { q: '문서', status: '발생보고서 확인 중', limit: '20', offset: '40', opened: '27', sort: 'batch', order: 'asc' } } }
it('목록 브랜치의 사건 경로·식별자·검색·페이지·복귀 상태를 그대로 받는다', () => {
  const history = { reportQueryTarget: reference }
  expect(incidentRouteIdentity(route, history, 42)).toEqual({ incidentId: '27', code: report.code, batch: report.batch, docNo: report.docNo })
  expect(serverIncidentBack(report, route, history, 42)).toEqual({ label: '보고서 관리', to: { path: '/reports', query: reference.returnTo.query, state: { reportQueryListFocus: { personId: 42, incidentId: 27 } } } })
})
it('직접 진입·새로고침은 서버 사건 ID로 재확인하며 배치를 사건으로 대체하지 않는다', () => {
  expect(incidentRouteIdentity(route)).toMatchObject({ incidentId: '27' })
  expect(incidentRouteIdentity({ ...route, params: { batch: '0007' }, query: { code: '0017' } })).toMatchObject({ incidentId: undefined, batch: '0007', code: '0017' })
  expect(() => incidentRouteIdentity({ ...route, params: { incidentId: '../approve' } })).toThrow()
  expect(serverIncidentBack(report, route, {}, 42).to).toEqual({ path: '/reports' })
})
it.each([{ personId: 77 }, { incidentId: 28 }, { kind: 'rca' }])('다른 계정·사건·문서 종류의 진입 정보를 거부한다: %j', changes => {
  expect(() => incidentRouteIdentity(route, { reportQueryTarget: { ...reference, ...changes } }, 42)).toThrow()
})
it('query와 목록 원본의 식별자 불일치를 숨기지 않는다', () => {
  expect(() => incidentRouteIdentity({ ...route, query: { code: '13' } }, { reportQueryTarget: reference }, 42)).toThrow('일치')
})
it('보고서를 아직 받지 못한 잘못된 목록 state에서도 기존 목록으로 복귀한다', () => {
  const broken = { ...reference, incidentId: undefined }
  expect(serverIncidentBack(null, route, { reportQueryTarget: broken }, 42)).toEqual({ label: '보고서 관리', to: { path: '/reports' } })
})
it.each([false, true])('공정·QA의 기존 대시보드 제품·배치·기간 복귀를 보존한다: %s', qa => {
  const path = qa ? '/qa/monitoring/history' : '/monitoring/history', query = { code: report.code, batch: report.batch, span: '6', from: '2020-01-01', to: '2020-12-31' }
  const history = { incidentReportOrigin: { ...report, path, query } }
  expect(serverIncidentBack(report, { ...route, meta: { qa } }, history).to).toMatchObject({ path, query })
  expect(serverIncidentDashboard(report, qa)).toEqual({ path: qa ? '/qa/monitoring' : '/monitoring', query: { code: report.code, batch: report.batch } })
})
it('real 발생보고서만 고정 배치 가드를 통과시키고 다른 mock 보고서 가드는 유지한다', async () => {
  const session = { value: ROLE.PROCESS, version: 1 }, access = vi.fn()
  const guard = createRouteGuard(session, {}, access, true)
  const to = { path: '/reports/717', fullPath: '/reports/717', params: { batch: '717' }, meta: { menu: 'reports', incidentDetail: true } }
  expect(await guard(to)).toBe(true)
  expect(await createRouteGuard(session, {}, access)(to)).toBe('/reports')
  expect(await guard({ ...to, meta: { menu: 'reports' } })).toBe('/reports')
  expect(access).not.toHaveBeenCalled()
})
