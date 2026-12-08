import { expect, it } from 'vitest'
import { qaReportDocumentTarget, qaReportListRows } from './qaReportListPresentation'
import { reportBackLink } from './qaReportNavigation'
import { capaReportTarget } from './qaCapaReport'
import { reportListDocumentColumns } from './reportListUi'
import { completionReportTarget } from './qaCompletionReport'

function group() {
  return { id: 'submission-row', code: 13, batch: 851, type: '수율 일탈', status: 'CAPA 진행 중', owner: null, updatedAt: null,
    identity: { code: 13, batch: 851, docNo: 'RCA-851', submission: 'submitted-851' }, documents: [] }
}
it('공통 행으로 바꿔도 제출 건 식별자와 기록 없음 정책 및 원자료를 유지한다', () => {
  const source = group(), before = structuredClone(source), row = qaReportListRows([source], {})[0]
  expect(row).toMatchObject({ id: source.id, values: { owner: '기록 없음', updatedAt: '기록 없음', batch: 851, code: 'Code 13' } })
  expect(source).toEqual(before)
})
it('작성 대기·이어쓰기·완료·보관본·열람 불가 동작을 페이지가 제공한 자료로만 구성한다', () => {
  const source = group()
  source.documents = [
    { id: 'waiting', label: 'CAPA 보고서', status: '작성 대기', current: true, completed: false, exists: false, to: '/qa/current' },
    { id: 'draft', label: 'CAPA 보고서', status: '작성 중', current: true, completed: false, exists: true, to: '/qa/draft' },
    { id: 'done', label: '완료보고서', status: '작성 완료', current: true, completed: true, exists: true, to: '/qa/completed' },
    { id: 'old', label: 'CAPA 보고서 (보관본)', status: '작성 중', current: false, completed: false, exists: true, to: '/qa/old' },
    { id: 'unavailable', label: '발생보고서', status: '기록 없음' },
  ]
  const docs = qaReportListRows([source], {})[0].documents
  expect(docs.map(doc => doc.action?.label)).toEqual(['CAPA 보고서 작성하기', 'CAPA 보고서 이어쓰기', '완료보고서 보기', 'CAPA 보고서 (보관본) 보기', undefined])
  expect(docs.at(-1).action).toBeNull()
  expect(qaReportDocumentTarget(source.documents.at(-1), source, {})).toBeNull()
})
it('공통 링크에도 실행·결과·평가·완료 CAPA 버전과 목록 복귀 query를 유지한다', () => {
  const source = group(), query = { search: '851', summary: 'completionPending', filters: '{"progress":["일탈 완료 진행 중"]}', sort: 'batch', direction: 'asc', opened: '["submission-row"]' }
  const record = { identity: source.identity, runId: 'old-run', actionResult: { id: 'result-1' }, evaluation: { revision: 2 } }
  const capa = capaReportTarget(record), completion = completionReportTarget({ source: record, revision: 3 })
  source.documents = [{ id: 'capa', label: 'CAPA 보고서 (보관본)', to: capa }, { id: 'completion', label: '완료보고서', to: completion }]
  const before = structuredClone({ source, query }), rows = qaReportListRows([source], query)
  for (const [index, path] of [capa.path, completion.path].entries()) {
    const to = rows[0].documents[index].action.to
    expect(to.path).toBe(path)
    expect(to.query).toMatchObject({ code: '13', batch: '851', submission: 'submitted-851', capaRcaDoc: 'RCA-851' })
    expect(reportBackLink(source.identity, 'complete', to.state, null)).toEqual({ label: '보고서 관리', to: { path: '/qa/reports', query, state: { qaReportListFocus: { ...source.identity, code: '13', batch: '851' } } } })
    expect(to.state).not.toHaveProperty('processReportOrigin')
  }
  expect({ source, query }).toEqual(before)
})

it('목록 진행 상태만 새 이름으로 표시하고 개별 문서 상태와 원자료는 유지한다', () => {
  const source = group(); source.status = '완료보고서 작성 중'
  source.documents = [{ id: 'draft', kind: 'completion', label: '완료보고서', exists: true, status: '완료보고서 작성 중' }]
  const before = structuredClone(source), row = qaReportListRows([source], {})[0]
  expect(row.values.status).toBe('완료 보고서 검토 중')
  expect(row.documents[0].status).toBe('작성 중')
  expect(source).toEqual(before)
})

it.each([
  ['RCA 검토 대기', 'RCA 보고서 검토 중'], ['일탈 완료 진행 중', '완료 보고서 검토 중'], ['일탈 완료', '완료'],
  ['RCA 보완 요청', 'RCA 보완 요청'], ['보관된 제출 건', '보관된 제출 건'],
])('QA 진행 상태 %s는 공통 표시명 %s를 사용하고 원래 상태·문서·처리 필요는 유지한다', (status, label) => {
  const source = { ...group(), status, pending: true, documents: [{ id: 'incident', status: '공정 엔지니어 검토 중' }] }, before = structuredClone(source)
  const row = qaReportListRows([source], {})[0]
  expect(row.values.status).toBe(label)
  expect(row.documents[0].status).toBeNull()
  expect(source).toEqual(before)
})

it('QA 문서도 공통 열을 채우며 최근 변경일에는 해당 문서의 시각만 사용한다', () => {
  const source = { ...group(), updatedAt: new Date(2024, 0, 1).getTime(), documents: [
    { id: 'saved', kind: 'capa', label: 'CAPA 보고서', exists: true, updatedAt: new Date(2021, 0, 22, 4, 12).getTime() },
    { id: 'other', kind: 'completion', label: '완료보고서', exists: true, completed: true, updatedAt: new Date(2021, 0, 23, 5, 13).getTime() },
    { id: 'no-date', kind: 'rca', label: 'RCA 보고서', exists: true },
  ] }, before = structuredClone(source)
  const documents = qaReportListRows([source], {})[0].documents
  expect(documents.map(doc => doc.changed)).toEqual(['2021.01.22 04:12', '2021.01.23 05:13', '기록 없음'])
  expect(documents.map(doc => doc.kindLabel)).toEqual(source.documents.map(doc => doc.label))
  for (const column of reportListDocumentColumns()) expect(documents.every(doc => column.key in doc)).toBe(true)
  expect(source).toEqual(before)
})
