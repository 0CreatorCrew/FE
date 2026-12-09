import { describe, expect, it } from 'vitest'
import { reportDateTime, reportDatePeriod, reportDateField } from './reportDateTime'

describe('보고서 시각은 OS와 무관한 Asia/Seoul의 분 단위 표시', () => {
  it.each(['2020-08-26T17:12:00+09:00', '2020-08-26T08:12:59Z', '2020-08-26T03:12:59-05:00', '2020-08-26T13:42:00+05:30'])('%s의 동일 시각을 한국시간으로 변환한다', value => {
    expect(reportDateTime(value)).toBe('2020-08-26 17:12')
  })
  it.each([
    ['2020-08-31T15:00:00Z', '2020-09-01 00:00'],
    ['2020-12-31T15:00:59.999999Z', '2021-01-01 00:00'],
    ['2020-01-01T00:01:59.999+14:00', '2019-12-31 19:01'],
    ['2020-02-29T23:59:59.999+09:00', '2020-02-29 23:59'],
  ])('%s는 날짜 경계·자정·소수초를 반올림하지 않는다', (value, expected) => expect(reportDateTime(value)).toBe(expected))
  it('BE의 tz 없는 KST 계약과 확인된 점/한국어 표시를 이중 변환하지 않는다', () => {
    for (const value of ['2020-08-26T17:12:59.999', '2020-08-26 17:12', '2020.08.26 17:12', '2020년 8월 26일 17:12']) expect(reportDateTime(value)).toBe('2020-08-26 17:12')
    expect(reportDateTime('2020-08-26T17:12', { naiveZone: null })).toBe('기록 없음')
    expect(reportDateTime('2020-08-26T17:12', { naiveZone: 'UTC' })).toBe('기록 없음')
  })
  it.each([null, undefined, '', ' ', '잘못된 날짜', NaN, Infinity, 1e30, '2021-02-29', '2020-02-30T17:12:00Z', '2020-13-01', '2020-01-01T24:00:00Z', '2020-01-01T12:60Z', '2020-01-01T12:00:60Z', '2020-01-01T12:00+24:00', '2020-01-01T12:00-00:00'])('잘못되거나 없는 %s는 자동 보정·현재시각·epoch 대체 없이 누락 표시한다', value => {
    expect(reportDateTime(value)).toBe('기록 없음')
  })
  it('날짜 전용 값은 날짜로 남기고 명시적 숫자 epoch만 시각으로 처리한다', () => {
    expect(reportDateTime('2020-08-26')).toBe('2020-08-26')
    expect(reportDateTime('2020.08.26')).toBe('2020-08-26')
    expect(reportDateTime(0)).toBe('1970-01-01 09:00')
  })
  it('기간 양쪽을 독립 변환하고 다른 날짜와 한쪽 누락을 보존한다', () => {
    expect(reportDatePeriod('2020-08-26T10:08:00+09:00', '2020-08-26T08:12:59Z')).toBe('2020-08-26 10:08 ~ 2020-08-26 17:12')
    expect(reportDatePeriod('2020-12-31T14:59:00Z','2020-12-31T15:01:00Z')).toBe('2020-12-31 23:59 ~ 2021-01-01 00:01')
    expect(reportDatePeriod(null,'2020-08-26')).toBe('기록 없음 ~ 2020-08-26')
    expect(reportDatePeriod('2020-08-26T10:08:00+09:00',null)).toBe('2020-08-26 10:08 ~ 기록 없음')
  })
  it('관찰된 기존 기간 축약·주석·한국어 다중 시각·조치 ID·승인 접두사를 유지한다', () => {
    const pairs = [
      ['2021.01.21 12:01 ~ 01.22 03:57 (발생 추정 구간, 타정)', '2021-01-21 12:01 ~ 2021-01-22 03:57 (발생 추정 구간, 타정)'],
      ['2021.01.22 04:00 ~ 04:10', '2021-01-22 04:00 ~ 2021-01-22 04:10'],
      ['2026년 11월 22일 09:35 외관 이상 발견, 10:10 하한 미달 확인 (가상)', '2026-11-22 09:35 외관 이상 발견, 2026-11-22 10:10 하한 미달 확인 (가상)'],
      ['CA-R1-01: 2020-08-26\nPA-R1-01: 2020-08-27T08:12:00Z', 'CA-R1-01: 2020-08-26\nPA-R1-01: 2020-08-27 17:12'],
      ['평가 승인: 2020-08-26T08:12:00Z', '평가 승인: 2020-08-26 17:12'],
      ['기록 없음 ~ 2020-08-26T08:12:00Z', '기록 없음 ~ 2020-08-26 17:12'],
    ]
    for (const [raw, expected] of pairs) { expect(reportDateField(raw)).toBe(expected); expect(reportDateField(expected)).toBe(expected) }
    expect(reportDateField('2020-02-30T10:00:00Z ~ 2020-03-01T10:00:00Z')).toBe('기록 없음 ~ 2020-03-01 19:00')
    expect(reportDateField('미확인 ~ 2020-08-26T08:12:00Z')).toBe('기록 없음 ~ 2020-08-26 17:12')
    expect(reportDateField('2020-08-26T08:12:00Z ~ ')).toBe('2020-08-26 17:12 ~ 기록 없음')
    expect(reportDateField('미확인 일정')).toBe('기록 없음')
    expect(reportDateField('2020.12.31 23:00 ~ 01.01 01:00')).toBe('2020-12-31 23:00 ~ 기록 없음')
    expect(reportDateField('2020-08-26T17:12:00+unknown')).toBe('기록 없음')
    expect(reportDateField('2020-08-26T17:12:00PST')).toBe('기록 없음')
  })
})
