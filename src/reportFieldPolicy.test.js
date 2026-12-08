import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { ROLE } from './role'
import { qaSubmissions } from './data/qaSubmissions'
import { pdfRequest, pdfIncidentReport, pdfCompletion, pdfCapa, PDF_PROFILE } from './data/reportPdf'
import { incidentReport } from './data/reports'
import { planForRequest } from './data/qaCapa'
import { prepareCapaResult, capaEvaluationDraft } from './data/qaCapaResults'
import { capaReportDraft } from './data/qaCapaReport'
import { completionReportDraft } from './data/qaCompletionReport'
import { capaIdentity, CAPA_STATE } from './qaCapa'
import { QA_REVIEW } from './reviews'
import { EVALUATION_STATE } from './qaCapaEvaluation'
import { capaReportSource, capaReportKey, CAPA_REPORT_STATE, applyCapaReportEdits } from './qaCapaReport'
import { applyCompletionReportEdits } from './qaCompletionReport'
import { confirmReportRow, editReportRow, reportEditsMatch } from './reportReview'
import { FIELD, FIELD_REVIEW, fieldReviewScope, reportSourceReadOnly, reportReviewVisible, reportFieldPolicy, rowPolicyField,
  policyRowReview, policySectionFilled, policyCellReview, canEditReportField, confirmTableField, editTableField, applyPolicyEdits,
  policyFigureReview, confirmFigureField } from './reportFieldPolicy'

function fixture() {
  const request = pdfRequest(structuredClone(qaSubmissions[0]))
  request.review = { status: QA_REVIEW.APPROVED, comment: '사용자 승인 의견' }
  const record = { identity: capaIdentity(request), runId: 'run-policy', attempt: 1, status: CAPA_STATE.ACTIVE,
    decision: { status: QA_REVIEW.APPROVED }, plan: structuredClone(planForRequest(request)),
    source: { report: request.report, analysis: request.analysis, review: request.review } }
  record.actionResult = prepareCapaResult(record).result
  record.evaluation = { ...capaEvaluationDraft(record), status: EVALUATION_STATE.COMPLETED, revision: 1, decision: 'effective', opinion: '사람의 평가 의견', planSignature: JSON.stringify(record.plan) }
  const source = capaReportSource(record, request.incident), capa = { key: capaReportKey(source), source, report: capaReportDraft(source), revision: 1, status: CAPA_REPORT_STATE.COMPLETED, updatedAt: 1 }
  return { request, source, capa, completion: completionReportDraft(capa) }
}
const stateOf = (report, actor, type, source, no, key) => policyRowReview(report.sections.find(s => s.no === no).rows.find(r => r.k === key), no, reportFieldPolicy(report, actor, type, source), fieldReviewScope(report, actor, type))

it('역할·종류별 전체 읽기 전용과 알려지지 않은 actor의 권한을 우선한다', () => {
  for (const actor of Object.values(ROLE)) for (const type of ['incident', 'rca', 'capa', 'completion']) {
    const allowed = actor === ROLE.PROCESS ? ['incident', 'rca'].includes(type) : ['capa', 'completion'].includes(type)
    expect(reportSourceReadOnly(actor, type)).toBe(!allowed)
    expect(reportReviewVisible(actor, type, false)).toBe(allowed)
    expect(canEditReportField(actor, type, false, FIELD_REVIEW.NEEDED)).toBe(allowed)
    expect(canEditReportField(actor, type, true, FIELD_REVIEW.NEEDED)).toBe(false)
    expect(canEditReportField(actor, type, false, FIELD_REVIEW.FILLED)).toBe(false)
  }
  expect(canEditReportField(null, 'rca', false, FIELD_REVIEW.NEEDED)).toBe(false)
})
it('품질 CAPA의 지정 항목과 나머지를 출처·값 유무와 독립적으로 분류한다', () => {
  const { capa, source } = fixture(), report = capa.report, policy = reportFieldPolicy(report, ROLE.QUALITY, 'capa', source)
  const expected = ['R1 근본원인', 'R1 즉시조치', 'R1 CA 조치 계획', 'R1 CA 적용 범위', 'R1 PA 조치 계획', 'R1 PA 적용 범위', '비고', '평가 지표 / 방법', '관찰 범위 / 데이터', '관찰기간 / 주기', '수율 하한', '유효성 판정', '평가 근거 요약', '정상 비교 배치', '정상 비교 수율', '종합 판정']
  expect(report.sections.flatMap(s => s.rows.filter(r => policyRowReview(r, s.no, policy) === FIELD_REVIEW.NEEDED).map(r => r.k))).toEqual(expected)
  expect(report.sections.flatMap(s => s.rows).find(r => r.k === '평가 근거 요약').kind).toBe('record')
  expect(stateOf(report, ROLE.QUALITY, 'capa', source, 3, '평가 의견')).toBe(FIELD_REVIEW.FILLED)
  expect(stateOf(report, ROLE.QUALITY, 'capa', source, 3, '보고서 검토 의견')).toBe(FIELD_REVIEW.FILLED)
  const missing = { k: '없는 기록', v: '', kind: 'agent' }
  expect(policyRowReview(missing, 3, policy)).toBe(FIELD_REVIEW.FILLED)
})
it('모든 실제 원인·조치 식별자를 분류하고 빈 원인을 새로 만들지 않는다', () => {
  const { source } = fixture(), cause = structuredClone(source.plan.causes[0])
  cause.id = 'R7'; cause.actions = cause.actions.map(a => ({ ...a, actionId: 'R7-' + a.actionId }))
  source.plan.causes.push(cause)
  source.actionResult.causes.push({ causeId: 'R7', actions: cause.actions.map(a => ({ actionId: a.actionId, status: 'completed', summary: '기존 결과' })) })
  source.actionResult.planSignature = JSON.stringify(source.plan)
  source.evaluation.planSignature = JSON.stringify(source.plan)
  const report = capaReportDraft(source), policy = reportFieldPolicy(report, ROLE.QUALITY, 'capa', source)
  const rows = report.sections[0].rows.filter(r => r.causeId === 'R7')
  expect(rows.filter(r => policyRowReview(r, 1, policy) === FIELD_REVIEW.NEEDED).map(r => r.k)).toEqual(['R7 근본원인', 'R7 즉시조치', 'R7 CA 조치 계획', 'R7 CA 적용 범위', 'R7 PA 조치 계획', 'R7 PA 적용 범위'])
  expect(rows.filter(r => policyRowReview(r, 1, policy) === FIELD_REVIEW.FILLED).map(r => r.k)).toEqual(['R7 CA 조치 ID', 'R7 CA 조치 유형', 'R7 PA 조치 ID', 'R7 PA 조치 유형'])
  expect(report.sections[0].rows.some(r => r.causeId === 'R2')).toBe(false)
})
it('완료보고서는 현장·발생 상세·원인/증빙·조치·QA 최종 의견만 지정하고 모호한 필드를 임의 대체하지 않는다', () => {
  const { completion: report, capa } = fixture(), policy = reportFieldPolicy(report, ROLE.QUALITY, 'completion', capa)
  const mapped = report.sections.flatMap(s => s.rows.map(r => [s.no, r.k, rowPolicyField(policy, s.no, r.k)]))
  expect(mapped.filter(([, , f]) => f === FIELD.SITE).map(([, k]) => k)).toEqual(['발생 및 수율 상세 내용 / 현장 점검 결과'])
  expect(mapped.filter(([, , f]) => f === FIELD.DETAIL)).toHaveLength(1)
  expect(mapped.some(([, k, f]) => k.endsWith('상세 조사 기록 및 검증 근거') && f === FIELD.EVIDENCE)).toBe(true)
  expect(mapped.filter(([, , f]) => f === FIELD.CAPA)).toHaveLength(4)
  expect(stateOf(report, ROLE.QUALITY, 'completion', capa, 5, 'QA 최종 검토 의견')).toBe(FIELD_REVIEW.NEEDED)
  expect(stateOf(report, ROLE.QUALITY, 'completion', capa, 4, 'RCA 조사 결론')).toBe(FIELD_REVIEW.FILLED)
  expect(mapped.some(([, , f]) => f === FIELD.DISPOSITION)).toBe(false)
  expect(report.sections[4].rows.at(-1).v).toBe(pdfCompletion.qa)
})
it('입력은 출처·검토 상태를 바꾸지 않고 명시적 확인 후에만 채움과 잠금으로 전환한다', () => {
  const { capa, source } = fixture(), original = capa.report, edited = structuredClone(original)
  const row = edited.sections[0].rows.find(r => r.k === 'R1 CA 적용 범위'), old = structuredClone(row), scope = fieldReviewScope(original, ROLE.QUALITY, 'capa')
  editReportRow(row, '사람이 검토 중 수정한 범위', true)
  const policy = reportFieldPolicy(edited, ROLE.QUALITY, 'capa', source)
  expect(policyRowReview(row, 1, policy, scope)).toBe(FIELD_REVIEW.NEEDED)
  expect(row.kind).toBe(old.kind); expect(row.reviewOrigin).toBe(old.reviewOrigin)
  const saved = applyCapaReportEdits(original, edited, false, source)
  confirmReportRow(row, scope)
  const confirmed = applyCapaReportEdits(saved, edited, false, source)
  expect(policyRowReview(row, 1, policy, scope)).toBe(FIELD_REVIEW.FILLED)
  expect(canEditReportField(ROLE.QUALITY, 'capa', false, policyRowReview(row, 1, policy, scope))).toBe(false)
  const forged = structuredClone(confirmed); editReportRow(forged.sections[0].rows.find(r => r.k === row.k), '잠긴 값 무단 수정', true)
  expect(() => applyCapaReportEdits(confirmed, forged, false, source)).toThrow('잠긴')
  expect(policyRowReview({ ...row, v: '확인 뒤 달라진 본문' }, 1, policy, scope)).toBe(FIELD_REVIEW.NEEDED)
  expect(original.sections[0].rows.find(r => r.k === row.k)).toEqual(old)
})
it('값 변경과 확인을 한 번에 저장할 수 있고 actor·사건·실행·버전이 다르면 확인을 재사용하지 않는다', () => {
  const { completion: original, capa } = fixture(), edited = structuredClone(original), row = edited.sections[4].rows.at(-1)
  const scope = fieldReviewScope(original, ROLE.QUALITY, 'completion'), policy = reportFieldPolicy(original, ROLE.QUALITY, 'completion', capa)
  editReportRow(row, '명시적으로 확인한 최종 의견', true); confirmReportRow(row, scope)
  expect(applyCompletionReportEdits(original, edited, false, capa)).toEqual(edited)
  for (const other of [fieldReviewScope(original, ROLE.PROCESS, 'completion'), fieldReviewScope({ ...original, id: original.id + 'other' }, ROLE.QUALITY, 'completion')]) expect(policyRowReview(row, 5, policy, other)).toBe(FIELD_REVIEW.NEEDED)
})
it('평가 표는 개별 지표·전후 관찰 셀만 검토/수정하고 변동량·증빙은 잠근다', () => {
  const { capa, source } = fixture(), original = capa.report, edited = structuredClone(original), scope = fieldReviewScope(original, ROLE.QUALITY, 'capa')
  const policy = reportFieldPolicy(original, ROLE.QUALITY, 'capa', source)
  expect([0, 1, 2, 3].map(ci => policyCellReview(original, 3, 0, 0, ci, policy, scope))).toEqual([FIELD_REVIEW.NEEDED, FIELD_REVIEW.NEEDED, FIELD_REVIEW.NEEDED, FIELD_REVIEW.FILLED])
  const target = { section: 3, table: 0, row: 0, column: 1, value: '원문 확인 후 수정' }
  editTableField(edited, target)
  expect(policyCellReview(edited, 3, 0, 0, 1, policy, scope)).toBe(FIELD_REVIEW.NEEDED)
  confirmTableField(edited, target, scope)
  const saved = applyCapaReportEdits(original, edited, false, source)
  expect(saved.fieldEdits).toEqual(edited.fieldEdits)
  expect(policyCellReview(saved, 3, 0, 0, 1, policy, scope)).toBe(FIELD_REVIEW.FILLED)
  editTableField(edited, { ...target, value: '잠긴 표 수정' })
  expect(() => applyCapaReportEdits(saved, edited, false, source)).toThrow('잠긴')
})
it('공정 RCA의 현재 행·6M 그림·연결을 모두 목차 상태에 포함하고 품질 역할에는 검토 UI를 노출하지 않는다', () => {
  const { request } = fixture(), report = request.report, policy = reportFieldPolicy(report, ROLE.PROCESS, 'rca'), scope = fieldReviewScope(report, ROLE.PROCESS, 'rca')
  expect(report.sections.map(s => policySectionFilled(report, s, policy, scope))).toEqual([true, false, false, false, false, false])
  for (const section of report.sections.slice(1)) for (const row of section.rows) {
    const facts = ['대상 배치 수율', '비교 배치 평균 수율', '손실 내역 및 물질수지', '범주 및 표시']
    expect(policyRowReview(row, section.no, policy, scope)).toBe(facts.includes(row.k) ? FIELD_REVIEW.FILLED : FIELD_REVIEW.NEEDED)
    if (!facts.includes(row.k)) confirmReportRow(row, scope)
  }
  const section = report.sections[2], figure = section.figures[0]
  expect(policySectionFilled(report, section, policy, scope)).toBe(false)
  expect(policyFigureReview(report, 3, figure, policy, scope)).toBe(FIELD_REVIEW.NEEDED)
  confirmFigureField(report, 3, figure.id, scope)
  expect(policySectionFilled(report, section, policy, scope)).toBe(true)
  expect(policySectionFilled(report, section, policy, fieldReviewScope(report, ROLE.QUALITY, 'rca'))).toBe(false)
  const next = applyPolicyEdits(report, structuredClone(report), { actor: ROLE.PROCESS, type: 'rca', scope })
  expect(reportEditsMatch(next, report)).toBe(true)
  figure.links[0] = 'changed'
  expect(policyFigureReview(report, 3, figure, policy, scope)).toBe(FIELD_REVIEW.NEEDED)
})
it('공정 읽기 전용 보고서와 제출된 RCA는 저장 검증에서도 본문 변경을 거부한다', () => {
  const { completion, capa, request } = fixture()
  for (const [report, type, source] of [[request.incident, 'incident'], [capa.report, 'capa', capa.source], [completion, 'completion', capa], [request.report, 'rca']]) {
    const edited = structuredClone(report); edited.sections[1].rows[0].v += ' 무단 변경'
    expect(() => applyPolicyEdits(report, edited, { actor: ROLE.PROCESS, type, source, finished: true })).toThrow('잠긴')
  }
})
it('PDF 값은 새 초안의 데이터 계층에서만 반영하고 기존 원본·보고서 구성·초기 업무 상태를 바꾸지 않는다', () => {
  const original = structuredClone(incidentReport[851]), before = JSON.stringify(original), report = pdfIncidentReport(original)
  expect(JSON.stringify(original)).toBe(before)
  expect(report.sections.map(s => s.rows.map(r => r.k))).toEqual(original.sections.map(s => s.rows.map(r => r.k)))
  expect(report.sections[0].rows.find(r => r.k === '보고자').v).toContain('김민준')
  expect(report.sections[2].rows.filter(r => ['투입 질량', '회수 질량'].includes(r.k)).map(r => r.v)).toEqual(['', ''])
  const { request, capa } = fixture()
  expect(request.report.pdfProfile).toBe(PDF_PROFILE)
  expect(request.review.status).toBe(QA_REVIEW.APPROVED)
  expect(capa.source.status).toBe(CAPA_STATE.ACTIVE)
  expect(capa.report.sections[2].rows.find(r => r.k === '평가 근거 요약').v).toBe(pdfCapa.reason)
})
it('공통 편집기·실제 화면의 읽기 전용·개별 권한·별도 QA 의견 연결을 유지한다', () => {
  const editor = readFileSync(new URL('./components/ReportEditor.vue', import.meta.url), 'utf8')
  const qa = readFileSync(new URL('./views/QaReport.vue', import.meta.url), 'utf8')
  expect(editor).toContain('mode === \'preview\' || editingLocked')
  expect(editor).toContain('if (mode.value !== \'edit\' || !canEditRow(row, no)')
  expect(editor).toContain('v-if="reviewVisible"')
  expect(editor).toContain(':cell-editable="item.editable"')
  expect(qa).toContain(':actor="ROLE.QUALITY"')
  expect(qa).toContain(':show-completeness="false"')
  expect(qa).toContain('<QaReviewPanel')
  expect(readFileSync(new URL('./components/QaReviewPanel.vue', import.meta.url), 'utf8')).toContain('품질 담당자 검토 의견')
  expect(qa).toContain('read-only')
})
