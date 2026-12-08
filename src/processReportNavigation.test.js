import { expect, it } from 'vitest'
import { processReportTarget, processReportBackLink, processReportFromDashboard, processDashboardTarget } from './processReportNavigation'
import { reportEntryState, reportNotificationState, reportBackLink, reportFromDashboard, reportDashboardTarget } from './qaReportNavigation'
const identity = { code: 13, batch: 851, docNo: 'RCA-851' }
const qa = { ...identity, submission: 'sent' }
it.each(['/monitoring', '/monitoring/history'])('공정 %s 출처·기간·단계를 분석 왕복 후에도 보존하고 중복 버튼을 숨긴다', path => {
  const first = processReportTarget(identity, '/reports/851/rca', { path, query: { month: '2021-01', code: '13', from: '2021-01-01', to: '2021-01-22', span: '3', next: 'https://outside' } }, {}, 'rca')
  const analysis = processReportTarget(identity, '/rca/851', { path: '/reports/851/rca', query: first.query }, first.state)
  const report = processReportTarget(identity, '/reports/851/rca', { path: '/rca/851' }, analysis.state)
  expect(processReportFromDashboard(identity, report.state)).toBe(true)
  const back = processReportBackLink(identity, report.state)
  expect(back).toMatchObject({ label: '수율 대시보드', to: { path, query: { code: '13', batch: '851', month: '2021-01', span: '3' }, state: { processRcaFocus: { code: '13', batch: '851', docNo: identity.docNo } } } })
  expect(back.to.query).not.toHaveProperty('next')
})
it('목록·직접 진입·다른 문서 출처는 정확한 문서로 목록에 복귀하고 대시보드 버튼을 표시한다', () => {
  const state = processReportTarget(identity, '/reports/851/rca', { path: '/reports', query: { search: '851', opened: '["case"]' } }).state
  expect(processReportFromDashboard(identity, state)).toBe(false)
  expect(processReportBackLink(identity, state)).toMatchObject({ label: '보고서 관리', to: { path: '/reports', query: { search: '851' }, state: { processReportListFocus: { code: '13', batch: '851', docNo: identity.docNo } } } })
  for (const invalid of [{}, { processReportOrigin: { identity: { ...identity, code: 17 }, path: '/monitoring' } }, { processReportOrigin: { identity: { ...identity, docNo: 'other' }, path: '/monitoring' } }, { processReportOrigin: { identity, path: '//outside' } }]) {
    expect(processReportBackLink(identity, invalid).to.path).toBe('/reports')
    expect(processReportFromDashboard(identity, invalid)).toBe(false)
  }
  expect(processDashboardTarget(identity, 'incident', { filters: 'old', search: 'old' }).query).not.toHaveProperty('filters')
  expect(processDashboardTarget(identity, 'incident')).toMatchObject({ path: '/monitoring', state: { processIncidentFocus: { code: '13', batch: '851', docNo: identity.docNo } } })
})
it.each(['incident', 'rca', 'capa', 'complete'])('QA %s는 대시보드·알림·직접 진입을 구분하고 식별·단계를 유지한다', stage => {
  const dashboard = reportEntryState(qa, { path: '/qa/monitoring/history', query: { month: '2021-01', cause: 'R1' } })
  expect(reportFromDashboard(qa, dashboard)).toBe(true)
  expect(reportBackLink(qa, stage, dashboard).label).toBe('수율 대시보드')
  // 알림을 대시보드 위에서 열어도 현재 route나 이전 origin을 재사용하지 않는다.
  const notification = reportNotificationState(qa)
  for (const state of [notification, {}]) {
    expect(reportFromDashboard(qa, state)).toBe(false)
    expect(reportBackLink(qa, stage, state)).toMatchObject({ label: '보고서 관리', to: { path: '/qa/reports', state: { qaReportListFocus: { docNo: qa.docNo, submission: qa.submission } } } })
  }
  expect(reportDashboardTarget(qa, stage, { filters: 'old', search: 'old' }).query).not.toHaveProperty('search')
  expect(reportDashboardTarget(qa, stage)).toMatchObject({ path: '/qa/monitoring', query: { code: '13', batch: '851', submission: 'sent' }, state: { qaCapaFocusStage: stage } })
})
