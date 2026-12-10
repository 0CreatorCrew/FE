import { expect, it } from 'vitest'
import { processReportGroups, processReportCards, processReportFilterOptions, filterProcessReports, processReportListRows } from './processReportList'
import { REPORT_LIST_MARKER } from './reportListUi'

const state = () => ({ pending: false, summary: '', filters: { type: [], code: [], status: [] }, search: '', sort: 'changed', direction: -1 })
function documents() {
  return [
    { id: 'RCA-851', batch: 851, code: 13, type: '수율 일탈', kind: 'RCA', kindLabel: 'RCA 보고서', status: 'RCA 보고서 검토 중', owner: '공정', changed: '2021.01.22 04:12', to: '/reports/851/rca', qaTo: '/qa/reports/13/851/RCA-851/sent' },
    { id: 'INC-851', batch: 851, code: 13, type: '수율 일탈', kind: '발생', kindLabel: '발생보고서', status: '완료', owner: '공정', changed: '2021.01.22 04:10', to: '/reports/851' },
    { id: 'INC-850', batch: 850, code: 17, type: '이상 추세', kind: '발생', kindLabel: '발생보고서', status: '완료', owner: '공정', changed: '2021.01.21 12:30' },
    { id: 'RCA-852', batch: 852, code: 23, type: '수율 일탈', kind: 'RCA', kindLabel: 'RCA 보고서', status: 'RCA 보고서 검토 중', owner: '품질', changed: '2021.01.22 04:14', note: '처리 담당자 확인' },
  ]
}
it('기존 배치별 문서 순서·진행 상태·최근 변경일 계산과 원자료를 유지한다', () => {
  const source = documents(), before = structuredClone(source), groups = processReportGroups(source)
  expect(groups.map(group => group.batch)).toEqual([851, 850, 852])
  expect(groups[0].docs.map(doc => doc.kind)).toEqual(['발생', 'RCA'])
  expect(groups[0]).toMatchObject({ code: 13, status: 'RCA 보고서 검토 중', owner: '공정', changed: '2021.01.22 04:12' })
  expect(groups[1].status).toBe('완료')
  expect(source).toEqual(before)
  expect(processReportGroups([])).toEqual([])
})
it('카드와 처리 필요는 기존 공정 담당 범위를 유지하고 QA 업무 계산을 섞지 않는다', () => {
  const groups = processReportGroups(documents())
  expect(processReportCards(groups, '공정', 'rca').map(card => [card.key, card.count, card.selected])).toEqual([['inc', 0, false], ['rca', 1, true]])
  expect(filterProcessReports(groups, { ...state(), pending: true }, '공정').map(group => group.batch)).toEqual([851])
  expect(filterProcessReports(groups, { ...state(), summary: 'rca', filters: { ...state().filters, status: ['RCA 보고서 검토 중'] } }, '공정').map(group => group.batch)).toEqual([851])
  expect(processReportCards(groups, '품질', '').at(-1).count).toBe(1)
})
it('복수 필터·문서번호/배치 검색·결과 없음은 기존 조건을 보존한다', () => {
  const groups = processReportGroups(documents()), filters = { type: ['수율 일탈'], code: ['Code 13', 'Code 17'], status: ['RCA 보고서 검토 중'] }
  for (const search of ['851', 'rca-851', 'INC-851']) expect(filterProcessReports(groups, { ...state(), filters, search }, '공정').map(group => group.batch)).toEqual([851])
  expect(filterProcessReports(groups, { ...state(), search: '없는 문서' }, '공정')).toEqual([])
  expect(filterProcessReports(groups, { ...state(), search: 'Code 13' }, '공정')).toEqual([])
  const options = processReportFilterOptions([13, 17, 23])
  expect(options.find(option => option.key === 'code').values.map(item => item.value)).toEqual(['Code 13', 'Code 17', 'Code 23'])
})
it('모든 정렬 열의 방향과 동률 순서 및 원자료를 유지한다', () => {
  const groups = processReportGroups(documents()), before = structuredClone(groups)
  const expected = {
    type: [[851, 852, 850], [850, 851, 852]], code: [[851, 850, 852], [852, 850, 851]],
    batch: [[850, 851, 852], [852, 851, 850]], status: [[850, 851, 852], [851, 852, 850]],
    owner: [[851, 850, 852], [852, 851, 850]], changed: [[850, 851, 852], [852, 851, 850]],
  }
  for (const [sort, [ascending, descending]] of Object.entries(expected)) {
    expect(filterProcessReports(groups, { ...state(), sort, direction: 1 }, '공정').map(group => group.batch)).toEqual(ascending)
    expect(filterProcessReports(groups, { ...state(), sort, direction: -1 }, '공정').map(group => group.batch)).toEqual(descending)
  }
  expect(filterProcessReports(groups, { ...state(), sort: 'status' }, '공정').filter(group => group.status === groups[0].status).map(group => group.batch)).toEqual([851, 852])
  expect(groups).toEqual(before)
})
it('보조 제출본 링크 없이 기본 공정 열람·기존 안내와 원자료를 유지한다', () => {
  const groups = processReportGroups(documents()), before = structuredClone(groups), rows = processReportListRows(groups)
  expect(rows[0]).toMatchObject({ id: JSON.stringify(['13', '851']), marker: REPORT_LIST_MARKER.DANGER, values: { batch: 851, code: 'Code 13' } })
  expect(rows[0].documents[1]).toMatchObject({ number: 'RCA-851', action: { to: { path: '/reports/851/rca' } } })
  expect(rows[0].documents[1]).not.toHaveProperty('links')
  expect(groups[0].docs[1].qaTo).toBe('/qa/reports/13/851/RCA-851/sent')
  expect(rows[1].documents[0].action).toMatchObject({ to: undefined, message: 'INC-850: 끝난 보고서라 목록에서만 볼 수 있습니다' })
  expect(rows[2].documents[0].action.message).toBe('처리 담당자 확인')
  expect(groups).toEqual(before)
})

it('상태 선택지·상위 행에는 새 표시명을 쓰고 이전 값과 새 이름을 같은 행에 적용한다', () => {
  const source = documents().map(doc => ({ ...doc, status: 'CAPA 보고서 작성 중' })), before = structuredClone(source)
  const groups = processReportGroups(source), options = processReportFilterOptions([13]).find(option => option.key === 'status').values
  expect(options.map(item => item.label)).toEqual(['발생 보고서 검토 중', 'RCA 진행 중', 'RCA 보고서 검토 중', '보완 필요', '수정 중', '재검토 중', 'CAPA 진행 중', 'CAPA 보고서 검토 중', '완료 보고서 검토 중', '완료'])
  expect(options.find(item => item.label === 'CAPA 보고서 검토 중').value).toBe('CAPA 보고서 작성 중')
  for (const status of ['CAPA 보고서 작성 중', 'CAPA 보고서 검토 중']) {
    expect(filterProcessReports(groups, { ...state(), filters: { ...state().filters, status: [status] } }, '공정')).toHaveLength(groups.length)
  }
  expect(processReportListRows(groups).every(row => row.values.status === 'CAPA 보고서 검토 중')).toBe(true)
  expect(source).toEqual(before)
})
it('제거한 작성 중 조건만 선택돼도 원본 배치와 전체 목록을 제외하지 않는다', () => {
  const source = documents(), draft = { ...source[0], id: 'INC-849', batch: 849, kind: '발생', status: '발생보고서 작성 중' }
  const groups = processReportGroups([...source, draft])
  const selected = { ...state(), filters: { ...state().filters, status: ['발생보고서 작성 중'] } }
  expect(filterProcessReports(groups, selected, '공정').map(group => group.batch)).toEqual(filterProcessReports(groups, state(), '공정').map(group => group.batch))
  expect(filterProcessReports(groups, selected, '공정').some(group => group.batch === 849)).toBe(true)
  expect(processReportListRows(groups).find(row => row.values.batch === 849).values.status).toBe('발생보고서 작성 중')
})

it('공정 문서도 같은 문서 상태·변경일 필드와 의미를 유지한다', () => {
  const source = documents(), before = structuredClone(source), rows = processReportListRows(processReportGroups(source))
  for (const row of rows) for (const doc of row.documents) {
    const original = source.find(item => item.id === doc.id && item.code === Number(row.values.code.replace('Code ', '')))
    expect(doc.changed).toBe(({ 'RCA-851':'2021-01-22 04:12', 'INC-851':'2021-01-22 04:10', 'INC-850':'2021-01-21 12:30', 'RCA-852':'2021-01-22 04:14' })[doc.id])
    expect(doc.kindLabel).toBe(original.kindLabel)
    expect(['작성 중', '작성 완료', null]).toContain(doc.status)
  }
  expect(source).toEqual(before)
})

it('보완 초안의 객체형 경로·요청 식별자와 목록 복귀 문맥을 보존하고 이전 제출본으로 잠그지 않는다', () => {
  const context = { search: '851', filters: '{"status":["보완 필요"]}', sort: 'batch', direction: 'asc', opened: '["case"]' }
  const target = { path: '/reports/851/rca', query: { code: '13', docNo: 'RCA-851', revision: 'sent-1' } }
  const source = documents().slice(0, 2).map(doc => doc.kind === 'RCA' ? { ...doc, status: '보완 필요', to: target } : doc)
  const before = structuredClone(source), groups = processReportGroups(source)
  const document = processReportListRows(groups, context)[0].documents[1]
  expect(document.action.to).toEqual({ path: target.path, query: { ...context, ...target.query }, state: {
    processReportOrigin: { path: '/reports', query: context, identity: { code: '13', batch: '851', docNo: 'RCA-851' }, stage: 'rca' },
  } })
  expect(document.status).toBe('작성 중')
  expect(processReportCards(groups, '공정', 'rca')[1].count).toBe(1)
  expect(filterProcessReports(groups, { ...state(), pending: true, filters: { ...state().filters, status: ['보완 필요'] } }, '공정')).toEqual(groups)
  expect(source).toEqual(before)
})
