import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createRouter, createMemoryHistory } from 'vue-router'
import { reportQueryReference, reportQueryBack } from './reportQueryNavigation'
import { createNotificationCenter } from './notificationCenter'
import { rcaReportFixture } from '../tools/fixtures/rcaReport'

vi.mock('vue-router', async original => {
  const router = await original()
  return { ...router, createWebHashHistory: router.createMemoryHistory }
})

let resolveDocument, captureNavigation
const incident = { incidentId: 27, incidentNo: 'INC-SERVER-27', productCode: '0017', batchNo: 'LOT-0007', orderId: 12, stepNo: 3 }
const copy = value => JSON.parse(JSON.stringify(value))
const query = { q: '717', display_status: ['완료', 'RCA 보고서 검토 중'], product_code: ['17', '13'], sort: 'updated_at', order: 'asc', limit: '50', offset: '100', opened: ['incident:27', 'incident:28'] }
const report = () => ({ realRcaReport: true, incidentId: 27, incidentNo: 'INC-SERVER-27', rcaId: 777, docNo: 'RCA-SERVER-27', code: '0017', batch: 'LOT-0007',
  serverRcaReport: { incident_id: 27, incident_no: 'INC-SERVER-27', rca_id: 777, rca_no: 'RCA-SERVER-27', product_code: '0017', batch_no: 'LOT-0007',
    can_edit: false, can_submit: false, can_approve: false, documents: [{ kind: 'rca', document_no: 'RCA-SERVER-27', available: true }] } })
function setup(role = 'process') {
  const owner = { personId: role === 'quality' ? 8 : 7, role }, prefix = role === 'quality' ? '/qa' : ''
  // C의 generic 실제 보고서 route 계약을 주입한 fixture이며 제품 router를 추가하지 않는다.
  const memory = createRouter({ history: createMemoryHistory(), routes: [
    { path: prefix + '/reports/incidents/:incidentId(\\d+)/:kind(rca|capa|completion)', component: {}, meta: { qa: role === 'quality', serverReport: true } },
    { path: '/:rest(.*)*', component: {}, meta: { missing: true } },
  ] })
  const router = { resolve: vi.fn(to => memory.resolve(to)), currentRoute: { value: { path: prefix + '/reports' } } }
  router.push = vi.fn(async to => { router.currentRoute.value = { path: to.path } })
  const source = report(), api = { notificationBatch: vi.fn(async () => ({ orderId: 12, batchNo: 'LOT-0007', productCode: '0017' })),
    incidents: vi.fn(async q => ({ items: [incident], total: 1, limit: 100, offset: q.offset })), serverRcaReport: vi.fn(async () => copy(source)) }
  const notice = { id: 91, recipientId: owner.personId, read: true, unread: false, target: { orderId: 12, batchNo: 'LOT-0007', stepNo: 3, incidentId: 27, report: 'rca' } }
  const origin = { path: prefix + '/reports', query: copy(query), fullPath: prefix + '/reports?q=717' }, controller = new AbortController(), options = { signal: controller.signal }
  return { api, router, source, owner, notice, origin, controller, options, run: () => resolveDocument(api, router, notice, owner, origin, options) }
}
beforeEach(async () => {
  vi.stubEnv('VITE_RCA_REPORT_API', 'real'); vi.resetModules()
  ;({ notificationDocumentTarget: resolveDocument, captureNotificationNavigation: captureNavigation } = await import('./notificationNavigation'))
})
afterEach(() => { vi.doUnmock('./auth'); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.resetModules() })
it.each(['process', 'quality'])('%s는 실제 incident_id로만 조회하고 C 목록 state·배열 query·행 초점을 보존한다', async role => {
  const f = setup(role), before = copy(f.source), destination = await f.run()
  expect(destination.path).toBe(`${role === 'quality' ? '/qa' : ''}/reports/incidents/27/rca`)
  expect(destination.query).toEqual({ code: '0017', batch: 'LOT-0007', docNo: 'RCA-SERVER-27', rcaId: '777' })
  expect(f.api.serverRcaReport).toHaveBeenCalledWith({ incidentId: 27, incidentNo: 'INC-SERVER-27', code: '0017', batch: 'LOT-0007' }, f.options)
  const reference = reportQueryReference(destination.state.reportQueryTarget, f.owner.personId, { incidentId: '27', kind: 'rca' })
  expect(reportQueryBack(reference, role === 'quality')).toMatchObject({ path: f.origin.path, query, state: { reportQueryListFocus: { personId: f.owner.personId, incidentId: 27 } } })
  expect(reportQueryReference(destination.state.reportQueryTarget, 99, { incidentId: '27', kind: 'rca' })).toBeNull()
  f.origin.query.product_code.push('99'); expect(destination.state.reportQueryTarget.returnTo.query.product_code).toEqual(['17', '13'])
  expect(f.source).toEqual(before)
})
it.each(['process', 'quality'])('%s 일반 알림 출발은 C 미지원 state를 만들지 않고 기존 역할별 목록 복귀를 유지한다', async role => {
  const f = setup(role); f.origin.path = role === 'quality' ? '/qa/monitoring' : '/monitoring'
  const destination = await f.run(); expect(destination.state).toEqual({})
  expect(reportQueryBack(null, role === 'quality')).toEqual({ path: role === 'quality' ? '/qa/reports' : '/reports' })
})
it.each(['', 'mock', 'all'])('RCA 모드 %s에서는 C 함수·route가 있어도 기존 안내를 유지하며 호출하지 않는다', async mode => {
  vi.stubEnv('VITE_RCA_REPORT_API', mode)
  const f = setup(); expect(await f.run()).toBeNull(); expect(f.api.notificationBatch).not.toHaveBeenCalled(); expect(f.api.serverRcaReport).not.toHaveBeenCalled(); expect(f.router.resolve).not.toHaveBeenCalled()
})
it.each([undefined, null, {}])('C 전용 함수 %s가 없으면 real 설정과 generic route만으로 활성화하지 않는다', async method => {
  const f = setup(); f.api.serverRcaReport = method
  expect(await f.run()).toBeNull(); expect(f.api.notificationBatch).not.toHaveBeenCalled(); expect(f.router.resolve).not.toHaveBeenCalled()
})
it.each(['missing', 'role', 'redirect', 'component', 'params'])('실제 route 계약 %s 불충족은 C GET 전에 차단한다', async kind => {
  const f = setup(), resolve = f.router.resolve.getMockImplementation()
  f.router.resolve.mockImplementation(to => {
    const result = resolve(to)
    if (kind === 'missing') result.matched = []
    if (kind === 'role') result.matched[0].meta.qa = true
    if (kind === 'redirect') result.matched[0].redirect = '/rca/27'
    if (kind === 'component') result.matched[0].components = {}
    if (kind === 'params') result.params.kind = 'completion'
    return result
  })
  expect(await f.run()).toBeNull(); expect(f.api.serverRcaReport).not.toHaveBeenCalled()
})
it.each([403, 404])('C GET %s는 다른 문서로 우회하지 않고 기존 안내를 유지한다', async status => {
  const f = setup(); f.api.serverRcaReport.mockRejectedValue({ status }); expect(await f.run()).toBeNull(); expect(f.router.push).not.toHaveBeenCalled()
})
it.each([401, 500])('C GET %s는 mock 성공으로 숨기지 않는다', async status => {
  const f = setup(); f.api.serverRcaReport.mockRejectedValue({ status }); await expect(f.run()).rejects.toMatchObject({ status })
})
it('available=false는 본문이 있어도 이동하지 않는다', async () => {
  const f = setup(); f.source.serverRcaReport.documents[0].available = false; expect(await f.run()).toBeNull()
})
it.each(['incidentId', 'incidentNo', 'code', 'batch', 'docNo', 'rcaId', 'rawIncident', 'rawRca', 'rawCode', 'document', 'missingDocument', 'duplicateDocument', 'invalidDocuments', 'permission'])('RCA 식별자/문서 계약 %s 불일치는 거부한다', async kind => {
  const f = setup(); f.notice.target.stepNo = null
  if (['incidentId', 'incidentNo', 'code', 'batch', 'docNo', 'rcaId'].includes(kind)) f.source[kind] = kind === 'incidentId' ? 91 : kind === 'rcaId' ? 0 : '다른 식별자'
  if (kind === 'rawIncident') f.source.serverRcaReport.incident_id = 777
  if (kind === 'rawRca') f.source.serverRcaReport.rca_id = 27
  if (kind === 'rawCode') f.source.serverRcaReport.product_code = '17'
  if (kind === 'document') f.source.serverRcaReport.documents[0].document_no = 'RCA-OTHER'
  if (kind === 'missingDocument') f.source.serverRcaReport.documents = []
  if (kind === 'duplicateDocument') f.source.serverRcaReport.documents.push(copy(f.source.serverRcaReport.documents[0]))
  if (kind === 'invalidDocuments') f.source.serverRcaReport.documents = {}
  if (kind === 'permission') delete f.source.serverRcaReport.can_edit
  await expect(f.run()).rejects.toThrow('식별자')
})
it('취소된 늦은 C GET은 목적지를 반환하지 않는다', async () => {
  const f = setup(), pending = Promise.withResolvers(); f.api.serverRcaReport.mockReturnValue(pending.promise)
  const task = f.run(); await vi.waitFor(() => expect(f.api.serverRcaReport).toHaveBeenCalledOnce()); f.controller.abort(); pending.resolve(f.source)
  await expect(task).rejects.toMatchObject({ name: 'AbortError' })
})
async function visitSetup() {
  const f = setup(); f.notice.target.stepNo = null; let stored = { ...f.notice, read: false, unread: true, target: { ...f.notice.target, incidentId: null } }
  f.api.notificationPage = vi.fn(async () => ({ items: [copy(stored)], unreadCount: stored.read ? 0 : 1, nextBeforeId: null }))
  f.api.readNotification = vi.fn(async () => { stored = { ...f.notice }; return { notification: copy(stored), unreadCount: 0 } })
  const center = createNotificationCenter(f.api); center.setUser(f.owner.personId, 1, f.owner.role); await center.load(); center.toggle(); await center.load()
  let version = 1
  const session = { status: 'ready', user: f.owner, version: () => version }, route = { ...f.origin }, nav = captureNavigation(f.api, f.router, session, route, () => center.open, 'ready')
  return { ...f, center, session, route, nav, bump: () => { version++ } }
}
it('읽음 응답의 갱신된 실제 사건으로 조회하고 중복 클릭·이동을 한 번으로 합친다', async () => {
  const f = await visitSetup(), pending = Promise.withResolvers(); f.api.readNotification.mockReturnValueOnce(pending.promise)
  const first = f.center.visit(f.center.items[0], f.nav), second = f.center.visit(f.center.items[0], f.nav); expect(first).toBe(second)
  pending.resolve({ notification: f.notice, unreadCount: 0 }); await first
  expect(f.api.readNotification).toHaveBeenCalledOnce(); expect(f.api.serverRcaReport).toHaveBeenCalledOnce(); expect(f.api.serverRcaReport.mock.calls[0][0].incidentId).toBe(27)
  expect(f.router.push).toHaveBeenCalledOnce(); expect(f.router.push.mock.calls[0][0].path).toBe('/reports/incidents/27/rca')
  expect(f.center.open).toBe(false); expect(f.center.items[0].read).toBe(true); expect(f.center.unread).toBe(0)
})
it.each(['account', 'role', 'version', 'offline', 'dispose'])('%s 경계 후 늦은 RCA GET·이동·패널 변경을 반영하지 않는다', async kind => {
  const f = await visitSetup(), pending = Promise.withResolvers(); f.api.serverRcaReport.mockReturnValueOnce(pending.promise)
  const task = f.center.visit(f.center.items[0], f.nav); await vi.waitFor(() => expect(f.api.serverRcaReport).toHaveBeenCalledOnce())
  const signal = f.api.serverRcaReport.mock.calls[0][1].signal
  if (kind === 'account') { f.session.user = { personId: 8, role: 'quality' }; f.center.setUser(8, 2, 'quality') }
  if (kind === 'role') { f.session.user = { personId: 7, role: 'quality' }; f.center.setUser(7, 1, 'quality') }
  if (kind === 'version') { f.bump(); f.center.setUser(7, 2, 'process') }
  if (kind === 'offline') { f.session.recoverable = true; f.center.suspend(7, 1, 'process') }
  if (kind === 'dispose') f.center.dispose()
  expect(signal.aborted).toBe(true); pending.resolve(f.source); await task
  expect(f.router.push).not.toHaveBeenCalled(); expect(f.center.open).toBe(false)
})
it('읽음 실패·이동 실패는 기존 읽음·패널 정책을 유지한다', async () => {
  const f = await visitSetup(); f.api.readNotification.mockRejectedValueOnce(Object.assign(new Error('읽음 실패'), { status: 403 }))
  await f.center.visit(f.center.items[0], f.nav); expect(f.api.serverRcaReport).not.toHaveBeenCalled(); expect(f.center.items[0].read).toBe(false)
  f.router.push.mockRejectedValueOnce(new Error('이동 실패')); await f.center.visit(f.center.items[0], f.nav)
  expect(f.center.items[0].read).toBe(true); expect(f.center.open).toBe(true); expect(f.center.message(91)).toBe('이동 실패')
})


it.each(['process', 'quality'])('%s RCA의 null 공정은 실제 사건 ID를 유지하고 미확정이면 안내를 유지한다', async role => {
  const f = setup(role); f.notice.target.stepNo = null
  expect((await f.run()).path).toBe(`${role === 'quality' ? '/qa' : ''}/reports/incidents/27/rca`)
  expect(f.api.serverRcaReport.mock.calls[0][0].incidentId).toBe(27)
  f.notice.target.incidentId = null
  expect(await f.run()).toBeNull(); expect(f.api.serverRcaReport).toHaveBeenCalledOnce()
})


async function integrated(role, stepNo = null, mode = 'real') {
  vi.stubEnv('VITE_AUTH_MODE', 'real'); vi.stubEnv('VITE_RCA_REPORT_API', mode); vi.resetModules()
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() })
  const f = setup(role), auth = { user: f.owner, status: 'ready', pending: false, reloading: false, recoverable: false, version: () => 1, ensure: vi.fn(async () => {}) }
  vi.doMock('./auth', () => ({ auth, AUTH_STATE: { READY: 'ready' }, authRouteBlocked: session => session.recoverable || session.pending || session.reloading }))
  const { api } = await import('./api'), { role: actor, roleRedirect } = await import('./role')
  actor.login(role)
  const raw = rcaReportFixture(27)
  Object.assign(raw, { incident_no: incident.incidentNo, rca_id: 777, rca_no: 'RCA-SERVER-27', product_code: incident.productCode, batch_no: incident.batchNo })
  raw.sections.basic.rca_no = raw.rca_no
  raw.documents[0].document_no = raw.rca_no
  raw.can_edit = raw.can_submit = raw.can_approve = false
  const fetch = vi.fn(async () => new Response(JSON.stringify(raw), { status: 200 })); vi.stubGlobal('fetch', fetch)
  const router = (await import('./router')).default, read = vi.spyOn(api, 'serverRcaReport')
  const combined = { ...api, notificationBatch: f.api.notificationBatch, incidents: f.api.incidents }
  f.notice.target.stepNo = stepNo
  const { notificationDocumentTarget } = await import('./notificationNavigation')
  return { ...f, api: combined, router, raw, fetch, read, roleRedirect, run: () => notificationDocumentTarget(combined, router, f.notice, f.owner, f.origin, f.options) }
}
it.each([['process', null], ['quality', null], ['process', 3], ['quality', 3]])('#88 %s/step=%s는 실제 API·정규화·router·C 복귀 helper를 결합한다 (HTTP는 fixture)', async (role, stepNo) => {
  const f = await integrated(role, stepNo), before = copy(f.raw), destination = await f.run()
  expect(f.fetch).toHaveBeenCalledOnce()
  const [url, request] = f.fetch.mock.calls[0]
  expect(url).toBe('/api/v1/rca/27/report'); expect(request.method).toBe('GET'); expect(request.body).toBeUndefined()
  expect(request.credentials).toBe('include'); expect(request.signal).toBeInstanceOf(AbortSignal); expect(new Headers(request.headers).has('Content-Type')).toBe(false)
  const normalized = await f.read.mock.results[0].value
  expect(normalized).toMatchObject({ realRcaReport: true, incidentId: 27, rcaId: 777, code: '0017', batch: 'LOT-0007', docNo: 'RCA-SERVER-27' })
  expect(normalized.serverRcaReport.can_edit).toBe(false); expect(f.raw).toEqual(before)
  const resolved = f.router.resolve(destination)
  expect(resolved.params).toMatchObject({ incidentId: '27', kind: 'rca' }); expect(f.roleRedirect(role, resolved)).toBeNull()
  expect(f.roleRedirect(role === 'quality' ? 'process' : 'quality', resolved)).not.toBeNull()
  const { rcaReportRouteIdentity, serverRcaReportBack } = await import('./rcaReportNavigation')
  expect(rcaReportRouteIdentity(resolved, destination.state, f.owner.personId)).toMatchObject({ incidentId: 27, rcaId: '777', incidentNo: incident.incidentNo })
  expect(serverRcaReportBack(normalized, resolved, destination.state, f.owner.personId).to).toMatchObject({ path: f.origin.path, query, state: { reportQueryListFocus: { personId: f.owner.personId, incidentId: 27 } } })
  expect(() => rcaReportRouteIdentity(resolved, destination.state, 99)).toThrow('진입 정보')
  f.controller.abort(); expect(request.signal.aborted).toBe(true)
})
it('C 함수가 존재해도 실제 real 선택이 꺼지면 HTTP·목적지를 활성화하지 않는다', async () => {
  const f = await integrated('process', null, 'mock')
  expect(typeof f.api.serverRcaReport).toBe('function'); expect(await f.run()).toBeNull()
  expect(f.fetch).not.toHaveBeenCalled(); expect(f.api.incidents).not.toHaveBeenCalled()
})
it.each(['unavailable', 'document', 'incident', 'product', 'batch', 403, 404, 401])('#88 실제 조회 계층의 %s는 무관한 문서·mock으로 우회하지 않는다', async kind => {
  const f = await integrated('quality')
  if (kind === 'unavailable') f.raw.documents[0].available = false
  if (kind === 'document') f.raw.documents[0].document_no = 'RCA-OTHER'
  if (kind === 'incident') f.raw.incident_id = 777
  if (kind === 'product') f.raw.product_code = '17'
  if (kind === 'batch') f.raw.batch_no = 'OTHER'
  if (typeof kind === 'number') f.fetch.mockImplementationOnce(async () => new Response(JSON.stringify({ detail: '서버 거절' }), { status: kind }))
  if (kind === 'unavailable' || [403, 404].includes(kind)) expect(await f.run()).toBeNull()
  else if (kind === 401) await expect(f.run()).rejects.toMatchObject({ status: 401 })
  else await expect(f.run()).rejects.toThrow('식별자')
  expect(f.fetch).toHaveBeenCalledOnce(); expect(f.fetch.mock.calls.every(([, request]) => request.method === 'GET')).toBe(true)
})
it.each(['process', 'quality'])('#88 %s의 목록 외 출발은 C가 소비하는 역할별 목록 fallback을 사용한다', async role => {
  const f = await integrated(role); f.origin.path = role === 'quality' ? '/qa/monitoring' : '/monitoring'
  const destination = await f.run(), normalized = await f.read.mock.results[0].value
  const { serverRcaReportBack } = await import('./rcaReportNavigation')
  expect(destination.state).toEqual({})
  expect(serverRcaReportBack(normalized, f.router.resolve(destination), destination.state, f.owner.personId).to).toEqual({ path: role === 'quality' ? '/qa/reports' : '/reports' })
})
it('통합된 C API의 늦은 GET도 취소된 알림 이동에 반영하지 않는다', async () => {
  const f = await integrated('process'), pending = Promise.withResolvers(); f.fetch.mockReturnValueOnce(pending.promise)
  const task = f.run(); await vi.waitFor(() => expect(f.fetch).toHaveBeenCalledOnce()); f.controller.abort()
  pending.resolve(new Response(JSON.stringify(f.raw), { status: 200 }))
  await expect(task).rejects.toMatchObject({ name: 'AbortError' })
})

it.each([['capa','capa'],['evaluation','effectiveness'],['completion','completion']])('공통 RCA 경로를 보존해도 /%s는 실제 router의 공정 전용 읽기 전용 경로가 우선한다',async (suffix,kind)=>{
  const f=await integrated('process'),resolved=f.router.resolve(`/reports/incidents/27/${suffix}`)
  expect(resolved.meta.processCapaQuery).toBe(kind);expect(resolved.meta.qa).toBe(false)
  expect(resolved.meta.serverReport).toBeUndefined();expect(resolved.params.incidentId).toBe('27')
  expect(f.roleRedirect('process',resolved)).toBeNull();expect(f.roleRedirect('quality',resolved)).toBe('/qa/monitoring')
  expect(f.fetch).not.toHaveBeenCalled()
})

it('C/D가 재진입 접점을 등록하면 기존 C state의 최신 조회·권한과 입력 보존을 재사용한다 (fixture)', async () => {
  const { createNotificationReentry } = await import('./notificationReentry')
  const { createRcaReportState, emptyRcaReportState } = await import('./rcaReportState')
  const { readRcaReport } = await import('./rcaReportData')
  const raw = rcaReportFixture(27), state = emptyRcaReportState()
  const session = { key: 'person7-generation1', personId: 7, actor: 'process', ready: true }
  const transport = { serverRcaReport: vi.fn(async () => readRcaReport(raw, { incidentId: 27 })) }
  const actions = createRcaReportState(state, transport, () => session)
  await actions.open({ incidentId: 27 })
  const registry = createNotificationReentry(), owner = { personId: 7, role: 'process', version: 1 }
  const target = { path: '/reports/incidents/27/rca', params: { incidentId: '27' } }
  const stop = registry.register(() => ({ ...owner, path: target.path, incidentId: state.report?.incidentId }), actions.reload)
  raw.can_edit = raw.can_submit = raw.can_approve = false
  expect(await registry.request(target, owner)).toBe(true)
  expect(state.report.serverRcaReport.can_edit).toBe(false)
  expect(transport.serverRcaReport).toHaveBeenCalledTimes(2)
  state.saving = true
  await expect(registry.request(target, owner)).rejects.toThrow('처리 상태')
  expect(transport.serverRcaReport).toHaveBeenCalledTimes(2)
  stop(); actions.dispose()
})

it('공정 분석 완료 알림은 해당 배치 대시보드 RCA 포커스로 연결한다', async () => {
 const f = setup('process')
 f.notice.type = 'RCA 완료'
 f.router.resolve.mockImplementation(to => ({ path: to.path, matched: [{ components: { default: {} } }] }))
 const destination = await f.run()
 expect(destination).toMatchObject({ path: '/monitoring', query: { code: '0017', batch: 'LOT-0007' }, state: { processRcaFocus: { code: '0017', batch: 'LOT-0007' } } })
 expect(f.api.serverRcaReport).toHaveBeenCalledOnce()
})
