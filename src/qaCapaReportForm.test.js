import { expect, it } from 'vitest'
import { qaSubmissions } from './data/qaSubmissions'
import { planForRequest } from './data/qaCapa'
import { prepareCapaResult, capaEvaluationDraft } from './data/qaCapaResults'
import { capaReportDraft, legacyCapaReportDraft } from './data/qaCapaReport'
import { capaIdentity, CAPA_STATE } from './qaCapa'
import { QA_REVIEW } from './reviews'
import { EVALUATION_STATE } from './qaCapaEvaluation'
import { capaReportSource, capaReportKey, createCapaReportStore, CAPA_REPORT_STATE } from './qaCapaReport'
import { CAPA_PDF_FORM_VERSION } from './reportFields'
import { extendCapaReportDraft } from './qaCapaReportForm'
import { ROLE } from './role'
import { FIELD_REVIEW, canEditReportField, reportFieldPolicy, policyRowReview, fieldReviewScope } from './reportFieldPolicy'
import { editReportRow } from './reportReview'
import { reportRowPresentation } from './reportRowPresentation'
import { capaReportLayout, capaContentBlocks } from './capaReportLayout'

function fixture() {
  const request = structuredClone(qaSubmissions[0]); request.review = { status: QA_REVIEW.APPROVED, comment: '승인 의견' }
  const record = { identity: capaIdentity(request), runId: 'pdf-form-run', attempt: 1, status: CAPA_STATE.ACTIVE,
    plan: structuredClone(planForRequest(request)), decision: { status: QA_REVIEW.APPROVED },
    source: { report: request.report, analysis: request.analysis, review: request.review } }
  record.actionResult = prepareCapaResult(record).result
  record.evaluation = { ...capaEvaluationDraft(record), status: EVALUATION_STATE.COMPLETED, decision: 'insufficient', opinion: '현재 사용자의 미흡 판정 의견', revision: 2, planSignature: JSON.stringify(record.plan) }
  const source = capaReportSource(record, request.incident), report = capaReportDraft(source), previousReport = legacyCapaReportDraft(source)
  return { source, report, previousReport, key: capaReportKey(source), status: CAPA_REPORT_STATE.DRAFT, revision: 0 }
}
const item = (report, no, key) => report.sections.find(s => s.no === no).rows.find(row => row.k === key)
const value = (report, no, key) => item(report, no, key)?.v
const form = draft => ({ report: structuredClone(draft.report), revision: draft.revision })
function storeSetup() {
  const bytes = new Map(), storage = { getItem: key => bytes.get(key) ?? null, setItem: (key, value) => bytes.set(key, value), removeItem: key => bytes.delete(key) }
  return { bytes, storage, store: createCapaReportStore(storage, () => 1234) }
}

it('PDF 1쪽의 모든 기본·조치 항목과 네 개 독립 항목을 실제 자료 필드에 연결한다', () => {
  const { report, source } = fixture()
  expect(report.capaFormVersion).toBe(CAPA_PDF_FORM_VERSION)
  expect(report.sections[0].rows.map(row => row.label ?? row.k)).toEqual([
    'CAPA 번호', '계획 버전', '제품', '사건 배치', 'CAPA 책임자', '작성일', '발생보고서 번호', 'RCA 번호',
    'R1 연계 원인 / 위험', 'R1 즉시조치', 'R1 CA 조치 ID', 'R1 CA 조치 유형', 'R1 CA 조치 계획', 'R1 CA 적용 범위',
    'R1 PA 조치 ID', 'R1 PA 조치 유형', 'R1 PA 조치 계획', 'R1 PA 적용 범위', '조치 담당자', '완료기한',
  ])
  expect(report.sections[0].rows.slice(0, 4).map(row => row.v)).toEqual(['CAPA-001', 'v1.0', 'Code 13', 'Batch 851'])
  expect(value(report, 1, 'CAPA 번호')).toBe(source.plan.documentRefs.capa)
  expect(value(report, 1, '계획 버전')).toBe(source.plan.documentRefs.version)
  expect(value(report, 1, 'R1 CA 조치 ID')).toBe('ACT-001')
  expect(value(report, 1, 'R1 PA 조치 ID')).toBe('ACT-002')
  source.plan.documentRefs.version = 'v2 / 승인 참조'
  source.actionResult.planSignature = JSON.stringify(source.plan)
  source.evaluation.planSignature = JSON.stringify(source.plan)
  expect(value(capaReportDraft(source), 1, '계획 버전')).toBe('v2 / 승인 참조')
})
it('PDF 2~3쪽의 실행·일정·방법·관찰·합격기준·판정 근거를 빠짐없이 제공한다', () => {
  const { report } = fixture()
  expect(report.sections[1].rows.slice(0, 5).map(row => row.k)).toEqual(['진행 상태', '상태 갱신일', '실제 완료일', '실행 증빙 참조', '비고'])
  expect(report.sections[2].name).toBe('유효성 평가 및 종결')
  expect(report.sections[2].rows.slice(0, 9).map(row => row.label ?? row.k)).toEqual(['평가 진행일시', '평가 지표 / 방법', '관찰 범위 / 데이터', '관찰기간 / 주기', '사전 합격기준', '평가 결과 / 증빙', '유효성 판정 (원본 사례)', '평가일', '판정 근거 (원본 사례)'])
  expect(value(report, 2, '비고')).toContain('기존 제조지시와 작업 절차가 개방·밀폐 방식을 모두 허용했다')
  for (const ref of ['INC-2026-1122', 'RCA-SIM-02', '13_simulated.csv', 'SIM-03']) expect(value(report, 2, '실행 증빙 참조')).toContain(ref)
  expect(value(report, 3, '평가 지표 / 방법')).toContain('시연에서 PA 이행은 대상 품목별 배치 제조기록')
  expect(value(report, 3, '관찰 범위 / 데이터')).toContain('22 °C, 상대습도 58%, 총 대기시간 25분')
  expect(value(report, 3, '관찰기간 / 주기')).toContain('첫 동일 품목 배치 SIM-03 한 건')
  expect(value(report, 3, '수율 하한')).toContain('95.0% 이상')
})
it('즉시조치·전체 위험 설명·CA/PA 범위와 판정 근거의 원문 수치 및 단위를 보존한다', () => {
  const { report } = fixture()
  for (const part of ['상대습도 58%', '25분간 개방 대기', '5,200정', '93.8%', '95.0%']) expect(value(report, 1, 'R1 근본원인')).toContain(part)
  expect(value(report, 1, 'R1 즉시조치')).toContain('타정 20~50분 생산분을 우선 보류하고 구간 밖 치핑 600정')
  expect(value(report, 1, 'R1 CA 적용 범위')).toContain('제품 13 혼합 완료부터 타정기 투입까지')
  expect(value(report, 1, 'R1 PA 적용 범위')).toContain('이미 허용된 유사 직접타정 품목')
  for (const text of ['25 → 3분', '0.6 → 0.1%p', '230 → 155 N', '5,200 → 700정', '93.8%', '98.3%', '4.5%p']) expect(value(report, 3, '평가 결과 / 증빙')).toContain(text)
  for (const text of ['CA는 SIM-03', 'PA는 대상 유사 품목 전체', 'CAPA-001을 종결했다']) expect(value(report, 3, '평가 근거 요약')).toContain(text)
  expect(value(report, 3, '평가 결과 / 증빙')).not.toContain('96.506')
})
it('빈 날짜·담당자·기한을 생성하지 않고 PDF 사례의 유효·종결로 현재 업무를 전환하지 않는다', () => {
  const draft = fixture(), before = structuredClone(draft.source), report = capaReportDraft(draft.source)
  for (const [no, key] of [[1, '작성일'], [1, '조치 담당자'], [1, '완료기한'], [2, '상태 갱신일'], [2, '실제 완료일'], [3, '평가 진행일시'], [3, '평가일']]) expect(value(report, no, key)).toBe('')
  expect(value(report, 1, 'CAPA 책임자')).toBe('권예리')
  expect(value(report, 3, '유효성 판정')).toContain('시정조치(CA) 유효')
  expect(value(report, 3, '종합 판정')).toBe('미흡')
  expect(value(report, 3, '평가 의견')).toBe('현재 사용자의 미흡 판정 의견')
  expect(draft.status).toBe(CAPA_REPORT_STATE.DRAFT)
  expect(draft.source).toEqual(before)
  expect(report).not.toHaveProperty('status')
})
it('복원 필드의 actor별 검토·잠금과 원인별 병합을 유지하고 새 빈 날짜는 완료를 차단하지 않는다', () => {
  const draft = fixture(), report = draft.report, rules = reportFieldPolicy(report, ROLE.QUALITY, 'capa', draft.source)
  const scope = fieldReviewScope(report, ROLE.QUALITY, 'capa')
  for (const [no, key] of [[1, 'R1 즉시조치'], [2, '비고'], [3, '평가 지표 / 방법'], [3, '관찰 범위 / 데이터'], [3, '관찰기간 / 주기'], [3, '유효성 판정']]) {
    const state = policyRowReview(item(report, no, key), no, rules, scope)
    expect(state).toBe(FIELD_REVIEW.NEEDED)
    expect(canEditReportField(ROLE.QUALITY, 'capa', false, state)).toBe(true)
    expect(canEditReportField(ROLE.PROCESS, 'capa', false, state)).toBe(false)
  }
  const action = capaReportLayout(report)[0].items.find(item => item.label === '조치 내용')
  expect(capaContentBlocks(action.entries)[0].entries.map(entry => entry.rowSpan)).toEqual([3, 0, 0])
  expect(storeSetup().store.complete(draft, form(draft)).status).toBe(CAPA_REPORT_STATE.COMPLETED)
})
it('구 초안을 조회용으로 보완해도 저장 바이트·기존 키·사용자 본문·표 수정·명시적 확인을 보존한다', () => {
  const draft = fixture(), legacy = structuredClone(draft.previousReport), before = structuredClone(legacy)
  editReportRow(item(legacy, 1, 'R1 CA 조치 계획'), '사용자 CA 전체 수정문', true)
  item(legacy, 1, 'R1 PA 적용 범위').review = { scope: '기존 확인', value: value(legacy, 1, 'R1 PA 적용 범위') }
  legacy.sections[2].tables[0].rows[0][1] = '사용자의 비교값'
  const original = structuredClone(legacy), expanded = extendCapaReportDraft(legacy, draft.report, draft.previousReport)
  expect(legacy).toEqual(original)
  expect(value(expanded, 1, 'R1 CA 조치 계획')).toBe('사용자 CA 전체 수정문')
  expect(item(expanded, 1, 'R1 PA 적용 범위').review).toEqual(item(legacy, 1, 'R1 PA 적용 범위').review)
  expect(expanded.sections[2].tables).toEqual(legacy.sections[2].tables)
  for (const s of before.sections) for (const row of s.rows) expect(expanded.sections.find(section => section.no === s.no).rows.some(r => r.k === row.k)).toBe(true)
  expect(value(expanded, 1, 'CAPA 번호 / 계획 버전')).toBe(value(legacy, 1, 'CAPA 번호 / 계획 버전'))
  expect(reportRowPresentation(expanded, expanded.sections[0], 'capa').slice(0, 4).map(row => row.label)).toEqual(['CAPA 번호', '계획 버전', '제품', '사건 배치'])
  expect(reportRowPresentation(expanded, expanded.sections[0], 'capa').some(row => row.key === 'CAPA 번호 / 계획 버전')).toBe(false)
  expect(extendCapaReportDraft(expanded, draft.report, draft.previousReport)).toEqual(expanded)
})
it('기존 초안은 명시적 저장에서만 새 양식을 보관하고 완료본은 재작성·중복 저장하지 않는다', () => {
  const draft = fixture(), { store, bytes } = storeSetup(), old = { ...draft, report: structuredClone(draft.previousReport) }
  editReportRow(item(old.report, 3, '평가 근거 요약'), '보존할 최종 근거', true)
  const saved = store.save(old, form(old)), original = new Map(bytes)
  const projected = extendCapaReportDraft(saved.report, draft.report, draft.previousReport)
  expect(bytes).toEqual(original)
  const next = store.save(draft, { report: projected, revision: saved.revision })
  expect(next.revision).toBe(2)
  expect(value(next.report, 3, '평가 근거 요약')).toBe('보존할 최종 근거')
  const complete = store.complete(draft, form(next)), completedBytes = new Map(bytes)
  expect(store.get(draft.source)).toEqual(complete)
  expect(() => store.complete(draft, form(complete))).toThrow('이미 작성 완료')
  expect(bytes).toEqual(completedBytes)
})
it('완료된 옛 사본·다른 사건·문서·실행 버전은 새 양식으로 덮거나 혼합하지 않는다', () => {
  const draft = fixture(), { store, bytes } = storeSetup(), legacy = { ...draft, report: draft.previousReport }
  const saved = store.complete(legacy, form(legacy)), before = new Map(bytes)
  expect(store.get(draft.source).report).toEqual(draft.previousReport)
  expect(() => store.save(draft, form(saved))).toThrow('이미 작성 완료')
  for (const field of ['id', 'code', 'batch', 'docNo']) expect(() => extendCapaReportDraft({ ...draft.previousReport, [field]: 'other' }, draft.report, draft.previousReport)).toThrow('사건과 버전')
  expect(bytes).toEqual(before)
})
