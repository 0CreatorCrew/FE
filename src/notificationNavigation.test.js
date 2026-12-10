import { createRouter, createMemoryHistory } from 'vue-router'
import { toast } from './toast'
import { createNotificationReentry, notificationReentry } from './notificationReentry'
import { afterEach, expect, it, vi } from 'vitest'
import { notificationDocumentTarget, captureNotificationNavigation } from './notificationNavigation'
import { incidentRouteIdentity, serverIncidentBack } from './incidentReportNavigation'
import { readIncidentReport } from './incidentReportData'
import { incidentResponse } from '../tools/fixtures/incidentReport'

const owner = { personId: 7, role: 'process' }
const notice = changes => ({ id: 91, recipientId: 7, read: true, target: { orderId: 12, batchNo: 'LOT-0007', stepNo: 3, incidentId: 27, report: 'incident', ...changes } })
const incident = { incidentId: 27, incidentNo: 'INC-SERVER-27', productCode: '0017', batchNo: 'LOT-0007', orderId: 12, stepNo: 3 }
const report = () => readIncidentReport(incidentResponse(), { incidentId: 27 })
function setup() {
  const api = { notificationBatch: vi.fn(async () => ({ orderId: 12, batchNo: 'LOT-0007', productCode: '0017' })),
    incidents: vi.fn(async q => ({ items: [incident], total: 1, limit: 100, offset: q.offset })), incidentReport: vi.fn(async () => report()) }
  const router = { resolve: vi.fn(target => ({ matched: [{ path: '/reports/incidents/:incidentId(\\d+)/incident', meta: { serverIncident: true, qa: target.path.startsWith('/qa/') } }] })) }
  const signal = new AbortController().signal
  return { api, router, options: { signal }, resolve: (item = notice(), user = owner, origin = { path: '/reports', query: { q: '717', product_code: ['13','17'], opened: ['incident:27'] } }) => notificationDocumentTarget(api, router, item, user, origin, { signal }, true) }
}
afterEach(() => { vi.unstubAllEnvs(); vi.resetModules() })
it.each(['process','quality'])('%s는 실제 사건 경로와 사용자별 배열 query 복귀를 만든다', async role => {
  vi.stubEnv('VITE_API_REAL','incidentReport'); vi.resetModules()
  const { notificationDocumentTarget: resolve } = await import('./notificationNavigation')
  const { api,router,options } = setup(), user = { ...owner,role }, origin = { path: role==='quality'?'/qa/reports':'/reports', query: { q:'717',display_status:['완료','RCA 진행 중'],product_code:['17','13'],opened:['incident:27'],limit:'50',offset:'0' } }
  const target = await resolve(api,router,notice(),user,origin,options,true)
  expect(target.path).toBe(`${role==='quality'?'/qa':''}/reports/incidents/27/incident`)
  expect(target.query).toEqual({ code:'0017',batch:'LOT-0007',docNo:'INC-SERVER-27' })
  const route = { params:{incidentId:'27'},query:target.query,meta:{qa:role==='quality'} }
  expect(incidentRouteIdentity(route,target.state,7)).toMatchObject({incidentId:'27',code:'0017'})
  expect(serverIncidentBack(report(),route,target.state,7).to).toMatchObject({path:origin.path,query:origin.query,state:{reportQueryListFocus:{personId:7,incidentId:27}}})
  expect(() => incidentRouteIdentity(route,target.state,8)).toThrow('계정')
})
it('null 사건은 대표 card ID 대신 정확한 배치·공정의 단일 담당 사건을 확인한다', async () => {
  vi.stubEnv('VITE_API_REAL','incidentReport'); vi.resetModules()
  const { notificationDocumentTarget: resolve } = await import('./notificationNavigation'), {api,router,options}=setup()
  const result=await resolve(api,router,notice({incidentId:null}),owner,{path:'/monitoring',query:{code:'0017',span:'3'}},options,true)
  expect(result.path).toContain('/27/incident')
  expect(result.state.incidentReportOrigin.personId).toBe(7)
  expect(api.incidents).toHaveBeenCalledWith({q:'LOT-0007',product_code:['0017'],limit:100,offset:0},options)
  expect(() => incidentRouteIdentity({params:{incidentId:'27'},query:{}},result.state,8)).toThrow('계정')
})
it.each(['rca','capa','effectiveness','completion','unknown',null])('%s는 mock/안내/결과/진행 화면으로 우회하지 않는다', async kind => {
  const {api,router,resolve}=setup()
  expect(await resolve(notice({report:kind}))).toBeNull()
  expect(api.notificationBatch).not.toHaveBeenCalled(); expect(router.resolve).not.toHaveBeenCalled()
})
it.each([{incidentId:0},{incidentId:'27'},{incidentId:NaN},{stepNo:0},{orderId:91},{batchNo:''}])('잘못되거나 누락된 식별자는 연결하지 않는다: %j', async change => {
  const {resolve}=setup(); await expect(resolve(notice(change))).rejects.toThrow('식별자')
})
it('수신자·배치·사건·제품·공정 불일치와 다중 사건을 거부한다', async () => {
  for(const field of ['recipient','batch','incident','product','step','multiple']) {
    const {api,resolve}=setup(); let item=notice()
    if(field==='recipient') item={...item,recipientId:8}
    if(field==='batch') api.notificationBatch.mockResolvedValue({orderId:99,batchNo:'LOT-0007',productCode:'0017'})
    if(['incident','product','step'].includes(field)) api.incidents.mockResolvedValue({items:[{...incident,...field==='incident'?{incidentId:28}:field==='product'?{productCode:'0013'}:{stepNo:4}}],total:1,limit:100,offset:0})
    if(field==='multiple') {item=notice({incidentId:null});api.incidents.mockResolvedValue({items:[incident,{...incident,incidentId:28}],total:2,limit:100,offset:0})}
    await expect(resolve(item)).rejects.toThrow('식별자')
  }
})
it('페이지를 끝까지 대조하고 빈/반복 페이지·다른 보고서 응답·없는 실제 route를 거부한다', async () => {
  const {api,router,resolve}=setup()
  api.incidents.mockResolvedValueOnce({items:[{...incident,stepNo:4}],total:101,limit:100,offset:0}).mockResolvedValueOnce({items:[incident],total:101,limit:100,offset:100})
  router.resolve.mockReturnValue({matched:[{path:'/:rest(.*)*',meta:{missing:true}}]})
  expect(await resolve()).toBeNull();expect(api.incidents).toHaveBeenCalledTimes(2)
  api.incidents.mockResolvedValue({items:[],total:1,limit:100,offset:0});await expect(resolve()).rejects.toThrow('식별자')
  api.incidents.mockResolvedValue({items:[incident],total:1,limit:100,offset:0});api.incidentReport.mockResolvedValue({...report(),batch:'wrong'})
  await expect(resolve()).rejects.toThrow('식별자')
})
it('모드가 꺼졌으면 실제 라우트처럼 resolve되더라도 연결하지 않는다', async () => {
  const {api,router,options}=setup()
  expect(await notificationDocumentTarget(api,router,notice(),owner,{path:'/reports'},options,false)).toBeNull()
  expect(api.incidents).not.toHaveBeenCalled()
})
it('capture는 출발 배열을 복사하고 계정·역할·인증·패널·출발 경로 변화를 막는다', async () => {
  const {api,router}=setup(), route={path:'/reports',fullPath:'/reports?q=717',query:{q:'717',product_code:['13','17']}}, session={status:'ready',user:{personId:7,role:'process'},version:()=>1}
  const nav=captureNotificationNavigation(api,router,session,route,()=>true,'ready')
  expect(nav.valid()).toBe(true)
  route.fullPath='/monitoring';expect(nav.valid()).toBe(false)
  route.fullPath='/reports?q=717';session.user.role='quality';expect(nav.current()).toBe(false)
  session.user.role='process';session.pending=true;expect(nav.valid()).toBe(false)
  session.pending=false;session.recoverable=true;expect(nav.valid()).toBe(false)
})
it('router 실패·redirect는 성공으로 처리하지 않고 오래된 이동은 push하지 않는다', async () => {
  const {api,router}=setup(), route={path:'/reports',fullPath:'/reports',query:{}}, session={status:'ready',user:owner,version:()=>1}
  router.push=vi.fn(async()=>({type:4}));router.currentRoute={value:{path:'/reports'}}
  const nav=captureNotificationNavigation(api,router,session,route,()=>true,'ready')
  await expect(nav.navigate({path:'/reports/incidents/27/incident'})).rejects.toThrow('이동하지 못')
  session.status='error';expect(await nav.navigate({path:'/reports/incidents/27/incident'})).toBe(false)
  expect(router.push).toHaveBeenCalledTimes(1)
})

it('실제 보고서 문서가 unavailable이면 본문 사본만으로 이동하지 않는다', async () => {
  const {api,resolve}=setup()
  const unavailable=report();unavailable.serverIncident.documents[0].available=false
  api.incidentReport.mockResolvedValue(unavailable)
  expect(await resolve()).toBeNull()
})


it.each(['process', 'quality'])('%s의 null 공정은 확정 사건 ID·주문·제품·배치·문서 일치로만 연결한다 (계약 fixture)', async role => {
  vi.stubEnv('VITE_API_REAL', 'incidentReport'); vi.resetModules()
  const { notificationDocumentTarget: resolve } = await import('./notificationNavigation')
  const f = setup(), user = { ...owner, role }
  f.api.incidents.mockResolvedValue({ items: [{ ...incident, incidentId: 28, stepNo: 4 }, incident], total: 2, limit: 100, offset: 0 })
  const destination = await resolve(f.api, f.router, notice({ stepNo: null }), user, { path: role === 'quality' ? '/qa/reports' : '/reports', query: {} }, f.options, true)
  expect(destination.path).toBe(`${role === 'quality' ? '/qa' : ''}/reports/incidents/27/incident`)
  expect(f.api.incidentReport.mock.calls[0][0].incidentId).toBe(27)
})
it.each([1, 2])('공정·사건 모두 null이면 후보 %s건이어도 배치 검색으로 임의 사건을 고르지 않는다', async count => {
  const f = setup(); f.api.incidents.mockResolvedValue({ items: Array.from({ length: count }, (_, i) => ({ ...incident, incidentId: 27 + i })), total: count, limit: 100, offset: 0 })
  expect(await f.resolve(notice({ stepNo: null, incidentId: null }))).toBeNull()
  expect(f.api.notificationBatch).not.toHaveBeenCalled(); expect(f.api.incidents).not.toHaveBeenCalled(); expect(f.api.incidentReport).not.toHaveBeenCalled()
})
it.each(['orderId', 'productCode', 'batchNo', 'incidentId', 'stepNo'])('공정 null이어도 확정 사건의 %s 관계 오류는 거부한다', async field => {
  const f = setup(), wrong = { ...incident, [field]: ['orderId', 'incidentId'].includes(field) ? 99 : field === 'stepNo' ? 0 : '다른 값' }
  f.api.incidents.mockResolvedValue({ items: [wrong], total: 1, limit: 100, offset: 0 })
  await expect(f.resolve(notice({ stepNo: null }))).rejects.toThrow('식별자'); expect(f.api.incidentReport).not.toHaveBeenCalled()
})
it.each([undefined, 0, -1, 1.5, NaN, '3', {}])('잘못된 공정 %s는 명시적 null과 구분한다', async stepNo => {
  const f = setup(); await expect(f.resolve(notice({ stepNo }))).rejects.toThrow('식별자'); expect(f.api.notificationBatch).not.toHaveBeenCalled()
})
it.each([undefined, 0, -1, NaN, '27'])('공정 null이어도 잘못된 사건 %s는 거부한다', async incidentId => {
  const f = setup(); await expect(f.resolve(notice({ stepNo: null, incidentId }))).rejects.toThrow('식별자'); expect(f.api.notificationBatch).not.toHaveBeenCalled()
})
it('공정 null은 누락 필드와 다르며 실제 문서·available·권한 검증을 우회하지 않는다', async () => {
  const f = setup(), missing = notice(); delete missing.target.stepNo
  await expect(f.resolve(missing)).rejects.toThrow('식별자')
  const wrong = report(); wrong.docNo = 'INC-OTHER'; f.api.incidentReport.mockResolvedValueOnce(wrong)
  await expect(f.resolve(notice({ stepNo: null }))).rejects.toThrow('식별자')
  const unavailable = report(); unavailable.serverIncident.documents[0].available = false; f.api.incidentReport.mockResolvedValueOnce(unavailable)
  expect(await f.resolve(notice({ stepNo: null }))).toBeNull()
  f.api.incidentReport.mockRejectedValueOnce({ status: 403 }); await expect(f.resolve(notice({ stepNo: null }))).rejects.toMatchObject({ status: 403 })
})

it('같은 실제 문서는 재조회하지 않고 현재 페이지 토스트를 표시하며 계정 전환을 차단한다', async () => {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/reports/incidents/:incidentId/rca', component: {} }] })
  await router.push('/reports/incidents/27/rca')
  const route = { get path() { return router.currentRoute.value.path }, get fullPath() { return router.currentRoute.value.fullPath }, get query() { return router.currentRoute.value.query } }
  const session = { status: 'ready', user: owner, version: () => 1 }
  const reload = vi.fn(async () => ({ incidentId: 27 }))
  const stop = notificationReentry.register(() => ({ ...owner, version: 1, path: route.path, incidentId: 27 }), reload)
  try {
    const nav = captureNotificationNavigation({}, router, session, route, () => true, 'ready')
    expect(await nav.navigate({ path: route.path })).toBe(true); expect(reload).not.toHaveBeenCalled(); expect(toast.items.at(-1)?.text).toBe('현재 해당 페이지에 있습니다.')
    session.user = { personId: 8, role: 'quality' }; expect(await nav.navigate({ path: route.path })).toBe(false)
  } finally { stop() }
})
it('재진입 대상이 없거나 조회 중 사용자가 바뀌면 성공으로 처리하지 않는다', async () => {
  const registry = createNotificationReentry(), actor = { ...owner, version: 1 }, target = { path: '/reports/incidents/27/rca', params: { incidentId: '27' } }
  await expect(registry.request(target, actor)).rejects.toThrow('새로 불러올 수 없습니다')
  let identity = { ...actor, path: target.path, incidentId: 27 }; const pending = Promise.withResolvers()
  const stop = registry.register(() => identity, () => pending.promise), task = registry.request(target, actor)
  identity = { ...identity, personId: 8 }; pending.resolve({ incidentId: 27 }); expect(await task).toBe(false); stop()
})
it('가드 차단은 중복 이동과 구분하며 실제 오류로 남긴다', async () => {
  const router = createRouter({ history: createMemoryHistory(), routes: [{ path: '/reports', component: {} }, { path: '/target', component: {} }] })
  await router.push('/reports'); router.beforeEach(() => false)
  const route = router.currentRoute.value, session = { status: 'ready', user: owner, version: () => 1 }
  const nav = captureNotificationNavigation({}, router, session, route, () => true, 'ready')
  await expect(nav.navigate({ path: '/target' })).rejects.toThrow('화면 이동이 중단')
})
it('더 새 navigation에 취소된 이동은 가드 차단이나 성공으로 처리하지 않는다', async () => {
  const router = createRouter({ history: createMemoryHistory(), routes: ['/reports','/target','/other'].map(path => ({ path, component: {} })) })
  await router.push('/reports'); const pending = Promise.withResolvers()
  router.beforeEach(to => to.path === '/target' ? pending.promise : undefined)
  const route = { get path() { return router.currentRoute.value.path }, get fullPath() { return router.currentRoute.value.fullPath }, get query() { return router.currentRoute.value.query } }
  const nav = captureNotificationNavigation({}, router, { status: 'ready', user: owner, version: () => 1 }, route, () => true, 'ready')
  const task = nav.navigate({ path: '/target' }); await Promise.resolve(); await router.push('/other'); pending.resolve()
  await expect(task).rejects.toMatchObject({ name: 'AbortError' })
})
