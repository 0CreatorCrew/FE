import { expect, it } from 'vitest'
import { reportEvidenceText, reportValueText, reportValueParagraphs } from './reportEvidence'
it('중첩 ref와 통계 근거는 출처·배치·원문 요약을 읽을 수 있게 표시한다', () => {
  const value = [{ ref: { ref: 'get_batch_records:851', kind: 'db', label: '배치 기록', location: null }, kind: 'record', tool: 'get_batch_records',
    batches: ['851', '850'], summary: '851 수율 94.002%, 850 수율 98.4%', variables: ['yield_pct'] },
  { ref: { ref: 'correlate_with_outcome', label: '수율 순위상관' }, summary: 'rho=-0.600, 보정 p=0.0466 (각 n=14). 상관은 인과를 입증하지 않음' }]
  const before = structuredClone(value), display = reportEvidenceText(value)
  expect(display).toContain('1. 출처: 배치 기록\n대상 배치: Batch 851, Batch 850\n851 수율 94.002%, 850 수율 98.4%')
  expect(display).toContain('2. 출처: 수율 순위상관\nrho=-0.600, 보정 p=0.0466 (각 n=14). 상관은 인과를 입증하지 않음')
  expect(display).not.toContain('"ref":'); expect(display).not.toContain('[object Object]'); expect(value).toEqual(before)
  expect(reportEvidenceText(JSON.stringify(value))).toBe(display)
})
it('같은 출처의 다른 근거를 라벨로 합치거나 제거하지 않는다', () => {
  expect(reportEvidenceText([{ ref: { label: '기록' }, summary: '확인' }, { ref: { label: '기록' }, summary: '미확정' }])).toBe('1. 출처: 기록\n확인\n\n2. 출처: 기록\n미확정')
})
it('문서 위치·버전·쪽·인용을 보존하고 없는 근거는 만들지 않는다', () => {
  expect(reportEvidenceText([{ ref: { label: '제조기록', doc_id: 'DOC-1', version: '2', page: 3, location: '4절' }, quote: '미확인 기록' }]))
    .toBe('출처: 제조기록\n문서번호: DOC-1\n버전: 2\n쪽: 3\n위치: 4절\n인용: 미확인 기록')
  expect(reportEvidenceText([])).toBe('기록 없음'); expect(reportEvidenceText(null)).toBe('기록 없음')
})
it('다른 형태의 근거와 0·false·null을 JSON 노출 없이 보존한다', () => {
  expect(reportEvidenceText([{ value: 0, note: '원문', verified: false, missing: null }])).toBe('값: 0\n기록: 원문\nverified: false\nmissing: 기록 없음')
  expect(reportValueText({ current: 0, unit: '%' })).toBe('current: 0\n단위: %')
  expect(reportEvidenceText([{ batches: '851', summary: '원래 요약' }])).toBe('대상 배치: 851\n원래 요약')
})
it('일반 문장·잘못된 JSON·HTML 형태 원문을 실행하거나 임의로 고치지 않는다', () => {
  for (const value of ['상관만 확인됨', '[근거 1]', '{"summary":', '<script>승인()</script>']) expect(reportEvidenceText(value)).toBe(value)
})

it('긴 근거는 원문 순서·문장·숫자를 유지한 문단으로 나눈다', () => {
  const source = 'H3 측정: 2.119정, 인과 미확인\nH6 환경: 보류\n\nWhy 1 수율 94.002%\r\nWhy 2 근거 원문'
  expect(reportValueParagraphs(source)).toEqual(['H3 측정: 2.119정, 인과 미확인', 'H6 환경: 보류', 'Why 1 수율 94.002%', 'Why 2 근거 원문'])
  expect(reportValueParagraphs(null)).toEqual(['기록 없음'])
})
