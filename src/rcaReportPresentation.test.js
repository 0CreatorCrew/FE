import { expect, it } from 'vitest'
import { rcaDashboardReportPrimary } from './rcaReportPresentation'
it('서버와 mock에서 보고서 승인 후 강조를 해제한다', () => {
  expect(rcaDashboardReportPrimary({ workflow: { stages: [{ id: 'rca', state: 'done' }] } })).toBe(false)
  expect(rcaDashboardReportPrimary({ rcaWorkflow: { approved: true } })).toBe(false)
})
it('분석 완료만으로 보고서 승인을 추정하지 않는다', () => {
  expect(rcaDashboardReportPrimary({ result: {}, workflow: { stages: [{ id: 'rca', state: 'current' }] } })).toBe(true)
  expect(rcaDashboardReportPrimary({ rcaWorkflow: { approved: false } })).toBe(true)
})
