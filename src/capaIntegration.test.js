import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const lifecycle = vi.hoisted(() => ({ dispose: [], owner: '8', person: 8, transport: null }))
vi.mock('vue', async original => ({ ...await original(), onBeforeUnmount: fn => lifecycle.dispose.push(fn) }))
const stamp = '2026-12-09T15:00:00+09:00'
const raw = () => ({ incident_id: 29, capa_id: 84, capa_no: 'CAPA-integration-fixture', status: '완료보고서 작성 중', status_label: '최종 검토 중',
  updated_at: stamp, can_edit: false, can_approve: false, can_approve_report: true, report_approved_at: null, missing_fields: [], documents: [],
  sections: { plan: { capa_no: 'CAPA-integration-fixture', product_code: '0013', batch_no: '851', root_causes: [], actions: [] },
    tracking: { actions: [] }, effectiveness: { overall_judgment: '효과적', approved_at: stamp } } })
const complete = () => ({ incident_id: 29, completion_no: 'CR-integration-fixture', status: '완료보고서 작성 중', status_label: '작성 중', updated_at: stamp,
  can_edit: true, can_approve: true, missing_fields: [], documents: [], sections: {
    basic: { completion_no: 'CR-integration-fixture', product_code: '0013', batch_no: '851' }, yield_detail: {}, causes: { root_causes: [] },
    actions: { capa_no: 'CAPA-integration-fixture', actions: [] }, qa_review: { final_disposition: null, qa_review_comment: null } } })
const deferred = () => { let resolve; const promise = new Promise(yes => { resolve = yes }); return { promise, resolve } }
const flush = async () => { for (let i = 0; i < 65; i++) await Promise.resolve() }
const response = (data, status = 200) => new Response(JSON.stringify(data), { status })
let auth, vue, api, toast, ApiError, server, fetch, scopes
beforeEach(async () => {
  lifecycle.owner = '8'; lifecycle.person = 8; server = raw(); scopes = []
  vi.stubEnv('VITE_AUTH_MODE', 'real'); vi.stubEnv('VITE_REPORT_QUERY_MODE', 'real'); vi.stubEnv('VITE_NOTIFICATION_API', 'real'); vi.stubEnv('VITE_RCA_READ_API', 'real')
  vi.stubEnv('VITE_API_REAL', 'capaEffectiveness,capaActions,capaAction,capaReport,approveCapaReport,completionReport,incidentReport')
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() })
  vi.stubGlobal('window', { history: { state: { qaIncidentOrigin: { incidentId: 29, path: '/qa/reports', query: { batch: '851' } } } } })
  fetch = vi.fn(async (url, req) => {
    if (url === '/api/v1/completion/29' && req.method === 'GET') return response(complete())
    if (!/^\/api\/v1\/capa\/(29|31)(\/report\/approve)?$/.test(url)) throw new Error('범위 밖 fixture 요청: '+url)
    if (req.method === 'POST') { server.report_approved_at = stamp; server.can_approve_report = false }
    return response(server)
  }); vi.stubGlobal('fetch', fetch)
  const { createAuthSession } = await vi.importActual('./auth'); vue = await import('vue')
  lifecycle.transport = { authStatus: vi.fn(async () => ({ authenticated: true })), currentUser: vi.fn(async () => ({ personId: lifecycle.person, role: 'quality' })),
    login: vi.fn(async () => null), logout: vi.fn(async () => { throw new Error('로그아웃 실패') }) }
  auth = createAuthSession({ real: true, transport: lifecycle.transport, roles: vue.reactive({ value: null, login(v) { this.value = v }, clear() { this.value = null } }),
    owner: () => lifecycle.owner, selectOwner: v => { lifecycle.owner = String(v) }, reload: vi.fn() })
  vi.doMock('./auth', () => ({ auth }))
  ;({ api } = await import('./api')); ({ toast } = await import('./toast'))
  const http = await import('./http'); ApiError = http.ApiError; http.observeAuthentication(auth)
  vi.spyOn(toast, 'show').mockImplementation(() => {}); await auth.ensure()
})
afterEach(() => {
  for (const fn of lifecycle.dispose.splice(0)) fn()
  for (const scope of scopes) scope.stop()
  vi.doUnmock('./auth'); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules()
})
async function pageFor() {
  const { useCapaFinalReport } = await import('./useCapaFinalReport')
  const route = vue.reactive({ path: '/qa/capa/incidents/29/report', meta: { capaFinalReport: true, qa: true }, params: { incidentId: '29' }, query: { code: '0013', batch: '851' } })
  const router = { currentRoute: {value:route}, push: vi.fn(async target => {router.currentRoute.value=target}) }, scope = vue.effectScope(); scopes.push(scope)
  const page = scope.run(() => useCapaFinalReport(route, router)); await flush()
  return { page, route, router }
}

describe('고정 develop 인증 복구와 D QA 9의 통합 경합 — fixture 전용', () => {
  it('동일 사용자 재확인은 세대·화면·GET을 유지하고 QA 9만 본문 없이 승인한다', async () => {
    const { page, router, route } = await pageFor(), version = auth.version(), data = page.data.value
    await auth.ensure(true); await flush()
    expect(auth.version()).toBe(version); expect(page.data.value).toBe(data); expect(fetch).toHaveBeenCalledTimes(1)
    expect(await page.complete()).toBe(true)
    expect(fetch.mock.calls.map(([url, req]) => [url, req.method, req.body])).toEqual([
      ['/api/v1/capa/29','GET',undefined], ['/api/v1/capa/29/report/approve','POST',undefined],
      ['/api/v1/capa/29','GET',undefined], ['/api/v1/completion/29','GET',undefined],
    ])
    expect(router.push).toHaveBeenCalledWith({path:'/qa/capa/incidents/29/completion',query:{...route.query},state:window.history.state})
  })
  it.each([200,401])('동일 세대 오프라인 복구 뒤 이전 GET %s는 새 화면·인증을 바꾸지 않는다', async status => {
    const { page } = await pageFor(), wait = deferred(), version = auth.version()
    fetch.mockReturnValueOnce(wait.promise); const reading = page.reload(), signal = fetch.mock.calls.at(-1)[1].signal
    lifecycle.transport.authStatus.mockRejectedValueOnce(new ApiError(0,'오프라인'))
    await auth.ensure(true); await flush(); expect(auth.recoverable).toBe(true); expect(page.state.server).toBeNull(); expect(signal.aborted).toBe(true)
    await auth.ensure(true); await flush(); expect(auth.version()).toBe(version); expect(page.state.server.capa_no).toBe(server.capa_no)
    wait.resolve(status===200?response({...server,report_approved_at:stamp}):response({detail:'이전 요청 만료'},401)); await reading; await flush()
    expect(auth.user.personId).toBe(8); expect(auth.recoverable).toBe(false); expect(page.state.server.report_approved_at).toBeNull()
  })
  it('오프라인 인증 중단 중 서버 승인 완료·늦은 응답은 복구 후 GET만 확인하며 이동·toast를 만들지 않는다', async () => {
    const { page, router } = await pageFor(), wait = deferred(), version = auth.version()
    fetch.mockReturnValueOnce(wait.promise); const posted = page.complete(), signal = fetch.mock.calls.at(-1)[1].signal
    lifecycle.transport.authStatus.mockRejectedValueOnce(new ApiError(0,'오프라인'))
    await auth.ensure(true); await flush(); expect(signal.aborted).toBe(true); expect(page.state.server).toBeNull()
    server.report_approved_at = stamp; server.can_approve_report = false
    await auth.ensure(true); await flush(); expect(auth.version()).toBe(version); expect(page.disabled.value).toBe(true)
    wait.resolve(response(server)); expect(await posted).toBe(false)
    expect(fetch.mock.calls.filter(([,r])=>r.method==='POST')).toHaveLength(1)
    expect(router.push).not.toHaveBeenCalled(); expect(toast.show).not.toHaveBeenCalled()
  })
  it('실패한 로그아웃 복구는 같은 사용자 자료를 GET으로 다시 받고 늦은 승인을 버린다', async () => {
    const { page, router } = await pageFor(), wait = deferred()
    fetch.mockReturnValueOnce(wait.promise); const posted = page.complete()
    await expect(auth.logout()).rejects.toThrow('로그아웃'); await flush()
    expect(auth.user.personId).toBe(8); expect(page.state.server.report_approved_at).toBeNull()
    wait.resolve(response({...server,report_approved_at:stamp})); expect(await posted).toBe(false); expect(router.push).not.toHaveBeenCalled()
  })
  it('다른 계정 확인은 문서 재로딩 계약을 지키고 이전 승인·이동·toast를 차단한다', async () => {
    const { page, router } = await pageFor(), wait = deferred()
    fetch.mockReturnValueOnce(wait.promise); const posted = page.complete(), signal = fetch.mock.calls.at(-1)[1].signal
    lifecycle.person=9;lifecycle.owner='9';await auth.ensure(true);await flush()
    expect(auth.reloading).toBe(true); expect(signal.aborted).toBe(true); expect(page.state.server).toBeNull()
    wait.resolve(response({...server,report_approved_at:stamp}));expect(await posted).toBe(false);expect(router.push).not.toHaveBeenCalled();expect(toast.show).not.toHaveBeenCalled()
  })
  it('승인 재조회 대기 중 사건 전환은 다음 보고서 GET·이동을 차단한다',async()=>{
    const { page,route,router }=await pageFor(),wait=deferred()
    fetch.mockImplementationOnce(async()=>{server.report_approved_at=stamp;server.can_approve_report=false;return response(server)}).mockReturnValueOnce(wait.promise)
    const task=page.complete();await flush();const old=fetch.mock.calls.at(-1)
    server={...raw(),incident_id:31};route.params.incidentId='31';await flush();expect(old[1].signal.aborted).toBe(true)
    wait.resolve(response({...raw(),report_approved_at:stamp}));expect(await task).toBe(false)
    expect(page.state.server.incident_id).toBe(31);expect(router.push).not.toHaveBeenCalled();expect(fetch.mock.calls.some(([u])=>u.includes('/completion/'))).toBe(false)
  })
  it('알림·목록·RCA GET SSE와 기존 POST 스트림은 공존하며 독립적으로 종료·취소된다',async()=>{
    const channels=new Map()
    fetch.mockImplementation(async(url,req)=>{
      let controller
      const canceled=vi.fn(),body=new ReadableStream({start(c){controller=c},cancel:canceled})
      req.signal.addEventListener('abort',()=>{try{controller.error(req.signal.reason)}catch{/* 이미 종료됨 */}},{once:true})
      channels.set(url,{controller,req,canceled,body})
      return new Response(body,{status:200,headers:{'Content-Type':'text/event-stream'}})
    })
    const controls=Array.from({length:4},()=>new AbortController()),events=Array.from({length:4},()=>vi.fn())
    const {stream}=await import('./sse')
    const jobs=[api.notificationEvents({onEvent:events[0]},{signal:controls[0].signal}),api.incidentEvents({onChange:events[1]},{signal:controls[1].signal}),
      api.rcaEvents(29,events[2],{signal:controls[2].signal}),stream('/fixture-post-stream',{fixture:true},events[3],{signal:controls[3].signal})].map(p=>p.catch(e=>e))
    await flush();expect(channels.size).toBe(4)
    const post=channels.get('/api/v1/fixture-post-stream'),encode=new TextEncoder()
    post.controller.enqueue(encode.encode('data: {"type":"token","content":"fixture"}\n\ndata: [DONE]\n\n'))
    expect(await jobs[3]).toBe(true);expect(events[3]).toHaveBeenCalledWith({type:'token',content:'fixture'})
    expect([...channels.values()].filter(c=>c.req.method==='GET').every(c=>!c.req.signal.aborted)).toBe(true)
    controls.slice(0,3).forEach(c=>c.abort());await Promise.all(jobs.slice(0,3))
    expect(events[0]).not.toHaveBeenCalled();expect(events[1]).not.toHaveBeenCalled();expect(events[2]).not.toHaveBeenCalled()
    expect([...channels.values()].filter(c=>c.req.method==='GET').every(c=>c.req.signal.aborted&&!c.body.locked)).toBe(true)
    expect(fetch.mock.calls.map(([u,r])=>[u,r.method])).toEqual([
      ['/api/v1/notifications/events','GET'],['/api/v1/incidents/events','GET'],['/api/v1/rca/29/events','GET'],['/api/v1/fixture-post-stream','POST'],
    ])
  })
})
