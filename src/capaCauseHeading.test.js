import { expect, it } from 'vitest'
import { capaCauseHeading, capaCauseCandidate } from './capaCauseHeading'
const report = { incident_id: 3, report: { code: '13', batch: '851' }, sections: { plan: { rca_no: 'RCA-3' } } }
const rca = { incident_id: 3, rca_no: 'RCA-3', batch: '851', focus: { product_code: '13' }, cards: [{ label: 'R1', title: '원인명', name: '표시 원인명', cause_desc: '장문 설명' }, { label: 'R2', title: '다른 원인' }] }
it('동일 사건·RCA·제품·배치·라벨의 원본 title만 사용한다', () => {
 expect(capaCauseHeading('R1', report, rca)).toBe('원인명'); expect(capaCauseHeading('R2', report, rca)).toBe('다른 원인')
 for (const change of [{ incident_id: 4 }, { rca_no: 'RCA-other' }, { batch: '852' }, { focus: { product_code: '17' } }]) expect(capaCauseHeading('R1', report, {...rca,...change})).toBe('')
 expect(capaCauseHeading('R3', report, rca)).toBe('')
 expect(capaCauseHeading('R1', report, {...rca,cards:[{label:'R1',cause_desc:'긴 설명'}]})).toBe('')
})

it('실제 FocusSummary에 product_code가 없으면 검증된 같은 사건 카드로 제품을 대조한다', () => {
 const actual = {...rca,focus:{batch_no:'851',process_name:'타정'}}
 const card = {real:true,code:'13',no:'851',incident:{incident_id:3}}
 expect(capaCauseCandidate('R1',report,actual,card)).toBe(rca.cards[0])
 expect(capaCauseCandidate('R1',report,actual)).toBeNull()
 for(const change of [{code:'17'},{no:'852'},{incident:{incident_id:1}},{real:false}]) expect(capaCauseCandidate('R1',report,actual,{...card,...change})).toBeNull()
})
