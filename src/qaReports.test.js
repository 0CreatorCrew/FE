import { expect, it } from 'vitest'
import { qaReportGroups, qaReportSummary, filterQaReports, sortQaReports, qaReportCounts, qaReportFilterOptions, QA_REPORT_KIND } from './qaReports'
import { qaSubmissions } from './data/qaSubmissions'
import { planForRequest } from './data/qaCapa'
import { prepareCapaResult, capaEvaluationDraft } from './data/qaCapaResults'
import { capaIdentity, CAPA_STATE } from './qaCapa'
import { QA_REVIEW } from './reviews'
import { createReportStartStore, REPORT_START_KIND } from './reportStarts'
import { REPORT_LIST_ICON } from './reportListUi'
import { QA_CASE_LABEL, QA_DOCUMENT_LABEL, emptyQaReportFilters } from './qaReportListState'
import { EVALUATION_STATE } from './qaCapaEvaluation'
import { capaReportKey, capaReportSource, CAPA_REPORT_STATE, CAPA_REPORT_LABEL } from './qaCapaReport'

function data() {
  const request = structuredClone(qaSubmissions[0]); request.review = { status: QA_REVIEW.APPROVED }
  const record = { identity: capaIdentity(request), runId: 'current', attempt: 1, status: CAPA_STATE.ACTIVE,
    plan: structuredClone(planForRequest(request)), decision: { status: QA_REVIEW.APPROVED },
    source: { report: request.report, review: request.review } }
  record.actionResult = prepareCapaResult(record).result
  record.evaluation = { ...capaEvaluationDraft(record), status: EVALUATION_STATE.COMPLETED, opinion: '완료 의견', decision: 'observe', revision: 1, planSignature: JSON.stringify(record.plan) }
  return { request, record, saved: { key: capaReportKey(record), source: capaReportSource(record, request.incident), report: { docNo: 'CAPA-001' }, revision: 1, status: CAPA_REPORT_STATE.DRAFT, updatedAt: 1000 } }
}
const filters = emptyQaReportFilters
it('초기 RCA만 제공하고 완료 평가·저장본으로 보고서 상태와 요약 개수를 계산한다', () => {
  const { request, record, saved } = data(), initial = { ...request, review: { status: QA_REVIEW.PENDING } }
  const before = qaReportGroups([initial], [], [])
  expect(before[0].documents.map(item => item.kind)).toEqual([QA_REPORT_KIND.INCIDENT, QA_REPORT_KIND.RCA])
  expect(qaReportSummary(before).map(card => card.count)).toEqual([1, 0, 0])
  expect(CAPA_REPORT_LABEL.PENDING).toBe('CAPA 보고서 작성 중')
  expect(CAPA_REPORT_LABEL.DRAFT).toBe(CAPA_REPORT_LABEL.PENDING)
  for (const [reports, label, counts] of [[[], CAPA_REPORT_LABEL.PENDING, [0, 1, 0]], [[saved], CAPA_REPORT_LABEL.DRAFT, [0, 1, 0]], [[{ ...saved, status: CAPA_REPORT_STATE.COMPLETED }], CAPA_REPORT_LABEL.COMPLETED, [0, 0, 1]]]) {
    const groups = qaReportGroups([request], [record], reports)
    expect(groups[0].status).toBe(counts[2] ? QA_CASE_LABEL.COMPLETION : QA_CASE_LABEL.CAPA)
    const document = groups[0].documents.find(item => item.current)
    expect(document.status).toBe(reports.length ? label : QA_DOCUMENT_LABEL.CAPA_WAIT)
    expect(qaReportSummary(groups).map(card => card.count)).toEqual([counts[0], counts[1], 0])
    expect(groups[0].documents.find(item => item.current).to.path).toContain('/report/current/')
  }
})
it('이전 실행·다른 제출의 완료본을 현재 작성 상태로 대체하지 않는다', () => {
  const { request, record, saved } = data()
  const old = structuredClone(saved); old.key = 'old'; old.source.runId = 'old'; old.status = CAPA_REPORT_STATE.COMPLETED
  const groups = qaReportGroups([request], [record], [old])
  expect(groups[0].status).toBe(QA_CASE_LABEL.CAPA)
  expect(groups[0].documents.filter(item => item.kind === QA_REPORT_KIND.CAPA)).toHaveLength(2)
  expect(groups[0].documents.find(item => !item.current && item.kind === QA_REPORT_KIND.CAPA).to.path).toContain('/report/old/')
  expect(qaReportSummary(groups)[2].count).toBe(0)
  const other = structuredClone(saved); other.source.identity.submission = 'another'; other.key = capaReportKey(other.source)
  const separated = qaReportGroups([request], [record], [other])
  expect(separated).toHaveLength(2)
  expect(separated[1].documents[0].to.path).toContain('/another/report/')
})
it('제품·진행 상태·처리 필요·문서 검색과 요약 필터는 표시한 건수와 같은 저장 상태를 사용한다', () => {
  const { request, record, saved } = data(), groups = qaReportGroups([request], [record], [saved])
  expect(filterQaReports(groups, { ...filters(), pending: true })).toHaveLength(1)
  expect(filterQaReports(groups, { ...filters(), code: ['17'] })).toHaveLength(0)
  expect(filterQaReports(groups, { ...filters(), progress: [QA_CASE_LABEL.CAPA] })).toHaveLength(1)
  expect(filterQaReports(groups, filters(), 'CAPA-001')).toHaveLength(1)
  expect(filterQaReports(groups, filters(), '', 'capaCompleted')).toHaveLength(1)
  expect(filterQaReports(groups, filters(), '', 'capaPending')).toHaveLength(1)
})

it('요약은 제출 건 기준 3개이며 완료 필터와 보고서 수는 실제 연결 문서를 사용한다', () => {
  const { request, record, saved } = data(), groups = qaReportGroups([request], [record], [saved])
  expect(qaReportSummary(groups).map(card => card.key)).toEqual(['rcaPending', 'capaPending', 'completionPending'])
  expect(qaReportCounts(groups)).toEqual({ submissions: 1, documents: 3 })
  expect(groups[0].owner).toBeNull()
  const completed = qaReportGroups([request], [record], [{ ...saved, status: CAPA_REPORT_STATE.COMPLETED }])
  expect(filterQaReports(completed, { ...filters(), progress: [QA_CASE_LABEL.COMPLETION] })).toHaveLength(1)
})
it('모든 열을 양방향 정렬하며 원래 자료를 변경하지 않는다', () => {
  const rows = [{ id: 'a', type: '가', code: 13, batch: 851, status: '가', owner: null, updatedAt: 10 }, { id: 'b', type: '나', code: 23, batch: 900, status: '나', owner: '기록된 담당자', updatedAt: 20 }]
  const before = JSON.stringify(rows)
  for (const field of ['type', 'code', 'batch', 'status', 'updatedAt']) {
    expect(sortQaReports(rows, field, 'asc').map(row => row.id)).toEqual(['a', 'b'])
    expect(sortQaReports(rows, field, 'desc').map(row => row.id)).toEqual(['b', 'a'])
  }
  for (const direction of ['asc', 'desc']) expect(sortQaReports(rows, 'owner', direction).map(row => row.id)).toEqual(['b', 'a'])
  expect(JSON.stringify(rows)).toBe(before)
})

it('보완 요청·미충족 작성 조건·보관 제출 건에는 QA 보고서 업무를 만들지 않는다', () => {
  const { request, record, saved } = data()
  const changed = { ...request, review: { status: QA_REVIEW.CHANGES }, owner: '원본 작성자' }
  const cases = [qaReportGroups([changed], [record], [saved]), qaReportGroups([request], [], []), qaReportGroups([], [], [saved])]
  for (const groups of cases) {
    expect(groups[0].pending).toBe(false)
    expect(qaReportSummary(groups).map(card => card.count)).toEqual([0, 0, 0])
    expect(groups[0].owner).toBeNull()
  }
  expect(cases[0][0].status).toBe(QA_CASE_LABEL.CHANGES)
  expect(cases[2][0].status).toBe(QA_CASE_LABEL.ARCHIVED)
})
it('미저장 작성 자리와 실제 문서를 구분하고 없는 시각을 만들지 않는다', () => {
  const { request, record } = data(), initial = qaReportGroups([request], [], []), writable = qaReportGroups([request], [record], [])
  expect(initial[0].updatedAt).toBeNull()
  expect(qaReportCounts(writable)).toEqual({ submissions: 1, documents: 2 })
  expect(writable[0].documents).toHaveLength(3)
  expect(writable[0].documents.at(-1)).toMatchObject({ exists: false, status: QA_DOCUMENT_LABEL.CAPA_WAIT })
  expect(initial[0].documents[0].status).toBe(request.incident.status)
  const otherIncident = { ...request, incident: { ...request.incident, batch: 999 } }
  expect(qaReportGroups([otherIncident], [], [])[0].documents.map(doc => doc.kind)).toEqual([QA_REPORT_KIND.RCA])
})
it('같은 배치의 다른 제출 건과 실행·평가 버전은 합치지 않는다', () => {
  const { request, record, saved } = data(), another = structuredClone(request)
  another.id = 'resubmitted'
  const old = structuredClone(saved); old.source.evaluation.revision++; old.key = capaReportKey(old.source)
  const groups = qaReportGroups([request, another], [record], [old])
  expect(qaReportCounts(groups)).toEqual({ submissions: 2, documents: 5 })
  expect(new Set(groups.map(group => group.id)).size).toBe(2)
  expect(groups[0].documents.filter(doc => doc.kind === QA_REPORT_KIND.CAPA && !doc.current)).toHaveLength(1)
  expect(groups[1].capaPending).toBe(false)
})
it('같은 키의 원자료가 달라진 저장본을 현재 작성 업무로 표시하지 않는다', () => {
  const { request, record, saved } = data(), stale = structuredClone(saved)
  stale.source.source.report = { ...stale.source.source.report, title: '기존 승인 원문' }
  const group = qaReportGroups([request], [record], [stale])[0]
  expect(group.capaPending).toBe(false)
  expect(group.documents.at(-1)).toMatchObject({ current: false, exists: true })
})
it('상태는 상위 진행 상태에만 적용하고 제거한 종류·문서 상태 조건은 무시한다', () => {
  const { request, record, saved } = data(), groups = qaReportGroups([request], [record], [saved])
  expect(filterQaReports(groups, { ...filters(), progress: [QA_CASE_LABEL.CAPA] })).toHaveLength(1)
  expect(filterQaReports(groups, { ...filters(), progress: [CAPA_REPORT_LABEL.DRAFT] })).toHaveLength(0)
  const legacy = { ...filters(), kind: [QA_REPORT_KIND.COMPLETION], status: ['존재하지 않는 문서 상태'] }
  expect(filterQaReports(groups, legacy)).toHaveLength(1)
  expect(filterQaReports(groups, { ...legacy, progress: ['RCA 보고서 검토 중'] })).toHaveLength(0)
  expect(groups[0].documents.at(-1).status).toBe(CAPA_REPORT_LABEL.DRAFT)
})
it('조회 행과 무관한 기준정보 선택지를 유지하고 복수 조건·검색·요약을 함께 적용한다', () => {
  const { request, record, saved } = data(), other = structuredClone(request)
  other.id = 'other'; other.report.code = 23; other.report.batch = 900; other.report.type = '다른 유형'
  const groups = qaReportGroups([request, other], [record], [saved]), selected = { ...emptyQaReportFilters(), code: ['13', '17'], type: [request.report.type] }
  const options = qaReportFilterOptions([13, 17, 23])
  expect(options.find(item => item.key === 'code').values.map(item => item.value)).toEqual(['13', '17', '23'])
  expect(options.map(item => [item.key, item.label])).toEqual([['type', '사건 유형'], ['code', '제품'], ['progress', '상태']])
  expect(options.find(item => item.key === 'progress').values.map(item => item.value)).toEqual(['발생보고서 확인 중', 'RCA 진행 중', 'RCA 보고서 검토 중', '보완 필요', '수정 중', '재검토 중', 'CAPA 진행 중', 'CAPA 보고서 작성 중', '완료보고서 작성 중', '완료'])
  for (const search of ['13', '851', 'capa-001']) expect(filterQaReports(groups, selected, search, 'capaPending')).toHaveLength(1)
  expect(filterQaReports(groups, selected, '없는 문서')).toHaveLength(0)
  expect(filterQaReports(groups, emptyQaReportFilters())).toHaveLength(2)
  for (const card of qaReportSummary(groups)) expect(filterQaReports(groups, emptyQaReportFilters(), '', card.key)).toHaveLength(card.count)
})
it('빈 값은 양방향 모두 마지막이며 동률은 식별자 순으로 정렬한다', () => {
  const rows = [{ id: 'z', owner: '' }, { id: 'b', owner: '같음' }, { id: 'a', owner: '같음' }, { id: 'n', owner: null }]
  for (const direction of ['asc', 'desc']) expect(sortQaReports(rows, 'owner', direction).map(row => row.id)).toEqual(['a', 'b', 'n', 'z'])
  expect(sortQaReports([{ id: 'bad', updatedAt: NaN }, { id: 'ok', updatedAt: 20 }], 'wrong', 'asc')[0].id).toBe('ok')
})

it('QA 카드 제목·개수·기존 아이콘과 집계 및 선택 조건이 일치한다', () => {
  const { request, record, saved } = data(), pending = { ...request, id: 'pending', review: { status: QA_REVIEW.PENDING } }
  const groups = qaReportGroups([request, pending], [record], [saved]), before = structuredClone(groups)
  const cards = qaReportSummary(groups)
  expect(cards.map(card => card.label)).toEqual(['RCA 보고서 검토', 'CAPA 보고서 작성', '완료보고서 작성'])
  expect(cards.map(card => card.count)).toEqual([1, 1, 0])
  expect(cards.map(card => card.icon)).toEqual([REPORT_LIST_ICON.SEARCH, REPORT_LIST_ICON.DOCUMENT, REPORT_LIST_ICON.DOCUMENT])
  for (const card of cards) {
    const selected = qaReportSummary(groups, card.key)
    expect(selected.filter(item => item.selected).map(item => item.key)).toEqual([card.key])
    expect(filterQaReports(groups, filters(), '', card.key)).toHaveLength(card.count)
  }
  expect(qaReportSummary(groups, '').every(card => !card.selected)).toBe(true)
  expect(filterQaReports(groups, filters(), '', '')).toHaveLength(groups.length)
  expect(groups).toEqual(before)
})

it('QA도 공통 선택지를 적용하되 실제 문서 상태·업무 플래그는 보존한다', () => {
  const { request, record, saved } = data(), original = qaReportGroups([request], [record], [saved])[0]
  const cases = ['발생보고서 작성 중', '발생보고서 확인 중', 'CAPA 보고서 작성 중', '완료보고서 작성 중', QA_CASE_LABEL.RCA].map((status, index) => ({ ...original, id: `case-${index}`, status }))
  const before = structuredClone(cases), options = qaReportFilterOptions([13]).find(option => option.key === 'progress').values
  expect(options).not.toContainEqual({ value: '발생보고서 작성 중', label: '발생보고서 작성 중' })
  expect(options).toContainEqual({ value: '발생보고서 확인 중', label: '발생 보고서 검토 중' })
  expect(options).toContainEqual({ value: 'CAPA 보고서 작성 중', label: 'CAPA 보고서 검토 중' })
  expect(options).toContainEqual({ value: '완료보고서 작성 중', label: '완료 보고서 검토 중' })
  expect(options).toContainEqual({ value: 'RCA 보고서 검토 중', label: 'RCA 보고서 검토 중' })
  for (const progress of [['CAPA 보고서 작성 중'], ['CAPA 보고서 검토 중']]) expect(filterQaReports(cases, { ...filters(), progress }).map(row => row.id)).toEqual(['case-2'])
  expect(filterQaReports(cases, { ...filters(), progress: ['발생보고서 작성 중'] })).toHaveLength(cases.length)
  expect(filterQaReports(cases, { ...filters(), progress: ['발생보고서 확인 중', '완료 보고서 검토 중'] }).map(row => row.id)).toEqual(['case-1', 'case-3'])
  expect(cases).toEqual(before)
})

it('공통 상태 선택값과 과거 QA 상태값은 같은 실제 진행 상태에 매칭하고 보완 요청·보관본을 재분류하지 않는다', () => {
  const { request } = data(), pending = { ...request, review: { status: QA_REVIEW.PENDING } }
  const original = qaReportGroups([pending], [], [])[0]
  const groups = [QA_CASE_LABEL.RCA, QA_CASE_LABEL.CAPA, QA_CASE_LABEL.COMPLETION, QA_CASE_LABEL.DONE, QA_CASE_LABEL.CHANGES, QA_CASE_LABEL.ARCHIVED]
    .map((status, index) => ({ ...original, id: `case-${index}`, status }))
  const before = structuredClone(groups)
  for (const [value, legacy, id] of [
    ['RCA 보고서 검토 중', QA_CASE_LABEL.RCA, 'case-0'], ['CAPA 진행 중', QA_CASE_LABEL.CAPA, 'case-1'],
    ['완료 보고서 검토 중', QA_CASE_LABEL.COMPLETION, 'case-2'], ['완료', QA_CASE_LABEL.DONE, 'case-3'],
  ]) {
    for (const status of [value, legacy]) expect(filterQaReports(groups, { ...filters(), progress: [status] }).map(row => row.id)).toEqual([id])
  }
  expect(filterQaReports(groups, filters())).toHaveLength(6)
  expect(filterQaReports(groups, { ...filters(), progress: ['RCA 보고서 검토 중', '완료'] }).map(row => row.id)).toEqual(['case-0', 'case-3'])
  expect(groups).toEqual(before)
})

it('작성 시작은 저장 revision 없이 실제 현재 문서를 표시하고 카드·업무 상태·다른 버전은 바꾸지 않는다', () => {
  const { request, record, saved } = data(), values = new Map()
  const store = createReportStartStore({ getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }, () => 2000)
  const draft = { key: saved.key, source: saved.source, report: { id: saved.key, docNo: saved.report.docNo }, revision: 0 }
  const before = qaReportGroups([request], [record], [])
  store.begin(REPORT_START_KIND.CAPA, draft)
  const after = qaReportGroups([request], [record], [], [], store.list())
  expect(after[0].documents.find(doc => doc.current)).toMatchObject({ exists: true, savedRevision: 0, startedAt: 2000, updatedAt: null })
  expect(qaReportSummary(after)).toEqual(qaReportSummary(before))
  expect(after[0].status).toBe(before[0].status)
  const other = structuredClone(record); other.runId = 'next-run'; other.evaluation.resultId = 'other'
  expect(qaReportGroups([request], [other], [], [], store.list())[0].documents.some(doc => doc.kind === QA_REPORT_KIND.CAPA && doc.exists)).toBe(false)
  const changed = structuredClone(saved.source); changed.evaluation.opinion = '다른 근거'
  const stale = createReportStartStore({ getItem: () => null, setItem: () => {} }, () => 1000).begin(REPORT_START_KIND.CAPA, { ...draft, source: changed })
  expect(qaReportGroups([request], [record], [], [], [stale])[0].documents.find(doc => doc.current).exists).toBe(false)
})
