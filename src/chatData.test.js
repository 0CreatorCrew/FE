// 물어보기가 질문에서 배치 번호를 읽는 규칙. 숫자 세 자리를 아무거나 배치로 읽으면 안 된다.
import { describe, expect, it } from 'vitest'
import { lookup } from './chatData'

describe('lookup', () => {
  it('하한 값의 소수 자리를 배치 번호로 읽지 않는다', () => {
    expect(lookup('하한 97.684가 뭔가요')).toBeNull()
  })
  it('연도를 배치 번호로 읽지 않는다', () => {
    const a = lookup('2021년 1월 일탈')?.text ?? ''
    expect(a).not.toContain('Batch 202')
    expect(a).toContain('Batch 851')
    expect(a).not.toContain('Batch 790')
  })
  it('Batch 829처럼 낱말이 붙은 숫자는 배치로 읽는다', () => {
    expect(lookup('Batch 829 알려줘')?.text).toContain('Batch 829')
    expect(lookup('829번 어땠어')?.text).toContain('Batch 829')
  })
  it('로트 번호, 분, 속도를 배치 번호로 읽지 않는다', () => {
    expect(lookup('로트 205와 208 차이')).toBeNull()
    expect(lookup('로트 203과 205 차이가 있나요')).toBeNull()
    expect(lookup('Batch 851 셋업 212분과 203분 정지는 왜')).toBeNull()
    expect(lookup('Batch 851은 로트 205와 208 중 뭘 썼나')).toBeNull()
    expect(lookup('타정 속도 160과 120 차이')).toBeNull()
  })
  it('읽은 배치를 빠뜨리지 않고, 자료에 없는 번호는 없다고 말한다', () => {
    const three = lookup('Batch 850, 851, 852 비교')?.text
    expect(three).toContain('Batch 852')
    expect(lookup('Batch 850과 999 비교')?.text).toContain('자료에 없는 번호: Batch 999')
    expect(lookup('Code 13과 17 비교')?.text).toContain('Code 17')
  })
  it('횟수, 값, 빈칸으로 이어진 숫자를 배치로 읽지 않는다', () => {
    expect(lookup('시운전을 10번 했나요')).toBeNull()
    expect(lookup('정지가 12번 있었나')).toBeNull()
    expect(lookup('시운전을 100번 했나요')).toBeNull()
    expect(lookup('Batch 851 13번 타정기')).toBeNull()
    expect(lookup('Batch 851 24,254정 맞나')).toBeNull()
    expect(lookup('로트 205, 851번')).toBeNull()
    expect(lookup('850 알려줘')).toBeNull()
    for (const q of ['Batch 829 98 넘었나', 'Batch 850 205 로트 썼나', '평소 120 850번']) {
      const a = lookup(q)?.text
      expect(a).not.toContain('자료에 없는 번호')
      expect(a).not.toMatch(/Batch (98|205|120)\b/)
    }
  })
  it('Batch가 붙은 번호는 뒤에 어떤 낱말이 와도 그 배치로 읽는다', () => {
    for (const q of ['Batch 829 시운전 몇 회', 'Batch 829 분석 어디까지', 'Batch 829 일탈인가', 'Batch 829 로트', 'Batch 829 정상인가', 'Batch 829 시작 시각'])
      expect(lookup(q)?.text, q).toContain('Batch 829(Code 13')
    for (const q of ['Batch 850 정지는 왜', '배치 850 정지 원인']) expect(lookup(q)?.text, q).toContain('Batch 850(Code 13')
    expect(lookup('Batch 687 정지')?.text).toContain('Batch 687(Code 13')
    expect(lookup('Batch 852 로트')?.text).toContain('Batch 852')
  })
  it('범위는 양 끝이 자료에 있을 때만 펼치고, 로트 번호는 배치로 읽지 않는다', () => {
    expect(lookup('Batch 851-01')).toBeNull()
    expect(lookup('Batch 850부터 10배치')?.text).not.toContain('Batch 73')
    expect(lookup('Batch 100~200')?.text).not.toContain('Batch 158')
    expect(lookup('Batch 900~950')?.text).toBe('자료에 없는 번호: Batch 900, Batch 950.')
    expect(lookup('205번 로트 썼나')).toBeNull()
    expect(lookup('Batch 851은 205번 로트')).toBeNull()
    expect(lookup('Batch 851, 205번 로트')).toBeNull()
  })
  it('범위와 다른 이음말로 적은 배치도 읽는다', () => {
    const range = lookup('Batch 850~855')?.text
    for (const n of [850, 851, 852, 853, 854, 855]) expect(range).toContain('Batch ' + n)
    for (const q of [
      'Batch 850-851',
      'Batch 850 vs 851',
      'Batch 850이랑 851',
      'Batch 850하고 851',
      'Batch 850 및 851',
      '850과 851번 비교',
      '배치 850번과 배치 851번',
    ])
      expect(lookup(q)?.text, q).toContain('Batch 851(Code 13) 타정 수율')
    expect(lookup('Batch 828~850')?.text).toContain('앞의 10개만')
  })
  it('두 배치를 같이 물으면 둘을 나란히 답한다', () => {
    const a = lookup('Batch 850과 851 비교')
    expect(a?.text).toContain('Batch 850')
    expect(a?.text).toContain('Batch 851')
  })
})
