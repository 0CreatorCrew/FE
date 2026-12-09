import { expect, it, vi } from 'vitest'
import { incidentRouteIdentity, serverIncidentBack, serverIncidentDashboard } from './incidentReportNavigation'
import { createRouteGuard } from './routeGuard'
import { ROLE } from './role'
import { parseQuery, stringifyQuery } from 'vue-router'
import { incidentReportRows, readIncidentPage } from './incidentReports'
import { readIncidentQuery, incidentRouteQuery, incidentOpened } from './incidentQuery'
import { createIncidentReportApi } from './incidentReportApi'
import { canEditServerIncident } from './incidentReportData'
import { incidentResponse } from '../tools/fixtures/incidentReport'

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

it.each([false, true])('공정·QA의 실제 발생보고서 왕복은 복수 필터·페이지·펼침·초점 정보를 보존한다: %s', async qa => {
  const query = readIncidentQuery({ q: 'INC-SERVER', display_status: ['완료', 'RCA 진행 중'],
    incident_type: ['수율 이상', '수율 일탈'], product_code: ['0017', '13'], pending_only: true, sort: 'batch', order: 'asc', limit: 7, offset: 14 })
  const context = incidentRouteQuery(query, ['incident:27', 'incident:51'])
  const page = readIncidentPage({ total: 73, limit: 7, offset: 14, items: [{ incident_id: 27, incident_no: report.docNo,
    incident_type: '수율 일탈', incident_type_label: '수율 일탈', product_code: report.code, product_name: '제품', batch_no: report.batch,
    order_id: 9001, step_no: 3, process_name: '타정', status: '완료', display_status: '완료', updated_at: '2026-12-08T15:00:00+09:00', pending: false,
    assignee: { role: '품질 담당자', person_id: 42, person_name: null },
    documents: [{ kind: 'incident', title: '발생 보고서', document_no: report.docNo, status_label: '확인 완료', available: true }] }] })
  const target = incidentReportRows(page, context, 42, qa)[0].documents[0].action.to
  expect(target.path).toBe(`${qa ? '/qa' : ''}/reports/incidents/27/incident`)
  const reportRoute = { params: { incidentId: '27' }, query: {}, meta: { qa } }
  const history = target.state, identity = incidentRouteIdentity(reportRoute, history, 42)
  const get = vi.fn().mockResolvedValue(incidentResponse({ status: '완료', can_edit: false, can_approve: false, approved_at: '2026-12-08T15:00:00+09:00' }))
  const actual = await createIncidentReportApi({ get }, () => qa ? ROLE.QUALITY : ROLE.PROCESS).read(identity)
  expect(get).toHaveBeenCalledExactlyOnceWith('/incidents/27/report', undefined, undefined)
  expect(canEditServerIncident(actual, qa ? ROLE.QUALITY : ROLE.PROCESS)).toBe(false)
  const back = serverIncidentBack(actual, reportRoute, history, 42).to
  const serialized = parseQuery(stringifyQuery(back.query))
  expect(readIncidentQuery(serialized)).toEqual(query)
  expect([...incidentOpened(serialized)]).toEqual(['incident:27', 'incident:51'])
  expect(back.state).toEqual({ reportQueryListFocus: { personId: 42, incidentId: 27 } })
  expect(back.query.display_status).not.toBe(context.display_status)
  expect(serverIncidentBack(actual, reportRoute, history, 77).to).toEqual({ path: qa ? '/qa/reports' : '/reports' })
  expect(serverIncidentBack(actual, { ...reportRoute, meta: { qa: !qa } }, history, 42).to).toEqual({ path: qa ? '/reports' : '/qa/reports' })
})

it('목록 복귀는 라우터 문자열·문자열 배열만 복사하며 처리 필요 false와 이전 업무 status를 보존한다', () => {
  const query = { status: ['발생보고서 작성 중', '발생보고서 확인 중'], pending_only: 'false', offset: '40', opened: ['incident:27'], invalid: { owner: 7 }, mixed: ['17', 13] }
  const history = { reportQueryTarget: { ...reference, returnTo: { path: '/reports', query } } }
  const back = serverIncidentBack(report, route, history, 42).to
  expect(back.query).toEqual({ status: query.status, pending_only: 'false', offset: '40', opened: ['incident:27'] })
  back.query.status.push('완료')
  expect(query.status).toEqual(['발생보고서 작성 중', '발생보고서 확인 중'])
})
