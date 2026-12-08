import { expect, it } from 'vitest'
import { qaSubmissions } from './data/qaSubmissions'
import { planForRequest } from './data/qaCapa'
import { prepareCapaResult, capaEvaluationDraft } from './data/qaCapaResults'
import { capaReportDraft } from './data/qaCapaReport'
import { capaIdentity, CAPA_STATE } from './qaCapa'
import { QA_REVIEW } from './reviews'
import { EVALUATION_STATE } from './qaCapaEvaluation'
import { capaReportSource, applyCapaReportEdits } from './qaCapaReport'
import { ROLE } from './role'
import { FIELD_REVIEW, reportFieldPolicy, policyCellReview, policyRowReview, fieldReviewScope, canEditReportField, confirmTableField } from './reportFieldPolicy'
import { confirmReportRow, editReportRow } from './reportReview'
import { reportRowPresentation, reportRowTables, reportTableReviewMarks } from './reportRowPresentation'
import { capaLinkedTablePresentation, capaTableRowStates, capaEvidenceTable } from './capaReportPresentation'
import { capaReportLayout, capaContentBlocks, capaItemReview } from './capaReportLayout'

function fixture() {
  const request = structuredClone(qaSubmissions[0])
  request.review = { status: QA_REVIEW.APPROVED, comment: '승인 원문' }
  const record = { identity: capaIdentity(request), runId: 'capa-row-test', attempt: 1, status: CAPA_STATE.ACTIVE,
    plan: structuredClone(planForRequest(request)), decision: { status: QA_REVIEW.APPROVED },
    source: { report: request.report, analysis: request.analysis, review: request.review } }
  record.actionResult = prepareCapaResult(record).result
  record.evaluation = { ...capaEvaluationDraft(record), status: EVALUATION_STATE.COMPLETED, decision: 'effective', opinion: '최종 평가 의견', revision: 1, planSignature: JSON.stringify(record.plan) }
  const source = capaReportSource(record, request.incident)
  return { source, report: capaReportDraft(source) }
}
const row = (causeId, k, v) => ({ causeId, k: `${causeId} ${k}`, v, kind: 'record' })
const filled = FIELD_REVIEW.FILLED, needed = FIELD_REVIEW.NEEDED

it('CAPA 조치 내용 한 항목 안에서만 원인별 즉시조치·CA·PA를 병합한다', () => {
  const { report } = fixture(), before = structuredClone(report), section = capaReportLayout(report)[0]
  expect(section.items).toHaveLength(13)
  expect(section.items.map(item => item.label).filter(label => label === '조치 내용')).toHaveLength(1)
  const action = section.items.find(item => item.label === '조치 내용'), blocks = capaContentBlocks(action.entries)
  expect(blocks).toHaveLength(1)
  expect(blocks[0].entries.map(entry => [entry.groupLabel, entry.rowSpan, entry.detailLabel])).toEqual([['R1', 3, '즉시조치'], [null, 0, 'CA 조치 계획'], [null, 0, 'PA 조치 계획']])
  expect(report).toEqual(before)
})
it('내용 셀의 복수 원인은 실제 행 수로 각각 병합하고 서로 다른 원인을 가로지르지 않는다', () => {
  const section = { no: 2, rows: [row('R7', 'CA 이행 결과', '원문 1'), row('R7', 'PA 이행 결과', '원문 2'), row('R10', 'CA 이행 결과', '다른 원인'), row('R7', '추가 기록', '기존 기록')] }
  const report = { sections: [section] }, before = structuredClone(report), item = capaReportLayout(report)[1].items.find(item => item.label === '진행 상태')
  expect(capaContentBlocks(item.entries)[0].entries.map(entry => [entry.groupLabel, entry.rowSpan])).toEqual([['R7', 2], [null, 0], ['R10', 1], ['R7', 1]])
  expect(report).toEqual(before)
})
it('내용 셀 내부의 확인·수정 이력과 개별 권한을 합치지 않고 최상위 항목에 취합한다', () => {
  const { report, source } = fixture(), original = structuredClone(report), root = report.sections[0].rows.find(item => item.k === 'R1 근본원인')
  const scope = fieldReviewScope(report, ROLE.QUALITY, 'capa'), policy = reportFieldPolicy(report, ROLE.QUALITY, 'capa', source)
  editReportRow(root, '사람이 수정한 원인 전체 본문', true); confirmReportRow(root, scope)
  const items = capaReportLayout(report)[0].items
  expect(capaItemReview(items.find(item => item.label === '연계 원인 / 위험'), report, policy, scope)).toBe(filled)
  expect(capaItemReview(items.find(item => item.label === '조치 내용'), report, policy, scope)).toBe(needed)
  expect(canEditReportField(ROLE.QUALITY, 'capa', false, policyRowReview(root, 1, policy, scope))).toBe(false)
  const action = report.sections[0].rows.find(item => item.k === 'R1 CA 조치 계획')
  expect(canEditReportField(ROLE.QUALITY, 'capa', false, policyRowReview(action, 1, policy, scope))).toBe(true)
  expect(canEditReportField(ROLE.PROCESS, 'capa', false, needed)).toBe(false)
  expect(canEditReportField(ROLE.QUALITY, 'capa', true, needed)).toBe(false)
  expect(applyCapaReportEdits(original, report, false, source).sections[0].rows.find(item => item.k === root.k)).toMatchObject({ v: root.v, editedFrom: original.sections[0].rows.find(item => item.k === root.k).v })
})
it('CAPA 원인 지표 표만 식별자로 병합하며 공통 변동·유지·증빙 표에는 원인을 추정하지 않는다', () => {
  const { report } = fixture(), before = structuredClone(report)
  const table = report.sections[2].tables.find(item => item.title === 'R1 관련 지표'), display = capaLinkedTablePresentation(report, table)
  expect(display.causeTable).toBe(true)
  expect(display.rowGroups[0]).toEqual({ causeId: 'R1', groupLabel: 'R1', rowSpan: table.rows.length })
  expect(display.rowGroups.slice(1).every(item => !item.groupLabel && item.rowSpan === 0)).toBe(true)
  for (const common of report.sections[1].tables) expect(capaLinkedTablePresentation(report, common)).toEqual({ causeTable: false, rowGroups: undefined })
  expect(capaLinkedTablePresentation(report, { title: 'R2 관련 지표', rows: [['없는 원인']] }).causeTable).toBe(false)
  expect(report).toEqual(before)
})
it('셀별 검토 필요를 행으로 취합하고 모든 셀을 확인한 뒤에만 채움으로 표시한다', () => {
  const { report, source } = fixture(), section = report.sections[2], table = section.tables[0]
  const scope = fieldReviewScope(report, ROLE.QUALITY, 'capa'), policy = reportFieldPolicy(report, ROLE.QUALITY, 'capa', source)
  const states = () => table.rows.map((cells, ri) => cells.map((_, ci) => policyCellReview(report, 3, 0, ri, ci, policy, scope)))
  expect(capaTableRowStates(table, states())).toEqual([needed])
  for (const ci of [0, 1, 2]) confirmTableField(report, { section: 3, table: 0, row: 0, column: ci }, scope)
  expect(capaTableRowStates(table, states())).toEqual([filled])
  table.rows[0][1] = '다른 값'
  expect(capaTableRowStates(table, states())).toEqual([needed])
})
it('빈 값·자료 없음·없는 열람 연결은 채움으로 집계하지 않고 유효한 0과 단위·문서 연결은 보존한다', () => {
  for (const missing of ['', '기록 없음', null, { documentId: '' }]) {
    const table = { rows: [['항목', missing]] }
    expect(capaTableRowStates(table, [[filled, filled]])).toEqual([needed])
  }
  const table = { rows: [['증빙', 'R1 CA', 'Batch 852', '0 정', { documentId: 'records', section: 2 }]] }, before = structuredClone(table)
  expect(capaTableRowStates(table, [[filled, filled, filled, filled, filled]])).toEqual([filled])
  expect(capaTableRowStates(table, [[filled]])).toEqual([needed])
  expect(table).toEqual(before)
})
it('CAPA 값·증빙 버튼의 중복 아이콘은 숨기고 자료명 옆에 행당 하나만 표시한다', () => {
  const rows = [['수율', '93.8 %', '98.3 %', '+4.5 %p'], ['기록', 'R1 CA', 'Batch 852', '기존 본문', { documentId: 'records' }]]
  const cells = rows.map(items => items.map(() => filled)), rowStates = [needed, filled]
  const result = reportTableReviewMarks(rows, rowStates, cells, true)
  expect(result.map(items => items.filter(Boolean))).toEqual([[needed], [filled]])
  expect(result.map(items => items.slice(1).every(value => value === undefined))).toEqual([true, true])
  expect(reportTableReviewMarks(rows, rowStates, cells)).toEqual(cells)
  expect(reportTableReviewMarks(rows, undefined, undefined, true).flat().every(value => value === undefined)).toBe(true)
})
it('검토 상태와 읽기 전용 정책은 표시용 그룹 계산으로 바뀌지 않는다', () => {
  const { report } = fixture(), before = structuredClone(report)
  for (const section of report.sections) {
    capaReportLayout(report)
    for (const table of section.tables ?? []) capaLinkedTablePresentation(report, table)
  }
  expect(report).toEqual(before)
  expect(reportRowTables(reportRowPresentation(report, report.sections[0], 'incident')).every(table => !table.grouped)).toBe(true)
})

it('CAPA 증빙은 자료명·기록 내용·열람만 표시하고 원본 조치·배치·연결은 보존한다', () => {
  const { report } = fixture(), evidence = report.sections[1].tables.find(table => table.actionColumn >= 0), before = structuredClone(report)
  const display = capaEvidenceTable(evidence)
  expect(display.sourceColumns).toEqual([0, 3, 4])
  expect(display.table.columns).toEqual(['자료명', '확인 가능한 기록 내용', '열람'])
  expect(display.table.rows).toEqual(evidence.rows.map(row => [row[0], row[3], row[4]]))
  expect(display.table.rows[0][2]).toBe(evidence.rows[0][4])
  expect(display.table.actionColumn).toBe(2)
  expect(display.table.evidenceTable).toBe(true)
  expect(report).toEqual(before)
})
it('표시 열의 입력 위치·셀 권한·강조를 원래 저장 열에 연결한다', () => {
  const table = { columns: ['자료명', '관련 조치', '대상 배치', '확인 가능한 기록 내용', '열람'], actionColumn: 4, highlightColumn: 3,
    rows: [['사용자 자료명', 'R2 PA', 'Batch 901', '사용자가 수정한 기록 내용', { documentId: 'records', section: 2 }]],
    cellEditable: [[false, true, false, true, false]], cellStates: [[filled, needed, filled, needed, filled]] }, before = structuredClone(table)
  const display = capaEvidenceTable(table)
  expect(display.table.cellEditable).toEqual([[false, true, false]])
  expect(display.table.cellStates).toEqual([[filled, needed, filled]])
  expect(display.table.highlightColumn).toBe(1)
  const change = { row: 0, column: display.sourceColumns[1], value: '수정한 증빙 본문' }
  expect(change.column).toBe(3)
  expect(table.rows[0][change.column]).toBe('사용자가 수정한 기록 내용')
  expect(table).toEqual(before)
})
it('비교표와 다른 증빙 형식은 열을 제거하지 않고 이미 세 열인 저장 자료도 유지한다', () => {
  const comparison = { columns: ['항목', '조치 전', '조치 후'], rows: [['수율', '93.8 %', '98.3 %']] }
  expect(capaEvidenceTable(comparison).table).toBe(comparison)
  const projected = { columns: ['자료명', '확인 가능한 기록 내용', '열람'], rows: [], actionColumn: 2 }
  expect(capaEvidenceTable(projected).sourceColumns).toEqual([0, 1, 2])
  expect(capaEvidenceTable(projected).table.columns).toEqual(projected.columns)
})
