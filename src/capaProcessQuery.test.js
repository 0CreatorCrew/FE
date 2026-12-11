import { describe, expect, it } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { capaProcessRoutes } from './capaProcessRoutes'
import { processCapaPath, processCapaReference, matchProcessCapaDocument, processCapaBack, capaQualityWriteAllowed } from './capaProcessQuery'
import { roleRedirect } from './role'

const route = kind => ({ meta:{processCapaQuery:kind,qa:false},params:{incidentId:'1'},query:{code:'17',batch:'717',docNo:kind==='completion'?'CR-717':'CAPA-717'} })
const body = () => ({incident_id:1,capa_no:'CAPA-717',completion_no:'CR-717',product_code:'17',batch_no:'717',report:{code:'17',batch:'717'}})
const origin = kind => ({personId:7,role:'process',incidentId:1,kind,productCode:'17',batchNo:'717',documentNo:kind==='completion'?'CR-717':'CAPA-717',returnTo:{path:'/reports',query:{q:'717',offset:'20',opened:'[1]'}}})

describe('공정 CAPA 경로·식별자·복귀 계약',()=>{
 it.each(['capa','effectiveness','completion'])('%s는 실제 공정 전용 경로와 기존 QA 화면을 재사용한다',kind=>{
  const router=createRouter({history:createMemoryHistory(),routes:capaProcessRoutes}),path=processCapaPath(1,kind),matched=router.resolve(path)
  expect(matched.meta.processCapaQuery).toBe(kind);expect(matched.meta.qa).toBe(false);expect(matched.params.incidentId).toBe('1')
  expect(roleRedirect('process',matched)).toBeNull();expect(roleRedirect('quality',matched)).toBe('/qa/monitoring')
  expect(roleRedirect('process',{path:'/qa/capa/incidents/1/report',meta:{qa:true}})).toBe('/monitoring')
  expect(matched.name).toBeTruthy()
 })
 it.each(['capa','effectiveness','completion'])('%s의 사건·제품·배치·문서 번호는 선택 정보와 같아야 한다',kind=>{
  const ref=processCapaReference(route(kind),{reportQueryTarget:origin(kind)},7,kind),data=body(kind)
  expect(matchProcessCapaDocument(data,ref)).toBe(data)
  for(const change of [{incident_id:717},{report:{code:'13',batch:'717'},product_code:'13'},{capa_no:'other',completion_no:'other'}]) expect(()=>matchProcessCapaDocument({...data,...change},ref)).toThrow('연결')
  expect(matchProcessCapaDocument(null,ref)).toBeNull()
 })
 it.each([{personId:8},{incidentId:717},{kind:'incident'},{role:'quality'},{productCode:'13'},{documentNo:'other'}])('잘못된 계정/사건/역할/문서 참조 %j는 조회 전에 거부한다',change=>{
  expect(()=>processCapaReference(route('capa'),{reportQueryTarget:{...origin('capa'),...change}},7,'capa')).toThrow('연결')
 })
 it('목록은 기존 필터·펼침·focus를 복원하며 대시보드는 허용된 query만 받는다',()=>{
  let ref=processCapaReference(route('capa'),{processCapaOrigin:origin('capa')},7,'capa')
  expect(processCapaBack(body('capa'),ref).to).toMatchObject({path:'/reports',query:{q:'717',offset:'20'},state:{reportQueryListFocus:{personId:7,incidentId:1}}})
  ref={...ref,returnTo:{path:'/monitoring/history',query:{span:'3',from:'2020-01-01',redirect:'https://evil.invalid',code:'13',batch:'851'}}}
  expect(processCapaBack(body('capa'),ref).to).toEqual({path:'/monitoring/history',query:{span:'3',from:'2020-01-01',code:'17',batch:'717'},state:{processCapaFocus:{personId:7,role:'process',incidentId:1,code:'17',batch:'717',stage:'capa'}}})
 })
 it.each(['/qa/reports','https://evil.invalid','//evil.invalid','/reports/851/rca'])('허용되지 않은 복귀 %s와 QA state는 사용하지 않는다',path=>{
  const ref={id:1,personId:7,returnTo:{path}}
  expect(processCapaBack(body('capa'),ref).to).toEqual({path:'/reports'})
  expect(processCapaReference(route('capa'),{qaIncidentOrigin:{personId:8,path:'/qa/reports'}},7,'capa')).not.toHaveProperty('returnTo')
 })
 it('QA READY·복구 완료·QA 경로에서만 평가/최종 승인 actions를 활성화한다',()=>{
  const qa={meta:{qa:true}},auth={user:{role:'quality'},status:'ready',pending:false,reloading:false,recoverable:false}
  expect(capaQualityWriteAllowed(qa,auth)).toBe(true)
  for(const change of [{user:{role:'process'}},{user:null},{status:'checking'},{recoverable:true},{pending:true},{reloading:true}]) expect(capaQualityWriteAllowed(qa,{...auth,...change})).toBe(false)
  expect(capaQualityWriteAllowed({meta:{qa:false,processCapaQuery:'capa'}},auth)).toBe(false)
 })
})
