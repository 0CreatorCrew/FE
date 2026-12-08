import { expect, it } from 'vitest'
import { reactive } from 'vue'
import { processRcaReportTarget, processRcaAnalysisTarget, processRcaBackLink, processRcaSelection, createProcessRcaFocus } from './processRcaNavigation'

const report = { code: 13, batch: 851, docNo: 'RCA-2021-0122-851' }
const identity = { code: '13', batch: '851', docNo: report.docNo }
const query = { code: '13', batch: '851', month: '2021-01', from: '2021-01-01', to: '2021-01-22', span: '3', cause: 'R1', analysis: 'saved-run' }
const data = { products: { 13: { runs: [{ batches: [{ no: 851, state: 'done' }, { no: 852, state: 'running' }] }] }, 17: { runs: [{ batches: [{ no: 851, state: 'done' }] }] } } }
it('공정 보고서 복귀는 같은 제품·배치·문서를 전달하고 QA 대시보드로 보내지 않는다', () => {
  const back = processRcaBackLink(report, { query: {} })
  expect(back.label).toBe('수율 대시보드')
  expect(back.to).toEqual({ path: '/monitoring', query: { code: '13', batch: '851' }, state: { processRcaFocus: identity } })
  expect(processRcaSelection(data, back.to, back.to.state)).toMatchObject({ identity, path: '/monitoring' })
  expect(processRcaSelection(data, { ...back.to, path: '/qa/monitoring' }, back.to.state)).toBeNull()
})
it('대시보드·분석·보고서 연속 이동에서 과거 이력·기간·원인·선택을 보존하고 복제 가능한 값만 전달한다', () => {
  const target = processRcaReportTarget(reactive(report), reactive({ path: '/monitoring/history', query: { ...query, ignored: { private: true } } }))
  const analysis = processRcaAnalysisTarget(report, target.state)
  const reopened = processRcaReportTarget(report, null, analysis.state)
  const back = processRcaBackLink(report, reopened, reopened.state)
  expect(back.to.path).toBe('/monitoring/history')
  expect(back.to.query).toEqual(query)
  expect(analysis.state).toEqual(target.state)
  expect(structuredClone(target)).toEqual(target)
  expect(structuredClone(back)).toEqual(back)
  expect(processRcaSelection(data, back.to, back.to.state)).toMatchObject({ month: '2021-01', period: { from: query.from, to: query.to, span: 3 }, path: '/monitoring/history' })
})
it('직접 진입도 실제 연속 생산에 맞는 탭을 선택하고 완료된 과거 연속 생산을 펼칠 수 있다', () => {
  const past = structuredClone(data); past.products[13].runs[0].batches[1].state = 'done'
  const back = processRcaBackLink(report, { query: {} })
  expect(processRcaSelection(past, back.to, back.to.state)).toMatchObject({ path: '/monitoring/history', identity })
  expect(processRcaSelection(null, back.to, back.to.state)).toBeNull()
})
it('외부·QA 복귀 주소와 다른 제품·문서의 출처는 재사용하지 않는다', () => {
  for (const path of ['https://example.com', '//example.com', '/qa/monitoring', '/reports']) {
    const back = processRcaBackLink(report, { query: { returnTo: 'https://example.com' } }, { processReportOrigin: { path, query, identity } })
    expect(back.to.path).toBe('/monitoring')
    expect(back.to.query).toEqual({ code: '13', batch: '851' })
  }
  const state = processRcaReportTarget(report, { path: '/monitoring/history', query }).state
  expect(processRcaBackLink({ ...report, code: 17 }, { query: {} }, state).to.path).toBe('/monitoring')
  expect(processRcaBackLink({ ...report, docNo: 'other' }, { query: {} }, state).to.path).toBe('/monitoring')
})
it('RCA 데이터·DOM·사건이 준비되기 전에는 포커스를 소비하지 않고 중복·늦은 응답을 무시한다', () => {
  const focus = createProcessRcaFocus(), state = { processRcaFocus: identity, position: 2 }, selection = { code: '13', batch: 851 }
  expect(focus.blocksBatchScroll(state, selection)).toBe(true)
  expect(focus.consume(state, selection, identity, false)).toBeNull()
  for (const field of ['code', 'batch', 'docNo']) expect(focus.consume(state, selection, { ...identity, [field]: 'other' }, true)).toBeNull()
  expect(focus.consume(state, { code: '17', batch: 851 }, identity, true)).toBeNull()
  const consumed = focus.consume(state, selection, identity, true)
  expect(consumed).toEqual({ position: 2 })
  expect(state.processRcaFocus).toEqual(identity)
  expect(focus.consume(consumed, selection, identity, true)).toBeNull()
  expect(focus.blocksBatchScroll(consumed, selection)).toBe(true)
  expect(focus.blocksBatchScroll(consumed, { code: '13', batch: 850 })).toBe(false)
  focus.reset()
  expect(focus.blocksBatchScroll(consumed, selection)).toBe(false)
})
it('자료 없음·다른 사건·미완료 배치·잘못된 기간으로 임의 선택하지 않는다', () => {
  const state = { processRcaFocus: identity }, route = { path: '/monitoring', query: { ...query, month: 'invalid', from: 'bad' } }
  expect(processRcaSelection(data, route, state)).toMatchObject({ month: '', period: null })
  expect(processRcaSelection(data, { ...route, query: { ...query, code: '17' } }, state)).toBeNull()
  expect(processRcaSelection(data, { ...route, query: { code: '13', batch: '852' } }, { processRcaFocus: { ...identity, batch: '852' } })).toBeNull()
})
