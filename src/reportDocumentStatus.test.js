import { expect, it } from 'vitest'
import { reportDocumentStatus, incidentDocumentCompleted } from './reportDocumentStatus'
import { qaReportGroups, QA_REPORT_KIND, qaReportSummary } from './qaReports'
import { qaReportListRows } from './qaReportListPresentation'
import { processReportGroups, processReportListRows } from './processReportList'
import { qaSubmissions, legacyQaSubmissions, legacyR1QaSubmissions } from './data/qaSubmissions'
import { QA_REVIEW } from './reviews'

it.each(Object.values(QA_REVIEW))('RCA 제출본은 QA 상태 %s와 별개로 작성 완료이며 업무 계산·원문은 그대로다', status => {
  const request = { ...structuredClone(qaSubmissions[0]), review: { status } }, source = structuredClone(request)
  const groups = qaReportGroups([request], [], []), before = structuredClone(groups), cards = qaReportSummary(groups)
  const rows = qaReportListRows(groups, {})
  expect(rows[0].documents.find(doc => doc.id === groups[0].documents.find(doc => doc.kind === QA_REPORT_KIND.RCA).id).status).toBe('작성 완료')
  expect(qaReportSummary(groups)).toEqual(cards)
  expect(groups).toEqual(before); expect(request).toEqual(source)
})
it('임시저장·작성 완료·보관본은 작성 근거로 표시하고 미생성·권한만 있는 자료·권한은 완료 근거로 쓰지 않고 유효한 구형 제출 관계를 판정한다', () => {
  expect(reportDocumentStatus({ exists: true, editing: true })).toBe('작성 중')
  expect(reportDocumentStatus({ exists: true, completed: true })).toBe('작성 완료')
  expect(reportDocumentStatus({ exists: true, submitted: true, review: 'changes-requested' })).toBe('작성 완료')
  expect(reportDocumentStatus({ exists: false, completed: true, editing: true })).toBeNull()
  expect(reportDocumentStatus({ readOnly: true, status: '공정 엔지니어 검토 중' })).toBeNull()
  const request = structuredClone(qaSubmissions[0]); request.review = { status: QA_REVIEW.PENDING }
  const group = qaReportGroups([request], [], [])[0]
  expect(qaReportListRows([group], {})[0].documents.find(doc => doc.id.endsWith('/incident')).status).toBe('작성 완료')
})
it('CAPA·완료보고서는 실제 저장·완료 자료만 두 상태로 표시하고 다른 문서 기록은 보존한다', () => {
  const request = structuredClone(qaSubmissions[0]); request.review = { status: QA_REVIEW.PENDING }
  const group = qaReportGroups([request], [], [])[0]
  group.documents = ['capa', 'completion'].flatMap(kind => [
    { id: kind + '-new', kind, exists: false, status: '작성 대기' },
    { id: kind + '-draft', kind, exists: true, completed: false, current: false, status: '기존 작성 중' },
    { id: kind + '-done', kind, exists: true, completed: true, current: false, status: '기존 완료 상태' },
  ])
  const before = structuredClone(group), rows = qaReportListRows([group], {})
  expect(rows[0].documents.map(doc => doc.status)).toEqual([null, '작성 중', '작성 완료', null, '작성 중', '작성 완료'])
  expect(group).toEqual(before)
})
it('공정도 같은 표시 함수를 쓰고 제출 링크·완료 상태와 분석 중 미생성을 구분한다', () => {
  const source = [
    { id: 'INC', kind: '발생', code: 13, batch: 851, status: '완료' },
    { id: 'RCA', kind: 'RCA', code: 13, batch: 851, status: 'RCA 보고서 검토 중', to: '/reports/851/rca', qaTo: '/qa/submitted' },
    { id: 'INC-2', kind: '발생', code: 17, batch: 852, status: '발생보고서 확인 중', to: '/reports/852' },
    { id: 'RCA-2', kind: 'RCA', code: 17, batch: 852, status: 'RCA 진행 중' },
  ].map(doc => ({ ...doc, changed: '', type: '수율 일탈' }))
  const before = structuredClone(source), groups = processReportGroups(source)
  expect(processReportListRows(groups).flatMap(row => row.documents.map(doc => doc.status))).toEqual(['작성 완료', '작성 완료', '작성 중', null])
  expect(source).toEqual(before)
})

it.each([['PDF', qaSubmissions], ['구형', legacyQaSubmissions], ['구형 R1', legacyR1QaSubmissions]])('%s 제출본은 승인 메타데이터가 없어도 같은 발생보고서의 작성 종료를 표시한다', (_name, submissions) => {
  const request = structuredClone(submissions[0]); request.review = { status: QA_REVIEW.PENDING }
  delete request.incident.incidentApproved; delete request.incident.incidentRevision
  const identity = { ...request.report, submission: request.id }, before = structuredClone(request)
  const completed = incidentDocumentCompleted(request.incident, request, identity)
  expect(completed).toBe(true)
  for (const actor of ['process', 'quality']) expect(reportDocumentStatus({ exists: true, completed, actor, editing: false })).toBe('작성 완료')
  const groups = qaReportGroups([request], [], []), cards = qaReportSummary(groups), originalGroups = structuredClone(groups)
  expect(qaReportListRows(groups, {})[0].documents.find(doc => doc.id.endsWith('/incident')).status).toBe('작성 완료')
  expect(qaReportSummary(groups)).toEqual(cards)
  expect(groups[0]).toMatchObject({ rcaPending: true, pending: true })
  expect(groups).toEqual(originalGroups); expect(request).toEqual(before)
})
it('제품·배치·RCA 문서·제출 건과 발생보고서 원본이 일치하는 관계만 인정한다', () => {
  const request = structuredClone(legacyQaSubmissions[0]), incident = request.incident
  const identity = { ...request.report, submission: request.id }, before = structuredClone(request)
  for (const key of ['code', 'batch', 'docNo', 'submission']) {
    expect(incidentDocumentCompleted(incident, request, { ...identity, [key]: 'other' })).toBe(false)
  }
  for (const key of ['code', 'batch', 'docNo']) expect(incidentDocumentCompleted({ ...incident, [key]: 'other' }, request, identity)).toBe(false)
  expect(incidentDocumentCompleted(incident, { ...request, incident: null }, identity)).toBe(false)
  expect(incidentDocumentCompleted(incident, { ...request, id: '' }, identity)).toBe(false)
  expect(incidentDocumentCompleted(incident, { ...request, source: 'working-copy' }, identity)).toBe(false)
  expect(incidentDocumentCompleted(incident, { ...request, report: { ...request.report, sections: [] } }, identity)).toBe(false)
  expect(request).toEqual(before)
})
it('보관된 선행 문서와 같은 번호인 새 작업본·다른 revision·수정 본문은 완료로 오인하지 않는다', () => {
  const request = structuredClone(legacyQaSubmissions[0]), identity = { ...request.report, submission: request.id }
  const edited = structuredClone(request.incident); edited.sections[0].rows[0].v = '새 작업본의 수정 내용'
  const revision = { ...request.incident, incidentRevision: 2 }
  const unapproved = { ...request.incident, incidentApproved: false }
  for (const draft of [edited, revision, unapproved]) {
    expect(incidentDocumentCompleted(draft, request, identity)).toBe(false)
    expect(reportDocumentStatus({ editing: true, completed: incidentDocumentCompleted(draft, request, identity) })).toBe('작성 중')
  }
  expect(incidentDocumentCompleted({ ...request.incident, sections: [] }, request, identity)).toBe(false)
  expect(incidentDocumentCompleted({ ...request.incident, incidentApproved: true })).toBe(true)
  expect(reportDocumentStatus({ approved: true, editing: false, actor: 'other' })).toBe('작성 완료')
  expect(reportDocumentStatus({ exists: false, approved: true })).toBeNull()
})

it('공정 목록의 명시적 발생보고서 승인은 열람 링크·현재 역할과 무관한 작성 완료 근거다', () => {
  const groups = processReportGroups([{ id: 'INC-approved', kind: '발생', code: 13, batch: 851, type: '수율 일탈', status: '발생보고서 확인 중', incidentApproved: true, owner: '다른 역할', changed: '' }])
  expect(processReportListRows(groups)[0].documents[0].status).toBe('작성 완료')
  expect(groups[0].status).toBe('발생보고서 확인 중')
})
