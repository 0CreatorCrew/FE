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
    expect(lookup('Batch 834 835 비교')?.text).toContain('Batch 835')
    expect(lookup('Batch 850과 999 비교')?.text).toContain('자료에 없는 번호: Batch 999')
    expect(lookup('Code 13과 17 비교')?.text).toContain('Code 17')
  })
  it('두 배치를 같이 물으면 둘을 나란히 답한다', () => {
    const a = lookup('Batch 850과 851 비교')
    expect(a?.text).toContain('Batch 850')
    expect(a?.text).toContain('Batch 851')
  })
})
