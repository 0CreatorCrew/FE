import { causeLabels } from './rcaReadContract'
// 실제 응답의 라벨과 가설 연결만 사용한다. 원본/전체 조사 자료는 변경하지 않는다.
export function rcaVisibleCauses(data, whys = []) {
  if (!data.real) return { cards: data.cards, whys, labels: null }
  const cards = data.cards.filter(row => causeLabels([row.label]).length && row.review_status === '채택' &&
    Array.isArray(row.hypothesis_codes) && row.hypothesis_codes.some(code => typeof code === 'string' && code.length > 0))
  const labels = new Set(cards.map(row => row.label))
  return { cards, labels, whys: whys.filter(row => row.review_status === '채택' && causeLabels([row.cause_label]).length &&
    cards.some(card => card.label === row.cause_label && card.hypothesis_codes.includes(row.hypothesis_code))) }
}
