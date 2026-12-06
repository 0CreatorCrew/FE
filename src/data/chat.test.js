// 물어보기의 가짜 답이 Batch 851이 아닌 것을 물었을 때 Batch 851의 값으로 답하지 않는지
import { describe, expect, it } from 'vitest'
import { storyAnswer } from './chat'

const state = { flow: { confirmed: false, analysed: false, sent: false }, agent: { running: false } }
const ask = (q) => storyAnswer(q, state)

describe('storyAnswer', () => {
  it('다른 배치나 엉뚱한 질문에는 답하지 않는다', () => {
    for (const q of ['850 알려줘', '850은 어땠어', '850 수율', '850은 왜 낮나요', '829 배치 알려줘', 'Batch 9999 알려줘', 'Batch 851 수율과 850'])
      expect(ask(q).no_answer, q).toBe(true)
    for (const q of [
      '850 정지 원인',
      '850 시운전 몇 회',
      '829 정지는 왜',
      '850배치 왜 낮나',
      '850 배치는 왜 낮나',
      '850 분석 어디까지',
      '850 월간 보고서',
      'B850 왜 낮나',
      'No.850 왜 낮나',
    ])
      expect(ask(q).no_answer, q).toBe(true)
    for (const q of ['날씨 알려줘', '오늘 어때', 'CAPA 알려줘', '수율 대시보드 어떻게 써', '몇 시야', '점심 뭐 먹지']) expect(ask(q).no_answer, q).toBe(true)
  })
  it('Batch 851의 수율은 답한다', () => {
    for (const q of ['851번', 'Batch 851', 'Batch 851 수율 알려줘', '851 어땠어', '수율 얼마야', 'Batch 851 일탈인가'])
      expect(ask(q).text, q).toContain('96.506%')
  })
  it('로트, 하한, 셋업을 물으면 적어 둔 답으로 간다', () => {
    expect(ask('로트 205와 208 차이').text).toContain('로트 205')
    expect(ask('하한 97.684가 뭔가요').text).toContain('97.684%')
    for (const q of ['로트 205의 D90은 정상인가', 'D90 170이 뭔가요', '입도 D90', '205번 로트 썼나']) expect(ask(q).text, q).toContain('로트 205')
    expect(ask('시운전을 10번 했나요').text).toContain('8회')
    expect(ask('Batch 851 셋업 212분과 203분 정지는 왜').text).toContain('203분')
    expect(ask('Batch 851이 왜 낮나요').text).toContain('24,254정')
    for (const q of ['셋업 폐기 24,254정은 왜 많나', '셋업 212분 중 203분이 정지인 까닭', '시운전 8회는 많은가요', '평소 5,709정의 4.2배인 원인'])
      expect(ask(q).text, q).toContain('203분')
  })
  it('분석이 끝나기 전에는 근거 자료로 가는 단추를 배치 카드로 돌린다', () => {
    expect(ask('Batch 851이 왜 낮나요').link[1]).toBe('/monitoring?batch=851')
    expect(storyAnswer('Batch 851이 왜 낮나요', { ...state, flow: { confirmed: true, analysed: true, sent: false } }).link[1]).toBe('/rca/851/sources/method')
  })
})
