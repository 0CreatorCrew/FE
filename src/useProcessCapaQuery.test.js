import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { rawPlan } from '../tools/fixtures/capaPlanWrite'
import { rawCompletion } from '../tools/fixtures/completionWrite'
import { rawEffectiveness } from '../tools/fixtures/capaEffectivenessWrite'
const life=vi.hoisted(()=>({dispose:[],route:null,router:null,owner:'7',profile:{personId:7,role:'process'}}))
vi.mock('vue',async original=>({...await original(),onBeforeUnmount:fn=>life.dispose.push(fn),useSSRContext:()=>({modules:new Set()}),onMounted:()=>{}}))
vi.mock('vue-router',async original=>({...await original(),useRoute:()=>life.route,useRouter:()=>life.router}))
const stamp='2026-12-09T12:00:00+09:00'
const capa=()=>{const data=rawPlan({status:'완료보고서 작성 중',can_edit:true,can_approve:true,can_approve_report:true});data.sections.plan.capa_no=data.capa_no='CAPA-fixture';data.sections.plan.approved_date='2026-12-09';data.sections.plan.approver={person_id:8,person_name:'fixture QA'};data.sections.effectiveness.approved_at=stamp;return data}
const completion=()=>rawCompletion()
const deferred=()=>{let resolve;const promise=new Promise(yes=>{resolve=yes});return {promise,resolve}}
const flush=async()=>{for(let i=0;i<70;i++)await Promise.resolve()}
let vue,auth,api,fetch,storage,transport,scopes
beforeEach(async()=>{
 life.owner='7';life.profile={personId:7,role:'process'};storage=new Map();scopes=[]
 vi.stubEnv('VITE_AUTH_MODE','real');vi.stubEnv('VITE_API_REAL','capaReport,capaEffectiveness,completionReport,saveCapaEffectiveness,approveCapaEffectiveness,approveCapaReport,saveCapaPlan,approveCapaPlan,saveCompletionReport,approveCompletionReport')
 vi.stubGlobal('sessionStorage',{getItem:k=>storage.get(k)??null,setItem:vi.fn((k,v)=>storage.set(k,v)),removeItem:vi.fn(k=>storage.delete(k))})
 vi.stubGlobal('window',{history:{state:{}},addEventListener:vi.fn(),removeEventListener:vi.fn()})
 fetch=vi.fn(async(url,request)=>{
  if(request.method!=='GET')throw new Error('조회 fixture에 쓰기 요청')
  const data=url.endsWith('/effectiveness')?rawEffectiveness():url.includes('/completion/')?completion():capa()
  return new Response(JSON.stringify(data),{status:200})
 });vi.stubGlobal('fetch',fetch)
 vue=await import('vue');const {createAuthSession}=await vi.importActual('./auth');const {role}=await import('./role')
 transport={authStatus:vi.fn(async()=>({authenticated:true})),currentUser:vi.fn(async()=>({...life.profile})),logout:vi.fn(async()=>null),login:vi.fn(async()=>null)}
 auth=createAuthSession({real:true,transport,roles:role,owner:()=>life.owner,selectOwner:v=>{life.owner=String(v)},reload:vi.fn()})
 vi.doMock('./auth',()=>({auth}));({api}=await import('./api'));(await import('./http')).observeAuthentication(auth);await auth.ensure()
})
afterEach(()=>{for(const fn of life.dispose.splice(0))fn();for(const scope of scopes)scope.stop();vi.doUnmock('./auth');vi.restoreAllMocks();vi.unstubAllGlobals();vi.unstubAllEnvs();vi.resetModules()})
function routeFor(kind){return vue.reactive({matched:[],path:'/reports/incidents/29/'+kind,meta:{qa:false,capaQuery:true,processCapaQuery:kind,capaFinalReport:kind==='capa',capaCompletionQuery:kind==='completion'},params:{incidentId:'29'},query:{code:'0013',batch:'851'}})}
async function load(kind){const {useProcessCapaQuery}=await import('./useProcessCapaQuery'),route=routeFor(kind),scope=vue.effectScope();scopes.push(scope);const page=scope.run(()=>useProcessCapaQuery(route,kind));await flush();return {page,route}}

describe('공정 문서 조회는 모든 쓰기 진입과 QA 초안을 격리한다 — fixture',()=>{
 it.each(['capa','effectiveness','completion'])('%s는 서버 쓰기 권한이 true여도 GET만 하고 직접 action은 아무것도 쓰지 않는다',async kind=>{
  storage.set('yield-user:8:yield-capa-evaluation-input:29','QA private draft')
  const inputRead=vi.spyOn(api,'capaEvaluationInput'),inputWrite=vi.spyOn(api,'keepCapaEvaluationInput'),{page}=await load(kind),before=JSON.stringify(page.data.value)
  expect(page.data.value.incident_id).toBe(29);expect(page.readOnly.value).toBe(true)
  expect(page.saveDisabled.value).toBe(true);expect(page.approveDisabled.value).toBe(true)
  expect(page.edit('review_opinion','변경')).toBe(false);expect(page.save()).toBe(false);expect(page.complete()).toBe(false)
  for(const name of ['saveCapaEffectiveness','approveCapaEffectiveness','approveCapaReport','saveCapaPlan','approveCapaPlan','saveCompletionReport','approveCompletionReport'])await expect(api[name](29,{})).rejects.toMatchObject({status:403})
  expect(fetch.mock.calls.every(([,req])=>req.method==='GET')).toBe(true);expect(JSON.stringify(page.data.value)).toBe(before)
  expect(inputRead).not.toHaveBeenCalled();expect(inputWrite).not.toHaveBeenCalled();expect(sessionStorage.setItem).not.toHaveBeenCalled()
 })
 it.each([401,403,404,500,0])('실제 transport 오류 %s를 mock 문서로 대체하지 않고 구분한다',async status=>{
  fetch.mockImplementation(async()=>{if(status===0)throw new TypeError('offline');return new Response(JSON.stringify({detail:'fixture 오류'}),{status})})
  const {page}=await load('capa');expect(page.data.value).toBeNull()
  if(status!==401)expect(page.error.value.status).toBe(status)
  else expect(auth.user).toBeNull()
 })
 it('조회 계층의 빈 자료와 잘못된 문서 envelope를 구분한다',async()=>{
  const read=vi.spyOn(api,'capaReport').mockResolvedValueOnce(null)
  const {page}=await load('capa');expect(page.data.value).toBeNull();expect(page.error.value).toBeNull()
  read.mockRestore();fetch.mockResolvedValueOnce(new Response('{}',{status:200}));await page.reload()
  expect(page.data.value).toBeNull();expect(page.error.value).toBeTruthy()
 })
 it('다른 사용자 state는 API GET 전에 거부하고 QA 입력을 읽지 않는다',async()=>{
  window.history.state={reportQueryTarget:{personId:8,incidentId:29,kind:'capa'}}
  const {page}=await load('capa');expect(page.data.value).toBeNull();expect(page.error.value.message).toContain('연결');expect(fetch).not.toHaveBeenCalled()
 })
 it('사건·제품·문서 불일치는 해당 응답을 표시하지 않는다',async()=>{
  const {page,route}=await load('capa');route.query.docNo='different';await flush();expect(page.data.value).toBeNull();expect(page.error.value.message).toContain('연결')
  delete route.query.docNo;route.params.incidentId='31';await flush();expect(page.data.value).toBeNull()
 })
 it.each([200,401])('같은 세대 오프라인 복구 뒤 늦은 GET %s는 이전 자료·인증을 되살리지 않는다',async status=>{
  const {page}=await load('capa'),wait=deferred(),version=auth.version();fetch.mockReturnValueOnce(wait.promise);const old=page.reload(),signal=fetch.mock.calls.at(-1)[1].signal
  const {ApiError}=await import('./http');transport.authStatus.mockRejectedValueOnce(new ApiError(0,'offline'));await auth.ensure(true);await flush()
  expect(page.data.value).toBeNull();expect(signal.aborted).toBe(true)
  await auth.ensure(true);await flush();expect(auth.version()).toBe(version);expect(page.data.value.capa_no).toBe('CAPA-fixture')
  wait.resolve(new Response(JSON.stringify(status===200?{...capa(),capa_no:'old'}:{detail:'late expired'}),{status}));await old;await flush()
  expect(page.data.value.capa_no).toBe('CAPA-fixture');expect(auth.user.personId).toBe(7)
 })
 it.each([{personId:7,role:'quality'},{personId:9,role:'process'}])('계정/역할 %j 전환은 요청·문서를 숨기고 이전 응답을 버린다',async next=>{
  const {page}=await load('capa'),wait=deferred();fetch.mockReturnValueOnce(wait.promise);const old=page.reload(),signal=fetch.mock.calls.at(-1)[1].signal
  life.profile=next;life.owner=String(next.personId);await auth.ensure(true);await flush();expect(auth.reloading).toBe(true);expect(page.data.value).toBeNull();expect(signal.aborted).toBe(true)
  wait.resolve(new Response(JSON.stringify(capa()),{status:200}));await old;expect(page.data.value).toBeNull()
 })
 it('QA에서 공정으로 복구하는 동안 QA 쓰기 actions·이전 입력을 만들지 않는다',async()=>{
  const {createAuthSession}=await vi.importActual('./auth'),{role}=await import('./role')
  life.profile={personId:7,role:'quality'}
  auth=createAuthSession({real:true,transport,roles:role,owner:()=>life.owner,selectOwner:v=>{life.owner=String(v)},reload:vi.fn()})
  vi.doMock('./auth',()=>({auth}));(await import('./http')).observeAuthentication(auth);await auth.ensure()
  const {page}=await load('effectiveness');expect(page.data.value).toBeNull()
  life.profile={personId:7,role:'process'};life.owner='7';await auth.ensure(true);await flush();expect(auth.reloading).toBe(true);expect(page.data.value).toBeNull()
  expect(sessionStorage.setItem).not.toHaveBeenCalled();expect(fetch).not.toHaveBeenCalled()
 })
 it('로그아웃·이탈은 요청을 취소하고 이전 문서가 다시 노출되지 않는다',async()=>{
  const {page}=await load('completion'),wait=deferred();fetch.mockReturnValueOnce(wait.promise);const task=page.reload(),signal=fetch.mock.calls.at(-1)[1].signal
  await auth.logout();await flush();expect(signal.aborted).toBe(true);expect(page.data.value).toBeNull()
  for(const fn of life.dispose)fn();wait.resolve(new Response(JSON.stringify(completion()),{status:200}));await task;expect(page.data.value).toBeNull()
 })
 it.each([['capa','QaCapaReport'],['effectiveness','QaCapaEvaluation'],['completion','QaCompletionReport']])('%s 기존 화면 setup의 직접 입력·저장/완료 handler도 쓰지 않는다',async(kind,file)=>{
  life.route=routeFor(kind);life.router={push:vi.fn(),replace:vi.fn(async()=>{}),currentRoute:{value:life.route}}
  const component=(await import(`./views/${file}.vue`)).default,scope=vue.effectScope();scopes.push(scope)
  const bindings=scope.run(()=>component.setup({}, {expose:()=>{}}));await flush()
  expect(bindings.data.value.incident_id).toBe(29)
  for(const name of ['editSummary','editOpinion','editDecision'])bindings[name]?.('침범')
  bindings.editRow?.({section:1,key:'조치 내용',value:'침범'});bindings.editCell?.({section:1,table:0,row:0,column:0,value:'침범'})
  await bindings.complete?.();await bindings.save?.()
  expect(fetch.mock.calls.every(([,req])=>req.method==='GET')).toBe(true);expect(sessionStorage.setItem).not.toHaveBeenCalled()
  expect(life.router.push).not.toHaveBeenCalled()
 })
 it.each(['capa','completion'])('%s 공통 편집기·원문도 직접 입력/제출 호출에서 원본과 로컬 업무 상태를 유지한다',async kind=>{
  const {page}=await load(kind),report=structuredClone(vue.toRaw(page.data.value.report))
  report.sections[0].tables=[{columns:['항목','내용'],rows:[['기록','보존']]}]
  life.router={push:vi.fn()};const component=(await import('./components/ReportEditor.vue')).default,scope=vue.effectScope();scopes.push(scope)
  const emit=vi.fn(),props={report,actor:'process',reviewType:kind,managed:true,readOnly:true,previewOnly:false}
  const bindings=scope.run(()=>component.setup(props,{expose:()=>{},emit}));await flush()
  const before=JSON.stringify(bindings.doc.value),first=bindings.doc.value.sections[0].rows[0]
  bindings.inputRow(first,{target:{value:'침범'}},1);bindings.saveRow(first)
  bindings.editCell(0,{row:0,column:1,value:'침범'},1);bindings.editCapaRow({section:1,key:first.k,value:'침범'})
  await bindings.submit();expect(bindings.finished.value).toBe(true);expect(bindings.mode.value).toBe('preview')
  expect(JSON.stringify(bindings.doc.value)).toBe(before);expect(bindings.raw.value.join('\n')).not.toContain('T12:00:00+09:00')
  expect(emit).not.toHaveBeenCalled();expect(life.router.push).not.toHaveBeenCalled();expect(sessionStorage.setItem).not.toHaveBeenCalled()
 })

 it.each([['capa','QaCapaReport'],['effectiveness','QaCapaEvaluation'],['completion','QaCompletionReport']])('%s 공정 화면은 QA 알림 출발 문맥을 사용하지 않고 읽기 전용을 유지한다',async(kind,file)=>{
  window.history.state={notificationDocumentOrigin:{personId:8,role:'quality',incidentId:29,productCode:'0013',batchNo:'851',kind,returnTo:{path:'/qa/reports',query:{product_code:['0013','17']}}}}
  life.route=routeFor(kind);life.router={push:vi.fn(),replace:vi.fn(async()=>{}),currentRoute:{value:life.route}}
  const component=(await import(`./views/${file}.vue`)).default,scope=vue.effectScope();scopes.push(scope)
  const view=scope.run(()=>component.setup({}, {expose:()=>{}}));await flush()
  const back=kind==='effectiveness'?view.back.value:view.entryBack.value
  expect(view.data.value.incident_id).toBe(29);expect(back.to).toEqual({path:'/reports'})
  expect(view.canWrite.value).toBe(false);expect((view.inputReadOnly??view.readOnly).value).toBe(true)
  await view.complete?.();await view.save?.();expect(fetch.mock.calls.every(([,request])=>request.method==='GET')).toBe(true)
  expect(sessionStorage.setItem).not.toHaveBeenCalled();expect(life.router.push).not.toHaveBeenCalled()
 })
 it.each(['capa','effectiveness','completion'].flatMap(kind=>[8,9].map(originPerson=>[kind,originPerson])))('%s QA 화면의 #84 복귀는 현재 사용자 %s·배열 query·행 초점을 검증한다',async(kind,originPerson)=>{
  life.profile={personId:8,role:'quality'};life.owner='8'
  const {createAuthSession}=await vi.importActual('./auth'),{role}=await import('./role')
  auth=createAuthSession({real:true,transport,roles:role,owner:()=>life.owner,selectOwner:v=>{life.owner=String(v)},reload:vi.fn()})
  vi.doMock('./auth',()=>({auth}));(await import('./http')).observeAuthentication(auth);await auth.ensure()
  const query={product_code:['0013','17'],display_status:['완료','CAPA 진행 중'],opened:['incident:29'],limit:'20',offset:'0'}
  window.history.state={notificationDocumentOrigin:{personId:originPerson,role:'quality',incidentId:29,productCode:'0013',batchNo:'851',kind,returnTo:{path:'/qa/reports',query}}}
  life.route=routeFor(kind);life.route.meta.qa=true;delete life.route.meta.processCapaQuery
  life.route.path='/qa/capa/incidents/29/'+({capa:'report',effectiveness:'evaluation',completion:'completion'}[kind])
  life.router={push:vi.fn(),replace:vi.fn(async()=>{}),currentRoute:{value:life.route}}
  const file={capa:'QaCapaReport',effectiveness:'QaCapaEvaluation',completion:'QaCompletionReport'}[kind],component=(await import(`./views/${file}.vue`)).default,scope=vue.effectScope();scopes.push(scope)
  const view=scope.run(()=>component.setup({}, {expose:()=>{}}));await flush()
  const back=kind==='effectiveness'?view.back.value:view.entryBack.value
  expect(view.data.value.incident_id).toBe(29);expect(view.canWrite.value).toBe(true)
  expect(back.to).toEqual(originPerson===8?{path:'/qa/reports',query,state:{reportQueryListFocus:{personId:8,incidentId:29}}}:{path:'/qa/reports'})
  if(kind==='capa')expect(view.completeDisabled.value).toBe(false)
  if(kind==='effectiveness')expect(view.inputReadOnly.value).toBe(false)
  if(kind==='completion')expect(view.readOnly.value).toBe(false)
  expect(fetch.mock.calls.every(([,request])=>request.method==='GET')).toBe(true);expect(life.router.push).not.toHaveBeenCalled()
 })

 it.each([['capa','QaCapaReport'],['effectiveness','QaCapaEvaluation'],['completion','QaCompletionReport']])('%s 공정 표식은 QA 사용자·QA path·쓰기 허용 fixture가 섞여도 QA hook과 버튼을 열지 않는다',async(kind,file)=>{
  const {role}=await import('./role');auth.user={personId:7,role:'quality'};role.login('quality')
  life.route=routeFor(kind);life.route.meta.qa=true;life.route.path='/qa/capa/incidents/29/'+({capa:'report',effectiveness:'evaluation',completion:'completion'}[kind])
  life.router={push:vi.fn(),replace:vi.fn(),currentRoute:{value:life.route}}
  const reads=['capaPlanInput','completionInput','capaEvaluationInput'].map(name=>vi.spyOn(api,name))
  const component=(await import(`./views/${file}.vue`)).default,scope=vue.effectScope();scopes.push(scope)
  const view=scope.run(()=>component.setup({}, {expose:()=>{}}));await flush()
  expect(view.data.value).toBeNull();expect(view.canWrite.value).toBe(false)
  expect((view.readOnly??view.inputReadOnly).value).toBe(true)
  expect(view.showComplete.value).toBe(false)
  if(kind==='capa')expect(view.evaluationLink.value).toBeNull()
  view.editRow?.({section:5,key:'QA 검토 의견',value:'침범'});view.editOpinion?.('침범');await view.save();await view.complete()
  expect(fetch).not.toHaveBeenCalled();for(const read of reads)expect(read).not.toHaveBeenCalled()
  expect(sessionStorage.setItem).not.toHaveBeenCalled();expect(life.router.push).not.toHaveBeenCalled()
 })
 it.each([['capa','QaCapaReport'],['effectiveness','QaCapaEvaluation'],['completion','QaCompletionReport']])('%s QA→공정 역할·경로 전환에서 QA 본문·입력·늦은 응답과 쓰기 권한이 남지 않는다',async(kind,file)=>{
  const {role}=await import('./role');auth.user={personId:7,role:'quality'};role.login('quality')
  life.route=routeFor(kind);life.route.meta.qa=true;delete life.route.meta.processCapaQuery
  life.route.path='/qa/capa/incidents/29/'+({capa:'report',effectiveness:'evaluation',completion:'completion'}[kind])
  life.router={push:vi.fn(),replace:vi.fn(),currentRoute:{value:life.route}}
  const component=(await import(`./views/${file}.vue`)).default,scope=vue.effectScope();scopes.push(scope)
  const view=scope.run(()=>component.setup({}, {expose:()=>{}}));await flush()
  expect(view.data.value.incident_id).toBe(29);expect(view.canWrite.value).toBe(true)
  const wait=deferred();fetch.mockReturnValueOnce(wait.promise);const task=view.reload(),signal=fetch.mock.calls.at(-1)[1].signal
  auth.user={personId:7,role:'process'};role.login('process');life.route.meta.qa=false;life.route.meta.processCapaQuery=kind;life.route.path='/reports/incidents/29/'+kind
  await flush();expect(signal.aborted).toBe(true);expect(view.canWrite.value).toBe(false)
  wait.resolve(new Response(JSON.stringify(kind==='capa'?capa():kind==='completion'?completion():rawEffectiveness()),{status:200}));await task;await flush()
  expect(view.data.value.incident_id).toBe(29);expect((view.readOnly??view.inputReadOnly).value).toBe(true)
  expect(view.showComplete.value).toBe(false)
  if(kind==='capa')expect(view.evaluationLink.value).toBeNull()
  const before=JSON.stringify(view.data.value);await view.save();await view.complete()
  expect(JSON.stringify(view.data.value)).toBe(before);expect(fetch.mock.calls.every(([,req])=>req.method==='GET')).toBe(true)
  expect(life.router.push).not.toHaveBeenCalled()
 })

})
