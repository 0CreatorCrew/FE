import { expect, it } from 'vitest'
import { rcaVisibleCauses } from './rcaVisibleCauses'
it('원본 R 라벨·채택·자기 가설 연결만 표시하고 원본은 보존한다', () => {
 const card = (label, code, status = '채택') => ({ label, id: 'R1', hypothesis_codes: code ? [code] : [], review_status: status })
 const why = (label, code, status = '채택') => ({ cause_label: label, hypothesis_code: code, review_status: status })
 const data = { real: true, cards: [card('R1','H3'),card('R2','H4'),card('R1','H6','보류'),card('?','H7'),card(null,'H8'),card('R3',null)] }
 const whys = [why('R1','H3'),why('R2','H4'),why('R1','H6'),why('R1','H99'),why('?','H7')]
 const before = JSON.stringify({data,whys}), result = rcaVisibleCauses(data, whys)
 expect(result.cards.map(x=>x.label)).toEqual(['R1','R2']); expect(result.whys.map(x=>x.hypothesis_code)).toEqual(['H3','H4'])
 expect(JSON.stringify({data,whys})).toBe(before)
 expect(rcaVisibleCauses({real:true,cards:[card('?','H7')]},whys).cards).toEqual([])
 expect(rcaVisibleCauses({real:false,cards:data.cards},whys).whys).toBe(whys)
})

it('실제 R1의 복수 연결 중 H4 채택만 표시하고 H1/H2 보류는 제외한다', () => {
 const cards = [{label:'R1',review_status:'채택',hypothesis_codes:['H4','H1','H2']}]
 const whys = ['H4','H1','H2'].map(hypothesis_code => ({cause_label:'R1',hypothesis_code,review_status:hypothesis_code==='H4'?'채택':'보류'}))
 expect(rcaVisibleCauses({real:true,cards},whys).whys.map(x=>x.hypothesis_code)).toEqual(['H4'])
})
