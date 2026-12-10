import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { rawPlan, approvedRaw, PLAN_STAMP } from '../tools/fixtures/capaPlanWrite'
import { rawCompletion } from '../tools/fixtures/completionWrite'
import { planKey } from './capaPlanFields'

const lifecycle = vi.hoisted(() => ({ dispose: [], owner: '8', person: 8, transport: null }))
vi.mock('vue', async original => ({ ...await original(), onBeforeUnmount: fn => lifecycle.dispose.push(fn) }))
const flush = async () => { for (let i = 0; i < 65; i++) await Promise.resolve() }
const deferred = () => { let resolve; const promise = new Promise(yes => { resolve = yes }); return { promise, resolve } }
const key = planKey('CA-R7-01', 'action_desc')
let auth, vue, api, toast, storage, server, fetch, scopes
const response = data => new Response(JSON.stringify(data), { status: 200 })
beforeEach(async () => {
  lifecycle.owner = '8'; lifecycle.person = 8; scopes = []; storage = new Map(); server = rawPlan()
  vi.stubEnv('VITE_AUTH_MODE', 'real')
  vi.stubEnv('VITE_API_REAL', 'capaEffectiveness,capaActions,capaAction,capaReport,approveCapaReport,completionReport,saveCapaEffectiveness,approveCapaEffectiveness,saveCompletionReport,approveCompletionReport,saveCapaPlan,approveCapaPlan')
  vi.stubGlobal('sessionStorage', { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) })
  vi.stubGlobal('window', { history: { state: { qaIncidentOrigin: { incidentId: 29, path: '/qa/reports', query: { code: '0013', batch: '851' } } } } })
  fetch = vi.fn(async (url, req) => {
    if (url === '/api/v1/completion/29' && req.method === 'GET') { const next = rawCompletion(); next.sections.actions.capa_no = server.capa_no; return response(next) }
    if (!/^\/api\/v1\/capa\/(29|31)(\/approve|\/report\/approve)?$/.test(url)) throw new Error('범위 밖 자동 호출: '+url)
    if (req.method === 'PATCH') {
      const body = JSON.parse(req.body); if (Object.hasOwn(body, 'plan_version')) server.sections.plan.plan_version = body.plan_version
      for (const action of body.actions ?? []) Object.assign(server.sections.plan.actions.find(a => a.action_id === action.action_id), action)
    }
    if (req.method === 'POST' && url.endsWith('/report/approve')) { server.report_approved_at = PLAN_STAMP; server.can_approve_report = false }
    else if (req.method === 'POST') {
      const approved = approvedRaw(); Object.assign(server, { status: approved.status, status_label: approved.status_label, can_edit: false, can_approve: false })
      Object.assign(server.sections.plan, { approved_date: approved.sections.plan.approved_date, approver: approved.sections.plan.approver })
    }
    return response(server)
  })
  vi.stubGlobal('fetch', fetch)
  const { createAuthSession } = await vi.importActual('./auth'); vue = await import('vue')
  lifecycle.transport = { authStatus: vi.fn(async () => ({ authenticated: true })), currentUser: vi.fn(async () => ({ personId: lifecycle.person, role: 'quality' })),
    login: vi.fn(async () => null), logout: vi.fn(async () => { throw new Error('로그아웃 실패') }) }
  auth = createAuthSession({ real: true, transport: lifecycle.transport, roles: vue.reactive({ value: null, login(v) { this.value = v }, clear() { this.value = null } }),
    owner: () => lifecycle.owner, selectOwner: v => { lifecycle.owner = String(v) }, reload: vi.fn() })
  vi.doMock('./auth', () => ({ auth })); ({ api } = await import('./api')); ({ toast } = await import('./toast'))
  vi.spyOn(toast, 'show').mockImplementation(() => {}); (await import('./http')).observeAuthentication(auth)
  await auth.ensure()
})
afterEach(() => {
  for (const fn of lifecycle.dispose.splice(0)) fn()
  for (const scope of scopes) scope.stop()
  vi.doUnmock('./auth'); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules()
})
async function createPage(overrides = {}) {
  const [{ useCapaPlanWrite }, { useCapaFinalReport }] = await Promise.all([import('./useCapaPlanWrite'), import('./useCapaFinalReport')])
  const route = vue.reactive({ path: '/qa/capa/incidents/29/report', meta: { capaFinalReport: true, capaQuery: true, qa: true }, params: { incidentId: '29' }, query: { code: '0013', batch: '851', span: '0' }, ...overrides })
  const router = { currentRoute: { value: route }, push: vi.fn(async target => { router.currentRoute.value = target }) }, scope = vue.effectScope(); scopes.push(scope)
  const page = scope.run(() => { const plan = useCapaPlanWrite(route); return { plan, final: useCapaFinalReport(route, router, plan) } })
  await flush(); return { ...page, route, router }
}
const edit = (page, value) => page.editRow({ section: 1, key, value })

describe('계획·QA 9 공유 GET와 고정 인증 접점 — DOM/브라우저 없음', () => {
  it('실제 보고서 GET은 하나만 공유하고 계획 저장·계획 승인만 실행한 뒤 조치 수행 대기를 표시한다', async () => {
    const { plan, final, router } = await createPage()
    expect(fetch).toHaveBeenCalledTimes(1); expect(plan.phase.value).toBe(true); expect(final.disabled.value).toBe(true)
    expect(plan.editRow({ section: 2, key, value: '우회' })).toBe(false)
    expect(plan.editRow({ section: 1, key: 'CAPA 책임자', value: '우회' })).toBe(false)
    vi.spyOn(api, 'approveQaCapa'); vi.spyOn(api, 'startQaCapa'); vi.spyOn(api, 'reanalyzeQaCapa')
    edit(plan, '실제 ID 기반 입력'); expect(await plan.complete()).toBe(true)
    expect(fetch.mock.calls.map(([url,r])=>[url,r.method])).toEqual([
      ['/api/v1/capa/29','GET'], ['/api/v1/capa/29','GET'], ['/api/v1/capa/29','PATCH'], ['/api/v1/capa/29/approve','POST'], ['/api/v1/capa/29','GET'],
    ])
    expect(plan.phase.value).toBe(true); expect(plan.readOnly.value).toBe(true); expect(plan.completeDisabled.value).toBe(true)
    expect(plan.data.value.status).toBe('CAPA 진행 중'); expect(plan.data.value.sections.tracking.done_count).toBe(0)
    expect(api.approveQaCapa).not.toHaveBeenCalled(); expect(api.startQaCapa).not.toHaveBeenCalled(); expect(api.reanalyzeQaCapa).not.toHaveBeenCalled()
    expect(router.push).not.toHaveBeenCalled(); expect(toast.show).toHaveBeenCalledWith('ok','CAPA 계획을 승인했습니다')
  })
  it('평가 뒤 최종 보고서 단계는 기존 QA 9 경로·권한·다음 완료보고서 이동을 보존한다', async () => {
    server = approvedRaw(); server.status = '완료보고서 작성 중'; server.can_approve_report = true
    const { plan, final, route, router } = await createPage()
    expect(plan.phase.value).toBe(false); expect(final.disabled.value).toBe(false)
    expect(await final.complete()).toBe(true)
    expect(fetch.mock.calls.map(([url,r])=>[url,r.method])).toEqual([
      ['/api/v1/capa/29','GET'], ['/api/v1/capa/29/report/approve','POST'], ['/api/v1/capa/29','GET'], ['/api/v1/completion/29','GET'],
    ])
    expect(router.push).toHaveBeenCalledWith({path:'/qa/capa/incidents/29/completion',query:{...route.query},state:window.history.state})
  })
  it('완료 사건은 계획과 최종 승인을 모두 잠그며 단순 열람에서 요청·이동을 추가하지 않는다', async () => {
    server = approvedRaw(); server.status = '완료'; server.report_approved_at = PLAN_STAMP
    const { plan, final, router } = await createPage()
    expect(plan.phase.value).toBe(false); expect(final.disabled.value).toBe(true); expect(plan.readOnly.value).toBe(true)
    expect(await plan.complete()).toBe(false); expect(await final.complete()).toBe(false); expect(fetch).toHaveBeenCalledTimes(1)
    expect(router.push).not.toHaveBeenCalled(); expect(toast.show).not.toHaveBeenCalled()
  })
  it('동일 사용자 조용한 재확인은 계획 입력과 세대를 유지하고 자동 쓰기하지 않는다', async () => {
    const { plan } = await createPage(), wait = deferred(); edit(plan,'복원 입력')
    lifecycle.transport.currentUser.mockReturnValueOnce(wait.promise); const checking = auth.ensure(true)
    expect(plan.data.value.incident_id).toBe(29); expect(plan.state.value.values[key]).toBe('복원 입력'); expect(storage.has('yield-user:8:yield-capa-plan-input:29')).toBe(true)
    wait.resolve({personId:8,role:'quality'}); await checking; await flush()
    expect(plan.state.value.values[key]).toBe('복원 입력'); expect(plan.data.value.sections.plan.plan_version).toBe('revA')
    expect(fetch.mock.calls.every(([,r])=>r.method==='GET')).toBe(true)
  })
  it('실패한 로그아웃 복구에서도 미저장 입력을 유지하고 자동 저장하지 않는다', async () => {
    const { plan } = await createPage(); edit(plan,'로그아웃 전')
    await expect(auth.logout()).rejects.toThrow('로그아웃'); await flush()
    expect(plan.state.value.values[key]).toBe('로그아웃 전'); expect(fetch.mock.calls.every(([,r])=>r.method==='GET')).toBe(true)
  })
  it('PATCH 401 인증 만료 후 복구는 입력을 보존하며 쓰기를 자동 재전송하지 않는다', async () => {
    const { plan } = await createPage(); edit(plan,'401 보존')
    fetch.mockImplementationOnce(async()=>response(server)).mockResolvedValueOnce(new Response(JSON.stringify({detail:'인증 만료'}),{status:401}))
    expect(await plan.save()).toBe(false); expect(auth.user).toBeNull()
    await auth.ensure(true); await flush(); expect(plan.state.value.values[key]).toBe('401 보존')
    expect(fetch.mock.calls.filter(([,r])=>r.method==='PATCH')).toHaveLength(1); expect(fetch.mock.calls.filter(([,r])=>r.method==='POST')).toHaveLength(0)
  })
  it('다른 계정은 새 문서 재로딩까지 감추고 사용자별 계획 입력을 격리한다', async () => {
    const { plan } = await createPage(); edit(plan,'사용자8 사건29')
    lifecycle.person=9;lifecycle.owner='9';await auth.ensure(true);await flush()
    expect(auth.reloading).toBe(true); expect(plan.data.value).toBeNull(); expect(plan.readOnly.value).toBe(true)
    expect(plan.completeDisabled.value).toBe(true);expect(api.capaPlanInput(8,29).values[key]).toBe('사용자8 사건29')
    expect(api.capaPlanInput(9,29)).toBeNull();expect(api.capaPlanInput(8,31)).toBeNull()
  })
  it('같은 사용자의 사건 변경은 입력을 격리하고 원래 사건 재진입에만 복원한다',async()=>{
    const { plan,route } = await createPage();edit(plan,'사건29 보존')
    server=rawPlan({incident_id:31});route.params.incidentId='31';await flush();expect(plan.state.value.values[key]).toBe('CA-R7-01 조치')
    server=rawPlan();route.params.incidentId='29';await flush();expect(plan.state.value.values[key]).toBe('사건29 보존')
  })
  it.each(['PATCH','POST'])('계정 변경 중 늦은 %s 응답은 상태·이동·toast에 반영하지 않는다',async method=>{
    const { plan,router }=await createPage(),wait=deferred();if(method==='PATCH')edit(plan,'이전 계정 입력')
    fetch.mockImplementationOnce(async()=>response(server)).mockReturnValueOnce(wait.promise)
    const task=method==='PATCH'?plan.save():plan.complete();await flush();const signal=fetch.mock.calls.at(-1)[1].signal
    lifecycle.person=9;lifecycle.owner='9';await auth.ensure(true);await flush();wait.resolve(response(approvedRaw()))
    expect(await task).toBe(false);expect(signal.aborted).toBe(true);expect(auth.reloading).toBe(true);expect(plan.data.value).toBeNull()
    expect(router.push).not.toHaveBeenCalled();expect(toast.show).not.toHaveBeenCalled()
  })
  it('화면 이탈·재로딩에 입력을 복원하고 기존 평가·완료보고서 입력은 보존한다',async()=>{
    const { plan }=await createPage();edit(plan,'새 문서 복원')
    api.keepCapaEvaluationInput(8,29,{value:'평가 보존'});api.keepCompletionInput(8,29,{value:'완료 보존'})
    for(const fn of lifecycle.dispose.splice(0))fn();for(const scope of scopes.splice(0))scope.stop()
    const restored=await createPage();expect(restored.plan.state.value.values[key]).toBe('새 문서 복원')
    expect(api.capaEvaluationInput(8,29)).toEqual({value:'평가 보존'});expect(api.completionInput(8,29)).toEqual({value:'완료 보존'})
    expect(fetch.mock.calls.every(([,r])=>r.method==='GET')).toBe(true)
  })
  it('복원 중 버전 변경은 입력을 보존하고 직접 검토를 기다린다',async()=>{
    const { plan }=await createPage();edit(plan,'이전 버전 입력')
    for(const fn of lifecycle.dispose.splice(0))fn();for(const scope of scopes.splice(0))scope.stop()
    server.sections.plan.plan_version='server2';const restored=await createPage()
    expect(restored.plan.state.value.needsReview).toBe(true);expect(restored.plan.state.value.values[key]).toBe('이전 버전 입력')
    expect(restored.plan.saveLabel.value).toBe('다시 불러오기');expect(await restored.plan.complete()).toBe(false)
  })
  it('권한·단계가 바뀌어도 남은 계획 입력을 QA 9 본문으로 바꾸거나 버리지 않는다',async()=>{
    const { plan }=await createPage();edit(plan,'보존 계획')
    server=approvedRaw();server.status='완료보고서 작성 중';server.can_approve_report=true
    await plan.reload();expect(plan.phase.value).toBe(true);expect(plan.state.value.values[key]).toBe('보존 계획')
    expect(plan.readOnly.value).toBe(true);expect(plan.form.value.error).toContain('보존')
  })
  it('저장소 장애는 현재 입력과 복원 한계를 기존 오류 위치에 남긴다',async()=>{
    const { plan }=await createPage();sessionStorage.setItem=()=>{throw new Error('저장소 불가')};edit(plan,'메모리 보존')
    expect(plan.state.value.values[key]).toBe('메모리 보존');expect(plan.form.value.error).toContain('재로딩 시 복원할 수 없습니다')
  })
})


describe('7d59990 계획 통합 접점 — fixture 전용',()=>{
  it.each(['process','nonQaRoute'])('%s는 서버 권한이 true여도 계획/QA9 actions를 만들지 않는다',async kind=>{
    if(kind==='process')auth.user.role='process'
    const {plan,final}=await createPage(kind==='nonQaRoute'?{path:'/reports/incidents/29/capa',meta:{capaFinalReport:true}}:{})
    expect(plan.readOnly.value).toBe(true);expect(final.disabled.value).toBe(true)
    edit(plan,'우회');await plan.save();await plan.complete();await final.complete()
    expect(fetch).not.toHaveBeenCalled();expect(storage.size).toBe(0)
  })
  it.each(['PATCH','POST'])('같은 인증 버전 복구 후에도 이전 %s 응답은 입력·승인·알림을 바꾸지 않는다',async method=>{
    const {plan,router}=await createPage(),wait=deferred(),version=auth.version()
    if(method==='PATCH')edit(plan,'복구 보존 입력');fetch.mockImplementationOnce(async()=>response(server)).mockReturnValueOnce(wait.promise)
    const task=method==='PATCH'?plan.save():plan.complete();await flush()
    const signal=fetch.mock.calls.at(-1)[1].signal
    auth.recoveryError=new Error('인증 일시 중단');await flush()
    expect(plan.data.value).toBeNull();expect(signal.aborted).toBe(true);await plan.save();await plan.complete()
    auth.recoveryError=null;await flush();expect(auth.version()).toBe(version)
    wait.resolve(response(approvedRaw()));expect(await task).toBe(false)
    expect(plan.state.value.values[key]).toBe(method==='PATCH'?'복구 보존 입력':'CA-R7-01 조치');expect(plan.data.value.status).toBe('CAPA 보고서 작성 중')
    expect(router.push).not.toHaveBeenCalled();expect(toast.show).not.toHaveBeenCalled()
    expect(fetch.mock.calls.filter(([,req])=>req.method===method)).toHaveLength(1)
  })
  it('공유 계획 GET 위 QA9의 늦은 승인도 인증 중단/복구 뒤 이동하지 않는다',async()=>{
    server=approvedRaw();server.status='완료보고서 작성 중';server.can_approve_report=true
    const {final,router}=await createPage(),wait=deferred()
    fetch.mockReturnValueOnce(wait.promise);const task=final.complete();await flush()
    auth.recoveryError=new Error('중단');await flush();expect(final.disabled.value).toBe(true)
    auth.recoveryError=null;await flush()
    const approved=structuredClone(server);approved.report_approved_at=PLAN_STAMP;approved.can_approve_report=false
    wait.resolve(response(approved));expect(await task).toBe(false)
    expect(router.push).not.toHaveBeenCalled();expect(toast.show).not.toHaveBeenCalled()
    expect(fetch.mock.calls.filter(([,req])=>req.method==='POST')).toHaveLength(1)
  })
  it.each([8,9])('계획 승인 전후에도 #84 사용자 %s의 배열 query·행 초점 복귀를 보존한다',async personId=>{
    const query={product_code:['0013','17'],display_status:['CAPA 진행 중','완료'],opened:['incident:29'],limit:'20',offset:'0'}
    window.history.state={notificationDocumentOrigin:{personId,role:'quality',incidentId:29,productCode:'0013',batchNo:'851',kind:'capa',returnTo:{path:'/qa/reports',query}}}
    const {plan,router}=await createPage(),{notificationCapaBack}=await import('./notificationCapaNavigation')
    const origin=JSON.stringify(window.history.state);expect(await plan.complete()).toBe(true)
    const back=notificationCapaBack(plan.data.value,window.history.state,auth.user)
    expect(back.to).toEqual(personId===8?{path:'/qa/reports',query,state:{reportQueryListFocus:{personId:8,incidentId:29}}}:{path:'/qa/reports'})
    expect(JSON.stringify(window.history.state)).toBe(origin);expect(router.push).not.toHaveBeenCalled()
  })
  it('기존 한국시간 본문 표시와 계획 버전/허용 필드 PATCH 원본을 분리한다',async()=>{
    const {plan}=await createPage(),original=JSON.stringify(server)
    expect(JSON.stringify(plan.form.value.report)).not.toContain('T14:00:00')
    expect(JSON.stringify(server)).toBe(original);edit(plan,'계획 저장')
    expect(await plan.save()).toBe(true)
    expect(JSON.parse(fetch.mock.calls.find(([,req])=>req.method==='PATCH')[1].body)).toEqual({actions:[{action_id:'CA-R7-01',action_desc:'계획 저장'}]})
  })
})
