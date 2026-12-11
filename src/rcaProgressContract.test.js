import { expect, it } from 'vitest'
import { rcaCellView } from './rcaProgressContract'

it('진행 6M 칸은 상태에 따라 모양이 갈린다', () => {
  expect(rcaCellView({ status: '대기' })).toEqual({ tone: 'wait', text: '대기' })
  expect(rcaCellView({ status: '5 Why 중' })).toEqual({ tone: 'busy', text: '5 Why 중', beam: true })
  expect(rcaCellView({ status: '수율과 견주는 중' })).toEqual({ tone: 'busy', text: '수율과 견주는 중', spin: true })
  expect(rcaCellView({ status: '겹치는지 확인 중' })).toEqual({ tone: 'busy', text: '겹치는지 확인 중', spin: true })
  expect(rcaCellView({ status: '5 Why 끝' })).toEqual({ tone: 'plain', text: '5 Why 끝' })
})
it('결과가 나온 칸은 채택된 원인만 도드라지고 나머지는 평평하다', () => {
  expect(rcaCellView({ status: '결과', cause_label: 'R1', review_status: '채택' })).toEqual({ tone: 'cause', text: 'R1' })
  expect(rcaCellView({ status: '결과', cause_label: null, review_status: '기각' })).toEqual({ tone: 'flat', text: '기각' })
  expect(rcaCellView({ status: '결과' })).toEqual({ tone: 'flat', text: '결과' })
})
