import { expect, it } from 'vitest'
import { readYieldSelection, yieldSelectionQuery } from './yieldSelection'
import { reportEntryState, reportBackLink } from './qaReportNavigation'
import { capaBackLink } from './qaDashboard'
import { processRcaBackLink, processRcaReportTarget } from './processRcaNavigation'
const period = { from: '2021-01-01', to: '2021-01-22', span: null }
it.each([0, 3, 6, 12, null])('기간 %s를 query로 저장하고 새 진입 때 복원한다', (span) => {
  const selection = { ...period, span }
  expect(readYieldSelection(yieldSelectionQuery(selection))).toEqual(selection)
})
it('이전 직접 날짜 query·한쪽 범위·잘못된 query를 안전하게 읽는다', () => {
  expect(readYieldSelection({ from: period.from })).toEqual({ from: period.from, to: '', span: null })
  expect(readYieldSelection({ from: ['bad'], to: 'bad', span: 'bad' })).toEqual({ from: '', to: '', span: 3 })
})
it('공정 보고서 왕복은 제품·배치·기간과 공정 경로를 보존한다', () => {
  const report = { code: 13, batch: 851, docNo: 'RCA-851' }
  const query = { code: '13', batch: '851', ...yieldSelectionQuery(period) }
  const target = processRcaReportTarget(report, { path: '/monitoring/history', query })
  const back = processRcaBackLink(report, { query: {} }, target.state)
  expect(back.to.path).toBe('/monitoring/history')
  expect(back.to.query).toMatchObject(query)
  expect(readYieldSelection(back.to.query)).toEqual(period)
})
it('QA 보고서·CAPA 복귀는 제품·배치·기간과 품질 경로를 보존한다', () => {
  const identity = { code: 13, batch: 851, docNo: 'RCA-851', submission: 'sent-851' }
  const query = { code: '13', batch: '851', ...yieldSelectionQuery(period) }
  const state = reportEntryState(identity, { path: '/qa/monitoring/history', query })
  const back = reportBackLink(identity, 'rca', state, {})
  expect(back.to.path).toBe('/qa/monitoring/history')
  expect(back.to.query).toMatchObject(query)
  expect(capaBackLink({ id: identity.submission, report: identity }, {}, state).to.query).toMatchObject(query)
})
