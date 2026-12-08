import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { qaSubmissions, legacyQaSubmissions } from './data/qaSubmissions'
import { legacyRcaScenario } from './data/qaRcaScenario'
import { rcaPdfCauseRows, PDF_PROFILE } from './data/reportPdf'
import { createSubmissionStore } from './submissions'
import { createReviewStore, QA_REVIEW } from './reviews'
import { createReportDraftSourceStore } from './reportDraftSource'
import { ROLE } from './role'
import { RCA_FIELD, RCA_PDF_FORM_VERSION } from './reportFields'
import { FIELD_REVIEW, reportFieldPolicy, policyRowReview, policySectionFilled, canEditReportField } from './reportFieldPolicy'

const section = (report, no) => report.sections.find(item => item.no === no)
const value = (report, no, key) => section(report, no).rows.find(row => row.k === key)?.v
const identity = request => ({ code: request.report.code, batch: request.report.batch, docNo: request.report.docNo, submission: request.id })
function assertForm(report) {
  expect(report.sections.map(s => s.name)).toEqual(['조사 기본정보', '관찰된 문제 및 조사 결과', '특성요인도 및 6M 조사', '채택된 근본원인 및 근거', '5 Why 분석 경로', '조사 한계 및 추가 확인'])
  expect(section(report, 1).rows.map(row => row.k)).toEqual(['담당부서', '담당자', '조사 시작일시', '조사 종료일시', '대상 제품', '배치 번호', '대상 공정', '대상 설비', '조사 시스템', '조사 데이터', '조사 기간 및 비교 범위'])
  expect(section(report, 2).rows.map(row => row.k)).toEqual(['관찰된 문제', '대상 배치 수율', '비교 배치 평균 수율', '손실 내역 및 물질수지'])
  expect([...section(report, 3).figures.map(f => f.label), ...section(report, 3).rows.map(row => row.k)]).toEqual(['6M 특성요인도', '범주 및 표시', '기타 가설 검토 결과', '상세 조사 기록 및 검증 근거'])
  expect(section(report, 4).rows.map(row => row.k)).toEqual(['R1 근본원인', 'R1 채택 이유 및 검증 근거'])
  expect(section(report, 5).rows).toHaveLength(5)
  expect(section(report, 6).rows.map(row => row.k)).toEqual(['조사 한계 및 추가 확인'])
}
let storage, values
beforeEach(() => {
  vi.resetModules(); values = new Map()
  storage = { getItem: key => values.get(key) ?? null, setItem: (key, text) => values.set(key, text), removeItem: key => values.delete(key) }
  vi.stubGlobal('sessionStorage', storage)
})
afterEach(() => vi.unstubAllGlobals())

it('새 QA 초안은 옛 배열이 아니라 PDF 원래 항목 목록을 모두 제공한다', () => {
  const report = qaSubmissions[0].report
  assertForm(report)
  expect(report.rcaFormVersion).toBe(RCA_PDF_FORM_VERSION)
  expect(value(report, 1, '조사 시작일시')).toBe('2026-11-22 15:00')
  expect(value(report, 1, '조사 종료일시')).toBe('2026-11-25 11:00')
  expect(value(report, 1, '대상 제품')).toBe('제품 13 · 직접타정 정제')
  expect(value(report, 1, '배치 번호')).toBe('851 (시연 로그 식별자 SIM-02)')
  expect(value(report, 1, '조사 시스템')).toContain('☑ 기타(모의 설비 로그와 시연 조사 기록)')
  expect(value(report, 1, '조사 데이터')).toContain('13_simulated.csv의 생산·폐기 계수와 배출력')
  expect(value(report, 1, '조사 기간 및 비교 범위')).toContain('28일 SIM-03은 조사 종료 후 효과 확인에 사용했다.')
})
it('SIM-02 수율·실제 851 원자료·비교 배치·물질수지를 독립된 항목에서 구분한다', () => {
  const report = qaSubmissions[0].report
  expect(value(report, 2, '대상 배치 수율')).toBe('SIM-02 시연 타정 수율 93.8% (하한 95.0%). 실제 배치 851의 원자료 수율은 타정 96.506%, 최종 배치 96.78%다.')
  expect(value(report, 2, '비교 배치 평균 수율')).toBe('직전 기준 배치 SIM-01 1개, 98.4%. SIM-02는 4.6%p 낮았다.')
  const balance = value(report, 2, '손실 내역 및 물질수지')
  for (const text of ['선별 전 생산량 99,000정', '치핑 5,200정', '양품은 93,800정', '93,800정 + 치핑 폐기 5,200정 + 기타 폐기 1,000정 = 기준 수량 100,000정', '93,800 ÷ 100,000 × 100 = 93.8%']) expect(balance).toContain(text)
})
it('6M 그림·범례와 기타 가설 및 기록 참조의 전체 내용을 보존한다', () => {
  const report = qaSubmissions[0].report
  expect(section(report, 3).figures[0]).toMatchObject({ asset: 'rca-sim02-six', beforeRows: true })
  const other = value(report, 3, '기타 가설 검토 결과'), records = value(report, 3, '상세 조사 기록 및 검증 근거')
  for (const text of ['SIM-01과 로트·배합이 같았다', '예압·본압축력·타정 속도는 승인 범위', '설정 변경이나 설비 고장 기록은 없었다', '폐기 수량과 총계는 일치', '22 °C', '45%에서 58%', '40~60%']) expect(other).toContain(text)
  for (const text of ['INC-2026-1122 발생보고서', '13_simulated.csv', 'RCA-SIM-02 외관 선별 기록과 개방·밀폐 재현시험', '제품 17 배치 717', '배출력과 외관 검사 시점']) expect(records).toContain(text)
  for (const text of ['자재 / 설비 / 방법 / 측정 / 인력 / 환경', '[H] 초기 가설 / [R] 채택된 근본원인', '실선 = 검증 근거 확보 / 점선 = 미검증 연결']) expect(value(report, 3, '범주 및 표시')).toContain(text)
})
it('R1 전체 인과 문장과 채택 근거는 원래 두 항목 안에 유지하고 빈 R2·R3를 만들지 않는다', () => {
  const report = qaSubmissions[0].report, root = value(report, 4, 'R1 근본원인'), reason = value(report, 4, 'R1 채택 이유 및 검증 근거')
  expect(root).toBe('상대습도 58%인 타정실에서 혼합분말이 25분간 개방 대기하며 흡습해 금형 배출 직후 치핑이 증가했고, 양품 수량이 감소했다.')
  for (const text of ['같은 혼합분말', '상대습도 58%', '25분간 개방 또는 밀폐', '동일 설정', '초기 수분은 모두 3.0%', '3.6%', '228 N', '50/1,000정(5.0%)', '3.1%', '153 N', '6/1,000정(0.6%)']) expect(reason).toContain(text)
  for (const removed of ['원인 내용', '재현시험 조건', '재현시험 · 개방 대기', '재현시험 · 밀폐 대기', '배치 관측값', '작업실 습도', '타정 조건', '설비·설정 기록']) expect(report.sections.flatMap(s => s.rows.map(r => r.k))).not.toContain(removed)
  expect(section(report, 4).rows.every(row => row.causeId === 'R1')).toBe(true)
  expect(rcaPdfCauseRows({ id: 'R7', root: '실제로 제공된 원인', reason: '실제로 제공된 검증 근거', reference: { id: 'R7' } }).map(row => row.k)).toEqual(['R7 근본원인', 'R7 채택 이유 및 검증 근거'])
})
it('조사 한계와 후속 한 배치의 결과·독립 효과 미확인을 일반 조건으로 대체하지 않는다', () => {
  const text = value(qaSubmissions[0].report, 6, '조사 한계 및 추가 확인')
  for (const expected of ['조건별 1,000정을 검사', '상대습도 자체의 독립 효과는 미확인', 'SIM-03에 기존 승인된 밀폐 대기·이송 방식', '온도 22 °C, 상대습도 58%, 대기 25분', '개방 노출을 25분에서 3분', '230→155 N', '5,200→700정', '93.8→98.3%', '동일 품목 한 배치', '유사 품목 이행은 별도 확인']) expect(text).toContain(expected)
})
it('새 필드 식별자는 검토 지정 항목만 수정 가능하게 하고 나머지 사실·수치는 잠근다', () => {
  const report = qaSubmissions[0].report, rules = reportFieldPolicy(report, ROLE.PROCESS, 'rca')
  const needs = new Set([RCA_FIELD.PROBLEM, RCA_FIELD.OTHER, RCA_FIELD.RECORDS, RCA_FIELD.ROOT, RCA_FIELD.REASON, RCA_FIELD.WHY, RCA_FIELD.LIMITS])
  for (const s of report.sections) for (const row of s.rows) {
    const state = policyRowReview(row, s.no, rules)
    expect(state).toBe(needs.has(row.fieldId) ? FIELD_REVIEW.NEEDED : FIELD_REVIEW.FILLED)
    expect(canEditReportField(ROLE.PROCESS, 'rca', false, state)).toBe(needs.has(row.fieldId))
    expect(canEditReportField(ROLE.QUALITY, 'rca', false, state)).toBe(false)
  }
  expect(report.sections.map(s => policySectionFilled(report, s, rules))).toEqual([true, false, false, false, false, false])
})
it('생성 → 제출 저장 → QA 조회는 실제 API 경로에서도 원래 양식과 수정 사본을 전달한다', async () => {
  const { api } = await import('./api'), { flow } = await import('./flow')
  const draft = await api.rcaReport(851), { analysis } = draft
  assertForm(draft)
  expect(values.size).toBe(0)
  draft.sections[1].rows[0].v += '\n공정 엔지니어가 검토하며 추가한 의견'
  flow.analysed = true
  const saved = await api.submitRcaReport(draft), bytes = new Map(values)
  const opened = await api.qaSubmission(identity(saved))
  assertForm(opened.report)
  expect(opened.report.sections[1].rows[0].v).toContain('공정 엔지니어가 검토하며 추가한 의견')
  expect(value(opened.report, 6, '조사 한계 및 추가 확인')).toContain('상대습도 자체의 독립 효과는 미확인')
  expect(opened.analysis).toEqual(analysis)
  expect(values).toEqual(bytes)
}, 10000)
it.each([QA_REVIEW.PENDING, QA_REVIEW.APPROVED])('저장된 옛 %s 사본은 새 mock보다 우선하고 수정 내용·기존 키·저장 바이트를 유지한다', async status => {
  const old = legacyRcaScenario(structuredClone(legacyQaSubmissions[0]))
  old.report.sections[3].rows.find(row => row.k === '원인 내용').v = '과거 사용자가 직접 수정한 원인 내용'
  old.report.pdfProfile = PDF_PROFILE
  const key = identity(old), source = { report: old.report, analysis: old.analysis, incident: old.incident }, store = createReviewStore(storage)
  if (status === QA_REVIEW.PENDING) store.saveComment(key, '보존할 의견', source)
  else store.decide(key, '보존할 승인 의견', status, source)
  const before = new Map(values), { api } = await import('./api'), result = await api.qaSubmission(key)
  expect(result.report).toEqual(old.report)
  expect(value(result.report, 4, '원인 내용')).toBe('과거 사용자가 직접 수정한 원인 내용')
  expect(result.review.status).toBe(status)
  expect(values).toEqual(before)
})
it('옛 제출본과 공정 초안 스냅샷을 조회하면서 새 PDF 본문으로 덮어쓰지 않는다', async () => {
  const old = legacyRcaScenario(structuredClone(legacyQaSubmissions[0]))
  old.report.sections[3].rows[1].v = '옛 본문 수정'
  const submitted = createSubmissionStore(storage).save(old.report, old.incident, 'old-submit')
  const before = new Map(values), { api } = await import('./api')
  expect((await api.qaSubmission(identity(submitted))).report).toEqual(submitted.report)
  expect((await api.rcaReport(851)).sections).toEqual(submitted.report.sections)
  expect(values).toEqual(before)
})
it('초안 원문 스냅샷·납작한 옛 수정 저장도 초기화하거나 자동 변환하지 않는다', async () => {
  const old = legacyRcaScenario(structuredClone(legacyQaSubmissions[0]))
  old.report.pdfProfile = PDF_PROFILE
  createReportDraftSourceStore(storage).remember(old.report)
  values.set('yield-rca-drafts', JSON.stringify({ [old.report.docNo + '|원인 내용']: '사용자가 남긴 수정' }))
  const before = new Map(values), { api } = await import('./api'), result = await api.rcaReport(851)
  expect(result.sections).toEqual(old.report.sections)
  expect(values).toEqual(before)
  expect(value(result, 4, '원인 내용')).toBeTruthy()
})
