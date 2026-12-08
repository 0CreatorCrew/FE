import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { qaSubmissions } from './data/qaSubmissions'
import { planForRequest } from './data/qaCapa'
import { prepareCapaResult, capaEvaluationDraft } from './data/qaCapaResults'
import { capaReportDraft } from './data/qaCapaReport'
import { completionReportDraft } from './data/qaCompletionReport'
import { capaReportSource, capaReportKey, CAPA_REPORT_STATE } from './qaCapaReport'
import { capaIdentity, CAPA_STATE } from './qaCapa'
import { QA_REVIEW } from './reviews'
import { EVALUATION_STATE } from './qaCapaEvaluation'
import { applyCompletionReportEdits, createCompletionReportStore, completionReportKey } from './qaCompletionReport'
import { completionReportPresentation, completionReportRaw, completionVisibleFields, completionFieldSection, COMPLETION_PDF_TITLE } from './completionReportPresentation'
import { fieldReviewScope, reportFieldPolicy, policyRowReview, canEditReportField } from './reportFieldPolicy'
import { editReportRow } from './reportReview'
import { ROLE } from './role'

function fixture() {
  const request = structuredClone(qaSubmissions[0]); request.review = { status: QA_REVIEW.APPROVED, comment: '기존 QA 승인 의견' }
  const record = { identity: capaIdentity(request), runId: 'presentation-run', attempt: 1, status: CAPA_STATE.ACTIVE, plan: structuredClone(planForRequest(request)), decision: { status: QA_REVIEW.APPROVED }, source: { report: request.report, analysis: request.analysis, review: request.review } }
  record.actionResult = prepareCapaResult(record).result
  record.evaluation = { ...capaEvaluationDraft(record), status: EVALUATION_STATE.COMPLETED, decision: 'effective', opinion: '현재 저장된 평가 의견', revision: 1, planSignature: JSON.stringify(record.plan) }
  const source = capaReportSource(record, request.incident)
  const capa = { key: capaReportKey(source), source, report: capaReportDraft(source), status: CAPA_REPORT_STATE.COMPLETED, revision: 1, updatedAt: 1000 }
  return { capa, report: completionReportDraft(capa) }
}
it('확인된 완료 PDF의 21개 항목만 표시하며 기본정보의 탐색 목차는 서비스용으로 유지한다', () => {
  const { capa, report } = fixture(), before = structuredClone(report), sections = completionReportPresentation(report, capa)
  expect(sections.map(s => s.name)).toEqual(['발생 및 보고 정보', '발생 및 수율 상세 내용', '근본원인 조사 결과 (RCA)', '조치 및 효과 확인', 'QA 검토 및 종결 상태'])
  expect(sections.map(s => s.rows.map(r => r.k))).toEqual([
    ['발생 일시', '최초 발견 일시', '보고 일시', '보고자', '대상 제품', '배치 번호', '발생 공정', '설비명 (번호)', '발생 유형', '관할 부서'],
    ['대상 수율', '비교 배치 / 평균 수율', '수율 차이', '현장 점검 결과', '발생 내용 상세'],
    ['근본 원인 추적', '데이터/기록 근거'], ['시정 및 예방조치 (CAPA)', '조치 확인일', '최종 처분 상태'], ['QA 검토 의견 및 종결 승인'],
  ])
  expect(sections.every(s => !s.tables && !s.figures)).toBe(true)
  expect(sections[0].rows.find(r => r.k === '대상 제품').v).toBe(capa.source.source.incident.sections[0].rows.find(r => r.k === '대상 제품').v)
  expect(sections[0].rows.find(r => r.k === '배치 번호').v).toBe(capa.source.source.incident.sections[0].rows.find(r => r.k === '배치 번호').v)
  expect(report).toEqual(before)
})
it('현재 저장한 본문·참조·QA 의견을 그대로 사용하고 PDF 예시 값이나 날짜를 채우지 않는다', () => {
  const { capa, report } = fixture()
  report.sections[2].rows.find(r => r.sourceRef.section === 4).v = '사람이 저장한 근본원인과 근거 전체 본문'
  report.sections[3].rows.find(r => r.actionId).v = '사람이 저장한 CAPA 전체 내용'
  report.sections[4].rows.find(r => r.k === 'QA 최종 검토 의견').v = '기존 QA 종결 관련 의견, 아직 처분 대기'
  const sections = completionReportPresentation(report, capa)
  expect(sections[2].rows[0].v).toContain('사람이 저장한 근본원인과 근거 전체 본문')
  expect(sections[2].rows[1].v).toContain('INC-2026-1122')
  expect(sections[3].rows[0].v).toContain('사람이 저장한 CAPA 전체 내용')
  expect(sections[3].rows[0].v).toContain(capa.report.docNo)
  expect(sections[3].rows[1].v).toBe('기록 없음')
  expect(sections[4].rows[0].v).toBe('기존 QA 종결 관련 의견, 아직 처분 대기')
  expect(COMPLETION_PDF_TITLE).toBe('수율 이상 완료 보고서')
})
it('본문 부분은 원래 절·저장 키·권한을 가리키고 같은 원본 행으로 편집한다', () => {
  const { capa, report } = fixture(), sections = completionReportPresentation(report, capa)
  const part = sections[4].rows[0].parts[0], policy = reportFieldPolicy(report, ROLE.QUALITY, 'completion', capa)
  expect(part.key).toBe('QA 최종 검토 의견')
  expect(part.row).toBe(report.sections[4].rows.find(r => r.k === part.key))
  expect(canEditReportField(ROLE.QUALITY, 'completion', false, policyRowReview(part.row, part.section, policy, fieldReviewScope(report, ROLE.QUALITY, 'completion')))).toBe(true)
  editReportRow(part.row, '표시된 단일 QA 의견을 수정', true)
  expect(report.sections[4].rows.find(r => r.k === part.key).v).toBe('표시된 단일 QA 의견을 수정')
  const disposition = sections[3].rows[2].parts[0]
  expect(completionFieldSection(sections, disposition.section, disposition.key)).toBe(4)
})
it('원문도 같은 표시 스키마를 사용하며 추가 독립 항목·연결 표가 다시 나타나지 않는다', () => {
  const { capa, report } = fixture(), sections = completionReportPresentation(report, capa), raw = completionReportRaw(sections, COMPLETION_PDF_TITLE).join('\n')
  for (const removed of ['완료 CAPA 보고서 버전', '연계 보고서', '완료 평가 버전', 'RCA 조사 결론', '유효성 평가 의견']) expect(raw).not.toContain(`| ${removed} |`)
  expect(raw).toContain('| 데이터/기록 근거 |')
  expect(raw).toContain('## 4. 조치 및 효과 확인')
  expect(raw).toContain('| 조치 확인일 | 기록 없음 |')
})
it('숨긴 작성 항목은 완료 필수 검증에서 제외하며 표시된 QA 의견의 기존 검증은 유지한다', () => {
  const { capa, report } = fixture(), hidden = report.sections[3].rows.find(r => r.k === 'RCA 조사 결론')
  hidden.v = ''; hidden.editedFrom = '과거 내용'
  expect(completionVisibleFields(report, capa).has(JSON.stringify([4, hidden.k]))).toBe(false)
  expect(() => applyCompletionReportEdits(report, structuredClone(report), true, capa)).not.toThrow()
  const edited = structuredClone(report); editReportRow(edited.sections[4].rows.find(r => r.k === 'QA 최종 검토 의견'), '', true)
  expect(() => applyCompletionReportEdits(report, edited, true, capa)).toThrow('필수')
})
it('저장·재조회·완료 사본에도 숨긴 원본 행·표·연결·저장 키를 삭제하거나 변환하지 않는다', () => {
  const { capa, report } = fixture(), before = structuredClone(report), values = new Map(), storage = { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v) }
  const draft = { key: completionReportKey(capa), source: capa, report, revision: 0 }, store = createCompletionReportStore(storage, () => 2000)
  const saved = store.save(draft, { report, revision: 0 }), completed = store.complete(draft, { report: saved.report, revision: saved.revision })
  expect(store.get(capa).report).toEqual(before)
  expect(completed.report).toEqual(before)
  expect(completed.key).toBe(draft.key)
})
it('공통 편집기의 완료 전용 렌더링은 미리보기 배지를 숨기고 추가 표를 표시하지 않는다', () => {
  const editor = readFileSync(new URL('./components/ReportEditor.vue', import.meta.url), 'utf8')
  expect(editor).toContain("reviewType.value === 'completion' ? completionReportPresentation")
  expect(editor).toContain('if (completionSections.value) return completionReportRaw')
  expect(editor).toContain(':show-review="bodyReviewVisible" :columns="[\'항목\', \'내용\']" :rows="completionRows"')
  expect(editor).toContain('v-for="s in tocSections"')
  expect(editor).toContain('inputRow(part.row, $event, part.section)')
})
