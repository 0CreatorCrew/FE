import { expect, it } from 'vitest'
import { reportList } from './data/reports'
import { processReportFilterOptions } from './processReportList'
import { qaReportFilterOptions, qaReportGroups, filterQaReports } from './qaReports'
import { emptyQaReportFilters } from './qaReportListState'

const labels = ['발생 보고서 검토 중', 'RCA 진행 중', 'RCA 보고서 검토 중', '보완 필요', '수정 중', '재검토 중', 'CAPA 진행 중', 'CAPA 보고서 검토 중', '완료 보고서 검토 중', '완료']

it('조회 건이 없어도 두 역할에 같은 순서의 상태 10개와 사건 유형·제품 기준정보를 제공한다', () => {
  const process = processReportFilterOptions(reportList.products), qa = qaReportFilterOptions(reportList.products)
  expect(process.map(item => item.label)).toEqual(['사건 유형', '제품', '상태'])
  expect(qa.map(item => item.label)).toEqual(process.map(item => item.label))
  expect(qa[0].values.map(item => item.label)).toEqual(['수율 일탈', '이상 추세'])
  expect(qa[0]).toEqual(process[0])
  expect(qa[1].values.map(item => item.label)).toEqual(['Code 13', 'Code 17', 'Code 23'])
  expect(qa[1].values.map(item => `Code ${item.value}`)).toEqual(process[1].values.map(item => item.value))
  expect(qa[2].values.map(item => item.label)).toEqual(labels)
  expect(qa[2].values).toEqual(process[2].values)
  expect(qaReportGroups([], [], [])).toEqual([])
  for (const option of qa[2].values) expect(filterQaReports([], { ...emptyQaReportFilters(), progress: [option.value] })).toEqual([])
})
it('자료가 없는 제품·사건 유형·진행 상태를 선택하면 다른 조건으로 대체하지 않고 0건을 반환한다', () => {
  const groups = [{ id: 'one', code: 13, batch: 851, type: '수율 일탈', status: 'CAPA 진행 중', documents: [], pending: true }]
  for (const filter of [{ code: ['17'] }, { type: ['이상 추세'] }, { progress: ['RCA 진행 중'] }]) {
    expect(filterQaReports(groups, { ...emptyQaReportFilters(), ...filter })).toEqual([])
  }
  expect(filterQaReports(groups, emptyQaReportFilters())).toEqual(groups)
  expect(qaReportFilterOptions(reportList.products)[2].values.map(item => item.label)).toEqual(labels)
})
it('제품 선택지 순서·범위는 전달받은 기준정보를 따르고 결과나 임의 선택값을 보충하지 않는다', () => {
  const products = [23, 13], before = [...products]
  expect(qaReportFilterOptions(products)[1].values.map(item => item.value)).toEqual(['23', '13'])
  expect(qaReportFilterOptions([])[1].values).toEqual([])
  expect(qaReportFilterOptions([])[2].values.map(item => item.label)).toEqual(labels)
  expect(products).toEqual(before)
})
