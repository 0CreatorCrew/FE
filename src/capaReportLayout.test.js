import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { qaSubmissions } from './data/qaSubmissions'
import { planForRequest } from './data/qaCapa'
import { prepareCapaResult, capaEvaluationDraft } from './data/qaCapaResults'
import { capaReportDraft } from './data/qaCapaReport'
import { capaIdentity, CAPA_STATE } from './qaCapa'
import { QA_REVIEW } from './reviews'
import { EVALUATION_STATE } from './qaCapaEvaluation'
import { capaReportSource, createCapaReportStore, applyCapaReportEdits } from './qaCapaReport'
import { FIELD_REVIEW, reportFieldPolicy, policyRowReview, canEditReportField, fieldReviewScope, editTableField, confirmTableField } from './reportFieldPolicy'
import { editReportRow, confirmReportRow } from './reportReview'
import { capaReportLayout, capaItemReview, capaContentBlocks, capaReportRaw, capaReasonRow } from './capaReportLayout'

function fixture() {
  const request = structuredClone(qaSubmissions[0]); request.review = { status: QA_REVIEW.APPROVED, comment: '원문 승인' }
  const record = { identity: capaIdentity(request), runId: 'layout-run', attempt: 1, status: CAPA_STATE.ACTIVE,
    plan: structuredClone(planForRequest(request)), decision: { status: QA_REVIEW.APPROVED }, source: { report: request.report, analysis: request.analysis, review: request.review } }
  record.actionResult = prepareCapaResult(record).result
  record.evaluation = { ...capaEvaluationDraft(record), status: EVALUATION_STATE.COMPLETED, decision: 'insufficient', opinion: '사용자가 저장한 평가 의견', revision: 1, planSignature: JSON.stringify(record.plan) }
  const source = capaReportSource(record, request.incident), report = capaReportDraft(source)
  return { report, source, revision: 0 }
}
const target = (layout, label) => layout.flatMap(section => section.items).find(item => item.label === label)
const entries = layout => layout.flatMap(section => section.items.flatMap(item => item.entries))
const sourceKey = entry => `${entry.kind}:${entry.section}:${entry.index}`

it('최상위 본문은 사용자 확정 순서대로 13/5/9개 항목만 표시한다', () => {
  const { report } = fixture(), layout = capaReportLayout(report)
  expect(layout.map(section => section.name)).toEqual(['CAPA 조치 계획', '실행 추적 및 이행 확인', '유효성 평가 및 종결'])
  expect(layout.map(section => section.items.map(item => item.label))).toEqual([
    ['CAPA 번호', 'CAPA 책임자', '발생 보고서 번호', '조치 ID', '계획 버전', '작성일', 'RCA 번호', '조치 유형', '연계 원인 / 위험', '조치 내용', '적용 범위', '조치 담당자', '완료기한'],
    ['진행 상태', '상태 갱신일', '실제 완료일', '실행 증빙 참조', '비고'],
    ['평가 진행일시', '평가 지표 / 방법', '관찰 범위 / 데이터', '관찰기간 / 주기', '사전 합격기준', '평가 결과 / 증빙', '유효성 판정', '평가일', '판정 근거'],
  ])
  expect(layout.map(section => section.items.length)).toEqual([13, 5, 9])
  expect(layout.flatMap(section => section.items).some(item => ['제품', '사건 배치', 'CA 조치 계획', '동일 유지 조건', '실행 증빙'].includes(item.label))).toBe(false)
})
it('원인·즉시조치·CA/PA 계획·범위를 각각 원본 항목의 내용 셀 안에 연결한다', () => {
  const { report } = fixture(), layout = capaReportLayout(report)
  expect(target(layout, '연계 원인 / 위험').entries.map(entry => entry.key)).toEqual(['R1 근본원인'])
  expect(target(layout, '조치 내용').entries.map(entry => entry.key)).toEqual(['R1 즉시조치', 'R1 CA 조치 계획', 'R1 PA 조치 계획'])
  expect(target(layout, '적용 범위').entries.map(entry => entry.key)).toEqual(['R1 CA 적용 범위', 'R1 PA 적용 범위'])
  expect(target(layout, '조치 ID').entries.map(entry => entry.row.v)).toEqual(['ACT-001', 'ACT-002'])
  expect(target(layout, '진행 상태').entries.map(entry => entry.key)).toContain('R1 PA 이행 결과')
  expect(capaContentBlocks(target(layout, '조치 내용').entries)[0].entries.map(entry => [entry.groupLabel, entry.rowSpan])).toEqual([['R1', 3], [null, 0], [null, 0]])
})
it('동일 유지 조건·비교·증빙 표는 지정된 내용 셀에만 위치하고 원래 표·링크 위치를 참조한다', () => {
  const { report } = fixture(), before = structuredClone(report), layout = capaReportLayout(report)
  expect(target(layout, '관찰 범위 / 데이터').entries.filter(entry => entry.kind === 'table').map(entry => entry.table.title)).toEqual(['동일 유지 조건'])
  expect(target(layout, '평가 결과 / 증빙').entries.filter(entry => entry.kind === 'table').map(entry => entry.table.title)).toEqual(['변동 항목', '타정 수율 비교', 'R1 관련 지표'])
  const evidence = target(layout, '실행 증빙 참조').entries.find(entry => entry.kind === 'table')
  expect(evidence.section).toBe(2)
  expect(evidence.table.rows.map(row => row.at(-1))).toEqual([{ documentId: 'records', section: 2 }, { documentId: 'comparison', section: 1 }])
  for (const entry of entries(layout).filter(entry => entry.kind === 'table')) expect(entry.table).toBe(report.sections.find(section => section.no === entry.section).tables[entry.index])
  expect(report).toEqual(before)
})
it('표시할 본문·수치·사용자 수정은 원래 필드를 참조하고 제품·배치는 헤더에 남긴다', () => {
  const { report } = fixture()
  editReportRow(report.sections[0].rows.find(row => row.k === 'R1 CA 조치 계획'), '사용자가 수정한 긴 CA 문장\n다음 줄 원문', true)
  report.sections[2].tables[0].rows[0][1] = '사용자 비교값과 단위'
  const before = structuredClone(report), layout = capaReportLayout(report), raw = capaReportRaw(report).join('\n'), refs = entries(layout)
  const keys = refs.map(sourceKey)
  expect(new Set(keys).size).toBe(keys.length)
  for (const section of report.sections) for (const [index, row] of section.rows.entries()) {
    if (['평가 의견', '보고서 검토 의견'].includes(row.k)) { expect(refs.some(entry => sourceKey(entry) === `row:${section.no}:${index}`)).toBe(false); continue }
    if (['제품', '사건 배치'].includes(row.k)) { expect(raw).toContain(row.v); continue }
    expect(refs.find(entry => sourceKey(entry) === `row:${section.no}:${index}`)?.row).toBe(row)
    if (row.v) expect(raw).toContain(row.v)
  }
  for (const section of layout) for (const item of section.items) expect(raw.split(`| ${item.label} |`).length - 1).toBe(1)
  expect(raw).toContain('사용자 비교값과 단위')
  expect(raw).toContain('records:2')
  expect(report).toEqual(before)
})
it('미검토 하위 항목은 최상위 항목·목차에 반영하고 수정과 확인·권한을 구분한다', () => {
  const { report, source } = fixture(), rule = reportFieldPolicy(report, 'quality', 'capa', source), scope = fieldReviewScope(report, 'quality', 'capa')
  let action = target(capaReportLayout(report), '조치 내용')
  expect(capaItemReview(action, report, rule, scope)).toBe(FIELD_REVIEW.NEEDED)
  for (const entry of action.entries) {
    expect(canEditReportField('quality', 'capa', false, policyRowReview(entry.row, entry.section, rule, scope))).toBe(true)
    editReportRow(entry.row, entry.row.v + '\n검토하며 수정', true)
  }
  expect(capaItemReview(action, report, rule, scope)).toBe(FIELD_REVIEW.NEEDED)
  for (const entry of action.entries) confirmReportRow(entry.row, scope)
  action = target(capaReportLayout(report), '조치 내용')
  expect(capaItemReview(action, report, rule, scope)).toBe(FIELD_REVIEW.FILLED)
  expect(capaItemReview(action, report, rule, '다른 실행')).toBe(FIELD_REVIEW.NEEDED)
  for (const entry of action.entries) expect(canEditReportField('quality', 'capa', false, policyRowReview(entry.row, entry.section, rule, scope))).toBe(false)
  editReportRow(action.entries[0].row, '', true)
  expect(capaItemReview(action, report, rule, scope)).toBe(FIELD_REVIEW.NEEDED)
})
it('다른 섹션에서 이동한 비교표도 원래 셀 검토·수정·확인 범위를 사용한다', () => {
  const { report, source } = fixture(), rules = reportFieldPolicy(report, 'quality', 'capa', source), scope = fieldReviewScope(report, 'quality', 'capa')
  const item = target(capaReportLayout(report), '평가 결과 / 증빙')
  expect(capaItemReview(item, report, rules, scope)).toBe(FIELD_REVIEW.NEEDED)
  for (const entry of item.entries.filter(entry => entry.kind === 'table')) for (const [ri, row] of entry.table.rows.entries()) for (const [ci] of row.entries()) confirmTableField(report, { section: entry.section, table: entry.index, row: ri, column: ci }, scope)
  expect(capaItemReview(item, report, rules, scope)).toBe(FIELD_REVIEW.FILLED)
  const table = item.entries.find(entry => entry.kind === 'table' && entry.section === 3)
  editTableField(report, { section: table.section, table: table.index, row: 0, column: 1, value: '' })
  expect(capaItemReview(item, report, rules, scope)).toBe(FIELD_REVIEW.NEEDED)
})
it('재분류는 저장하지 않고 기존 임시저장·완료·완료본 보호와 개별 잠금을 유지한다', () => {
  const draft = fixture(), bytes = new Map(), storage = { getItem: key => bytes.get(key) ?? null, setItem: (key, value) => bytes.set(key, value), removeItem: key => bytes.delete(key) }
  const store = createCapaReportStore(storage, () => 1000), input = { report: structuredClone(draft.report), revision: 0 }
  editReportRow(input.report.sections[0].rows.find(row => row.k === 'R1 CA 조치 계획'), '보존할 수정 본문', true)
  const saved = store.save(draft, input), before = new Map(bytes)
  capaReportLayout(saved.report); capaReportRaw(saved.report)
  expect(bytes).toEqual(before)
  const loaded = store.get(draft.source)
  expect(loaded.report).toEqual(saved.report)
  const completed = store.complete(draft, { report: loaded.report, revision: loaded.revision }), frozen = new Map(bytes)
  capaReportLayout(completed.report)
  expect(() => store.save(draft, { report: loaded.report, revision: completed.revision })).toThrow('이미 작성 완료')
  expect(bytes).toEqual(frozen)
  const forged = structuredClone(draft.report); forged.sections[0].rows.find(row => row.k === 'CAPA 번호').v = '무단 변경'
  expect(() => applyCapaReportEdits(draft.report, forged, false, draft.source)).toThrow('잠긴')
})
it('CAPA 전용 2열 표는 편집기의 항목·원인 행 검토 표시와 세로 병합을 유지한다', () => {
  const editor = readFileSync(new URL('./components/ReportEditor.vue', import.meta.url), 'utf8'), body = readFileSync(new URL('./components/CapaReportBody.vue', import.meta.url), 'utf8')
  expect(editor).toContain('<CapaReportBody v-if="reviewType === \'capa\'"')
  expect(editor).toContain('@edit-row="editCapaRow"')
  expect(editor).toContain('if (reviewType.value === \'capa\') return capaReportRaw(')
  expect(body.match(/<ReportReviewMark\b/g)).toHaveLength(3)
  expect(editor).toContain(':items="capaSection?.items ?? []"')
  expect(body).toContain('rowReviewOnly: true')
  expect(body).toContain(':rowspan="entry.rowSpan"')
})

it('판정 근거는 기존 근거 필드 하나만 표시하고 다른 목적의 서로 다른 의견을 합치지 않는다', () => {
  const { report } = fixture(), rows = report.sections[2].rows
  const reason = rows.find(row => row.k === '평가 근거 요약')
  editReportRow(reason, '사람이 작성한 실제 CA·PA 판정 근거\n다음 근거 문장', true)
  rows.find(row => row.k === '평가 의견').v = '완료 평가에서 작성한 별도 의견'
  rows.find(row => row.k === '보고서 검토 의견').v = '과거 보고서에 작성한 서로 다른 검토 의견'
  const before = structuredClone(report), item = target(capaReportLayout(report), '판정 근거'), raw = capaReportRaw(report).join('\n')
  expect(item.entries).toHaveLength(1)
  expect(item.entries[0]).toMatchObject({ section: 3, key: '평가 근거 요약', label: '판정 근거' })
  expect(item.entries[0].row).toBe(reason)
  expect(capaReasonRow(report)).toBe(reason)
  expect(capaContentBlocks(item.entries)).toHaveLength(1)
  expect(raw).toContain(reason.v)
  for (const old of ['판정 근거 (원본 사례)', '완료 평가에서 작성한 별도 의견', '과거 보고서에 작성한 서로 다른 검토 의견', '| 평가 의견 |', '| 보고서 검토 의견 |']) expect(raw).not.toContain(old)
  expect(report).toEqual(before)
})
it('판정 근거가 없거나 비어 있어도 다른 의견·PDF 예시를 대신 채우지 않는다', () => {
  const { report, source } = fixture(), rows = report.sections[2].rows, reason = capaReasonRow(report)
  const rule = reportFieldPolicy(report, 'quality', 'capa', source), scope = fieldReviewScope(report, 'quality', 'capa')
  reason.v = ''
  const item = target(capaReportLayout(report), '판정 근거')
  expect(item.entries).toHaveLength(1)
  expect(item.entries[0].row.v).toBe('')
  expect(capaItemReview(item, report, rule, scope)).toBe(FIELD_REVIEW.NEEDED)
  rows.splice(rows.indexOf(reason), 1)
  expect(target(capaReportLayout(report), '판정 근거').entries).toEqual([])
  expect(capaReasonRow(report)).toBeUndefined()
  expect(rows.find(row => row.k === '평가 의견').v).toBe('사용자가 저장한 평가 의견')
})
it('실제 판정 근거와 과거 의견의 저장·복원·완료본·사건 격리를 각각 보존한다', () => {
  const draft = fixture(), values = new Map(), storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) }
  draft.report.sections[2].rows.find(row => row.k === '평가 의견').v = '기존 평가에 저장한 독립 의견'
  draft.report.sections[2].rows.find(row => row.k === '보고서 검토 의견').v = '기존 보고서에 저장한 별도 의견'
  const store = createCapaReportStore(storage, () => 1000), input = { report: structuredClone(draft.report), revision: 0 }
  const reason = capaReasonRow(input.report), opinions = input.report.sections[2].rows.filter(row => ['평가 의견', '보고서 검토 의견'].includes(row.k))
  editReportRow(reason, '사용자가 근거만 수정한 최종 본문', true)
  const saved = store.save(draft, input), before = new Map(values), restored = store.get(draft.source)
  expect(capaReasonRow(restored.report).v).toBe(reason.v)
  expect(restored.report.sections[2].rows.filter(row => ['평가 의견', '보고서 검토 의견'].includes(row.k))).toEqual(opinions)
  capaReportRaw(restored.report); capaReportLayout(restored.report)
  expect(values).toEqual(before)
  const rule = reportFieldPolicy(restored.report, 'quality', 'capa', draft.source), scope = fieldReviewScope(restored.report, 'quality', 'capa')
  expect(canEditReportField('quality', 'capa', false, policyRowReview(capaReasonRow(restored.report), 3, rule, scope))).toBe(true)
  expect(canEditReportField('process', 'capa', false, FIELD_REVIEW.NEEDED)).toBe(false)
  expect(() => store.complete(draft, { report: { ...restored.report, sections: restored.report.sections.map(section => section.no === 3 ? { ...section, rows: section.rows.map(row => row.k === reason.k ? { ...row, v: '' } : row) } : section) }, revision: saved.revision })).toThrow('필수 내용을 입력')
  const completed = store.complete(draft, { report: restored.report, revision: saved.revision }), frozen = new Map(values)
  expect(capaReasonRow(completed.report).v).toBe(reason.v)
  expect(() => store.save(draft, { report: completed.report, revision: completed.revision })).toThrow('이미 작성 완료')
  expect(values).toEqual(frozen)
  const other = structuredClone(draft.source); other.identity.batch = 999
  expect(store.get(other)).toBeNull()
})
