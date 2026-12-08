import { expect, it } from 'vitest'
import { qaReportGroups, qaReportSummary, filterQaReports, sortQaReports, qaReportCounts, QA_REPORT_KIND } from './qaReports'
import { qaSubmissions } from './data/qaSubmissions'
import { planForRequest } from './data/qaCapa'
import { prepareCapaResult, capaEvaluationDraft } from './data/qaCapaResults'
import { capaIdentity, CAPA_STATE } from './qaCapa'
import { QA_REVIEW } from './reviews'
import { EVALUATION_STATE } from './qaCapaEvaluation'
import { capaReportKey, CAPA_REPORT_STATE, CAPA_REPORT_LABEL } from './qaCapaReport'

function data() {
  const request = structuredClone(qaSubmissions[0]); request.review = { status: QA_REVIEW.APPROVED }
  const record = { identity: capaIdentity(request), runId: 'current', attempt: 1, status: CAPA_STATE.ACTIVE,
    plan: structuredClone(planForRequest(request)), decision: { status: QA_REVIEW.APPROVED },
    source: { report: request.report, review: request.review } }
  record.actionResult = prepareCapaResult(record).result
  record.evaluation = { ...capaEvaluationDraft(record), status: EVALUATION_STATE.COMPLETED, opinion: '완료 의견', decision: 'observe', revision: 1, planSignature: JSON.stringify(record.plan) }
  return { request, record, saved: { key: capaReportKey(record), source: record, report: { docNo: 'CAPA-001' }, revision: 1, status: CAPA_REPORT_STATE.DRAFT, updatedAt: 1000 } }
}
const filters = () => ({ pending: false, type: [], code: [], status: [] })
it('초기 RCA만 제공하고 완료 평가·저장본으로 보고서 상태와 요약 개수를 계산한다', () => {
  const { request, record, saved } = data(), initial = { ...request, review: { status: QA_REVIEW.PENDING } }
  const before = qaReportGroups([initial], [], [])
  expect(before[0].documents.map(item => item.kind)).toEqual([QA_REPORT_KIND.INCIDENT, QA_REPORT_KIND.RCA])
  expect(qaReportSummary(before).map(card => card.count)).toEqual([1, 0, 0])
  expect(CAPA_REPORT_LABEL.PENDING).toBe('CAPA 보고서 작성 중')
  expect(CAPA_REPORT_LABEL.DRAFT).toBe(CAPA_REPORT_LABEL.PENDING)
  for (const [reports, label, counts] of [[[], CAPA_REPORT_LABEL.PENDING, [0, 1, 0]], [[saved], CAPA_REPORT_LABEL.DRAFT, [0, 1, 0]], [[{ ...saved, status: CAPA_REPORT_STATE.COMPLETED }], CAPA_REPORT_LABEL.COMPLETED, [0, 0, 1]]]) {
    const groups = qaReportGroups([request], [record], reports)
    expect(groups[0].status).toBe(label)
    expect(qaReportSummary(groups).map(card => card.count)).toEqual([counts[0], counts[1], 0])
    expect(groups[0].documents.find(item => item.current).to.path).toContain('/report/current/')
  }
})
it('이전 실행·다른 제출의 완료본을 현재 작성 상태로 대체하지 않는다', () => {
  const { request, record, saved } = data()
  const old = structuredClone(saved); old.key = 'old'; old.source.runId = 'old'; old.status = CAPA_REPORT_STATE.COMPLETED
  const groups = qaReportGroups([request], [record], [old])
  expect(groups[0].status).toBe(CAPA_REPORT_LABEL.PENDING)
  expect(groups[0].documents.filter(item => item.kind === QA_REPORT_KIND.CAPA)).toHaveLength(2)
  expect(groups[0].documents.find(item => !item.current && item.kind === QA_REPORT_KIND.CAPA).to.path).toContain('/report/old/')
  expect(qaReportSummary(groups)[2].count).toBe(0)
  const other = structuredClone(saved); other.source.identity.submission = 'another'; other.key = capaReportKey(other.source)
  const separated = qaReportGroups([request], [record], [other])
  expect(separated).toHaveLength(2)
  expect(separated[1].documents[0].to.path).toContain('/another/report/')
})
it('제품·상태·처리 대기·문서 검색과 요약 필터는 표시한 건수와 같은 저장 상태를 사용한다', () => {
  const { request, record, saved } = data(), groups = qaReportGroups([request], [record], [saved])
  expect(filterQaReports(groups, { ...filters(), pending: true })).toHaveLength(1)
  expect(filterQaReports(groups, { ...filters(), code: ['17'] })).toHaveLength(0)
  expect(filterQaReports(groups, { ...filters(), status: [CAPA_REPORT_LABEL.DRAFT] })).toHaveLength(1)
  expect(filterQaReports(groups, filters(), 'CAPA-001')).toHaveLength(1)
  expect(filterQaReports(groups, filters(), '', 'capaCompleted')).toHaveLength(0)
  expect(filterQaReports(groups, filters(), '', 'capaPending')).toHaveLength(1)
})

it('요약은 사건 기준 3개이며 완료 필터와 보고서 수는 실제 연결 문서를 사용한다', () => {
  const { request, record, saved } = data(), groups = qaReportGroups([request], [record], [saved])
  expect(qaReportSummary(groups).map(card => card.key)).toEqual(['rcaPending', 'capaPending', 'completionPending'])
  expect(qaReportCounts(groups)).toEqual({ incidents: 1, documents: 3 })
  expect(groups[0].owner).toBeNull()
  const completed = qaReportGroups([request], [record], [{ ...saved, status: CAPA_REPORT_STATE.COMPLETED }])
  expect(filterQaReports(completed, { ...filters(), status: [CAPA_REPORT_LABEL.COMPLETED] })).toHaveLength(1)
})
it('모든 열을 양방향 정렬하며 원래 자료를 변경하지 않는다', () => {
  const rows = [{ id: 'a', type: '가', code: 13, batch: 851, status: '가', owner: null, updatedAt: 10 }, { id: 'b', type: '나', code: 23, batch: 900, status: '나', owner: '기록된 담당자', updatedAt: 20 }]
  const before = JSON.stringify(rows)
  for (const field of ['type', 'code', 'batch', 'status', 'owner', 'updatedAt']) {
    expect(sortQaReports(rows, field, 'asc').map(row => row.id)).toEqual(['a', 'b'])
    expect(sortQaReports(rows, field, 'desc').map(row => row.id)).toEqual(['b', 'a'])
  }
  expect(JSON.stringify(rows)).toBe(before)
})
