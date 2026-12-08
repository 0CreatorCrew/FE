import { expect, it } from 'vitest'
import { reactive } from 'vue'
import { qaViewKey, reportEntryState, reportBackLink, reportNavigationState } from './qaReportNavigation'
import { capaReportTarget } from './qaCapaReport'
import { completionReportTarget } from './qaCompletionReport'
import { hasPendingCapaFocus, consumeCapaFocus } from './qaCapa'

const identity = { code: 13, batch: 851, docNo: 'RCA-851', submission: 'sent-851' }
const fallback = { label: '보고서 관리', to: '/qa/reports' }
it('연계 열람의 URL 재인코딩은 같은 화면을 유지하고 사건·실행·버전·보고서 종류 변경은 구분한다', () => {
  const route = { path: '/report/run%3Aresult', matched: [{ path: '/report/:resultId' }], params: { ...identity, resultId: 'run:result', capaRevision: '1' } }
  expect(qaViewKey({ ...route, path: '/report/run:result', query: { capaDocSection: '2' } })).toBe(qaViewKey(route))
  for (const key of Object.keys(route.params)) expect(qaViewKey({ ...route, params: { ...route.params, [key]: 'other' } })).not.toBe(qaViewKey(route))
  expect(qaViewKey({ ...route, matched: [{ path: '/other/:resultId' }] })).not.toBe(qaViewKey(route))
})
it.each(['incident', 'rca', 'capa', 'complete'])('%s 보고서는 대시보드 진입 출처와 사건·단계 포커스를 일반 식별자로 복원한다', stage => {
  const state = reportEntryState(reactive(identity), { path: '/qa/monitoring', query: { month: '2021-01', cause: 'R1', next: 'https://outside.test' } })
  const back = reportBackLink(reactive(identity), stage, reactive(state), fallback, stage === 'complete' ? { key: 'version-key', revision: 2 } : null)
  expect(back.label).toBe('수율 대시보드')
  expect(back.to.query).toMatchObject({ code: '13', batch: '851', submission: identity.submission, month: '2021-01', cause: 'R1' })
  expect(back.to.query).not.toHaveProperty('next')
  expect(structuredClone(back.to.state).qaCapaFocusStage).toBe(stage)
  expect(structuredClone(back.to.state).qaCapaFocus).toMatchObject({ code: '13', batch: '851', docNo: identity.docNo })
  const history = { state: back.to.state, replaceState(next) { this.state = next } }
  const stageFocus = hasPendingCapaFocus(history.state, identity)
  expect(consumeCapaFocus(history, identity, stage, stage === 'complete' ? { key: 'version-key', revision: 2 } : null)).toBe(true)
  expect(stageFocus).toBe(true)
  expect(hasPendingCapaFocus(history.state, identity)).toBe(false)
})
it('보고서 관리의 필터·검색·정렬·펼친 행은 연속 이동과 연계 문서 왕복 후에도 보존한다', () => {
  const query = { search: '851', filters: '{"progress":["일탈 완료 진행 중"]}', sort: 'batch', direction: 'asc', opened: '["case"]' }
  const state = reportEntryState(identity, { path: '/qa/reports', query })
  const source = { identity, runId: 'run', actionResult: { id: 'result' }, evaluation: { revision: 2 } }
  const capa = capaReportTarget(source, {}, state), completion = completionReportTarget({ source, revision: 3 }, {}, capa.state)
  const related = reportNavigationState(identity, completion.state)
  expect(reportBackLink(identity, 'complete', related, fallback)).toEqual({ label: '보고서 관리', to: { path: '/qa/reports', query, state: { qaReportListFocus: { ...identity, code: '13', batch: '851' } } } })
  expect(structuredClone(completion.state)).toEqual(state)
})
it('직접 진입·외부 주소·다른 사건의 복귀 정보는 기본 경로를 유지한다', () => {
  expect(reportBackLink(identity, 'rca', {}, fallback)).toMatchObject({ label: '보고서 관리', to: { path: '/qa/reports', state: { qaReportListFocus: { ...identity, code: '13', batch: '851' } } } })
  for (const path of ['https://outside.test', '//outside.test', '/monitoring', '/qa/reports/other']) {
    expect(reportNavigationState(identity, { qaReportOrigin: { identity, path, query: {} } })).toEqual({})
  }
  expect(reportNavigationState(identity, { qaReportOrigin: { identity: { ...identity, submission: 'other' }, path: '/qa/monitoring' } })).toEqual({})
})
