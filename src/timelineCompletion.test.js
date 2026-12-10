import { expect, it } from 'vitest'
import { timelineCompletionIdentity, timelineCompletionTarget, timelineCompletionData } from './timelineCompletion'
const card={real:true,code:'13',no:'851',incident:{incident_id:3},workflow:{incident_id:3,batch_no:'851',documents:[{kind:'completion',available:true,document_no:'CR-3'}]}}
it.each(['process','quality'])('%s 실제 완료 문서만 연결하고 문맥/본문을 대조한다',role=>{
 const user={personId:7,role},identity=timelineCompletionIdentity(card,user),route={path:role==='quality'?'/qa/monitoring':'/monitoring',query:{code:'13',batch:'851'}}
 expect(identity).toEqual({incidentId:3,code:'13',batch:'851',docNo:'CR-3'})
 expect(timelineCompletionTarget(identity,user,route).path).toBe(role==='quality'?'/qa/capa/incidents/3/completion':'/reports/incidents/3/completion')
 const data={real:true,incident_id:3,completion_no:'CR-3',report:{code:'13',batch:'851'}}
 expect(timelineCompletionData(data,identity)).toBe(data)
 expect(()=>timelineCompletionData({...data,incident_id:1},identity)).toThrow('일치')
})
it('사건 없음/문서 미발급/식별자 불일치에는 조회 선택이 없다',()=>{
 const user={personId:7,role:'process'}
 for(const changed of [{incident:null},{real:false},{code:''},{workflow:{...card.workflow,documents:[]}},{workflow:{...card.workflow,incident_id:4}}]) expect(timelineCompletionIdentity({...card,...changed},user)).toBeNull()
})
