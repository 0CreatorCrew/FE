import { expect, it } from 'vitest'
import { REPORT_ORIGIN as O, REPORT_REVIEW as R, reportRowOrigin, reportRowReview, reportSectionFilled, reportTableRowReview,
  editReportRow, confirmReportRow, applyReportRowReview, reportReviewScope, hasReportValue, reportFieldLabel,
  createReportFieldReviewStore, REPORT_REVIEW_STORAGE_KEY, processReportReviewKey } from './reportReview'

const generated = () => ({ k: '조사 결론', v: '기록을 바탕으로 원인과 조치의 연관성을 검토한다.', kind: 'human', reviewOrigin: O.GENERATED })
it('출처·편집 여부·상위 완료와 무관하게 기록·계산·확정 인용과 새 해석을 구분한다', () => {
  for (const origin of [O.RECORD, O.CALCULATED, O.CONFIRMED]) expect(reportRowReview({ ...generated(), reviewOrigin: origin, sourceValue: generated().v }, 'capa')).toBe(R.FILLED)
  expect(reportRowOrigin({ k: '초기 원인 추정 및 공정 영향', v: '추정', kind: 'record' }, 'incident')).toBe(O.GENERATED)
  expect(reportRowOrigin({ k: '방법, 셋업 장기화', v: '채택', kind: 'record' }, 'rca')).toBe(O.GENERATED)
  expect(reportRowOrigin({ k: 'R1 근본원인', kind: 'record' }, 'rca')).toBe(O.GENERATED)
  expect(reportRowOrigin({ k: '재현시험 조건', kind: 'human' }, 'rca')).toBe(O.RECORD)
  expect(reportRowReview({ ...generated(), reviewOrigin: O.CONFIRMED }, 'capa', 'same')).toBe(R.NEEDED)
  expect(reportRowReview({ ...generated(), reviewed: true }, 'capa', 'same')).toBe(R.NEEDED)
  expect(reportRowReview({ ...generated(), k: 'QA 최종 검토 의견', reviewOrigin: O.CONFIRMED }, 'completion')).toBe(R.NEEDED)
})
it('입력과 확인을 분리하고 수정·원문 복귀 후에도 다시 확인하며 원래 출처를 보존한다', () => {
  const row = generated(), origin = row.reviewOrigin
  editReportRow(row, '사람이 수정한 해석')
  expect(reportRowReview(row, 'capa', 'scope')).toBe(R.NEEDED)
  confirmReportRow(row, 'scope')
  expect(reportRowReview(row, 'capa', 'scope')).toBe(R.FILLED)
  editReportRow(row, '다른 내용'); editReportRow(row, '사람이 수정한 해석')
  expect(reportRowReview(row, 'capa', 'scope')).toBe(R.NEEDED)
  expect(row.reviewOrigin).toBe(origin)
  const quoted = { ...generated(), reviewOrigin: O.CONFIRMED }
  editReportRow(quoted, '승인 원문을 수정한 의견')
  expect(reportRowReview(quoted, 'capa', 'scope')).toBe(R.NEEDED)
  expect(quoted.reviewOrigin).toBe(O.CONFIRMED)
})
it('확인 증거는 최신 본문과 같은 보고서 범위에만 적용하고 옛 불리언은 인정하지 않는다', () => {
  const row = generated(); confirmReportRow(row, 'case-run-version')
  expect(reportRowReview(row, 'capa', 'other-case-run-version')).toBe(R.NEEDED)
  const target = generated()
  applyReportRowReview(target, row, 'capa', 'other-case-run-version')
  expect(target.review).toBeUndefined()
  const changed = { ...row, v: '새 본문' }
  expect(reportRowReview(changed, 'capa', 'case-run-version')).toBe(R.NEEDED)
  const report = { code: 13, batch: 851, docNo: 'RCA', sections: [{ no: 1, rows: [row] }] }
  const scope = reportReviewScope(report, 'rca', 'process')
  for (const other of [reportReviewScope(report, 'rca', 'quality'), reportReviewScope(report, 'rca', 'process', 'other-submission'), reportReviewScope({ ...report, batch: 850 }, 'rca', 'process')]) expect(other).not.toBe(scope)
})
it('자료 없음과 안내문을 결론으로 인정하지 않고 필수 여부와 분리하며 목차도 같은 상태를 쓴다', () => {
  for (const v of ['', ' ', '기록 없음', '값 없음', '확인 못 함. 현장 기록이 필요하다.', '작성 칸에 연결된 기록이 없습니다. 관련 원문 확인이 필요합니다.']) {
    expect(hasReportValue(v)).toBe(false)
    const row = { ...generated(), v }
    expect(confirmReportRow(row, 'scope')).toBe(false)
    expect(reportSectionFilled({ rows: [row] }, 'capa', 'scope')).toBe(false)
  }
  const row = generated(), section = { rows: [row] }
  expect(reportSectionFilled(section, 'capa', 'scope')).toBe(false)
  confirmReportRow(row, 'scope')
  expect(reportSectionFilled(section, 'capa', 'scope')).toBe(true)
  expect(reportFieldLabel('투입 질량')).toBe('투입 수량')
  expect(reportFieldLabel('비교 배치 / 평균 수율')).toBe('비교 배치 / 평균 수율')
})
it('확인 저장·복원·무효화는 별도 저장소에서 처리하고 실패하면 저장 자료를 보존한다', () => {
  const values = new Map([['existing', '원본']])
  const storage = { getItem: k => values.get(k), setItem: (k, v) => values.set(k, v) }
  const store = createReportFieldReviewStore(storage)
  expect(store.get('scope')).toEqual({}); expect(values.size).toBe(1)
  store.confirm('scope', 'row', '검토할 원문')
  expect(createReportFieldReviewStore(storage).get('scope')).toEqual({ row: { value: '검토할 원문' } })
  expect(store.get('other')).toEqual({})
  store.invalidate('scope', 'row')
  expect(store.get('scope').row.value).toBeNull()
  const before = new Map(values)
  storage.setItem = () => { throw new Error('저장 실패') }
  expect(() => store.confirm('scope', 'row', '새 원문')).toThrow('저장 실패')
  expect(values).toEqual(before)
  expect(values.get('existing')).toBe('원본')
  values.set(REPORT_REVIEW_STORAGE_KEY, '[]')
  expect(() => store.get('scope')).toThrow('읽지 못했습니다')
})

it('표의 자료 없음·잘못된 연결·검증되지 않은 계산은 행과 목차 모두 확인 필요다', () => {
  const table = { rows: [['배치 기록', { documentId: 'records' }]] }, section = { rows: [{ k: '사건', v: 'Batch 851', kind: 'record' }], tables: [table] }
  expect(reportTableRowReview(table, table.rows[0])).toBe(R.FILLED)
  expect(reportSectionFilled(section, 'capa')).toBe(true)
  for (const invalid of [{ ...table, rows: [] }, { ...table, reviewOrigin: O.GENERATED }, { rows: [['배치 기록', {}]] }, { rows: [['배치 기록', '기록 없음']] }]) {
    expect(reportSectionFilled({ ...section, tables: [invalid] }, 'capa')).toBe(false)
    for (const cells of invalid.rows) expect(reportTableRowReview(invalid, cells)).toBe(R.NEEDED)
  }
})

it('동일 본문을 재분석해도 로컬 검토 범위는 새 실행으로 분리되고 새로고침 시 같은 범위를 복원한다', () => {
  const values = new Map(), storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) }
  const store = createReportFieldReviewStore(storage), report = { code: 13, batch: 851, docNo: 'RCA', sections: [{ no: 1, rows: [generated()] }] }
  const key = processReportReviewKey(report)
  expect(store.version(key)).toBeNull(); expect(values.size).toBe(0)
  store.beginVersion(key, 'local-analysis-1')
  const first = reportReviewScope({ ...report, fieldReviewVersion: store.version(key) }, 'rca', 'process')
  const restored = createReportFieldReviewStore(storage)
  expect(reportReviewScope({ ...report, fieldReviewVersion: restored.version(key) }, 'rca', 'process')).toBe(first)
  store.beginVersion(key, 'local-analysis-2')
  const second = reportReviewScope({ ...report, fieldReviewVersion: store.version(key) }, 'rca', 'process')
  expect(second).not.toBe(first)
  store.confirm(first, 'row', report.sections[0].rows[0].v)
  expect(store.get(second)).toEqual({})
  expect(store.version(processReportReviewKey({ ...report, batch: 850 }))).toBeNull()
})
