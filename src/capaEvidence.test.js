import { expect, it } from 'vitest'
import { capaEvidenceIdentity, capaEvidenceDocument } from './capaEvidence'
const result = { incident_id: 3, product_code: '13', batch_no: '851', evidence: [{ kind: 'rca_report', ref: 'rca:3' }, { kind: 'batch_record', ref: 'br_step:852:3' }, { kind: 'loss_record', ref: 'br_step:851:3:loss' }] }
it('RCA는 같은 사건, 배치 근거는 실제 ref의 후속 배치를 사용한다', () => {
 expect(capaEvidenceIdentity(result,result.evidence[0])).toMatchObject({kind:'rca',incidentId:3})
 expect(capaEvidenceIdentity(result,result.evidence[1])).toMatchObject({kind:'batch',batch:'852',step:3})
 expect(capaEvidenceIdentity(result,result.evidence[2])).toMatchObject({batch:'851'})
})
it('다른 사건·등록되지 않은 근거·형식 불일치 차단', () => {
 expect(()=>capaEvidenceIdentity(result,{kind:'rca_report',ref:'rca:1'})).toThrow()
 const evidence={kind:'loss_record',ref:'br_step:851:3'}
 expect(()=>capaEvidenceIdentity({...result,evidence:[evidence]},evidence)).toThrow('계약')
})

it('기존 문서 절·표 구조에 해당 배치 값만 넣고 원문을 꾸미지 않는다', () => {
 const evidence = {...result.evidence[1], label:'852 수율 기록', detail:'실제 서버 기록'}
 const source = {...result,capa_no:'CAPA-3',evidence:[evidence],yield_chart:[{batch_no:'851',yield_pct:1,yield_lower_limit:2},{batch_no:'852',yield_pct:98.1,yield_lower_limit:97}]}
 const doc = capaEvidenceDocument(source,evidence)
 expect(doc.title).toBe(evidence.label); expect(doc.sections.map(s=>s.no)).toEqual([1,2])
 expect(doc.sections[1].body[0].rows).toEqual([{label:'수율 (%)',value:98.1},{label:'수율 하한 (%)',value:97}])
 expect(JSON.stringify(doc)).not.toContain('조회 가능한 근거 기록')
 const loss = {...result.evidence[2],label:'851 손실 기록',detail:null}
 const empty = capaEvidenceDocument({...source,evidence:[loss]},loss)
 expect(empty.sections[1].body).toEqual([])
})
