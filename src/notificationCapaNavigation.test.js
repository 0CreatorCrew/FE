import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createNotificationCenter } from './notificationCenter'

vi.mock('vue-router', async original => {
  const router = await original()
  return { ...router, createWebHashHistory: router.createMemoryHistory }
})
const incident = { incidentId: 27, incidentNo: 'INC-27', productCode: '0017', batchNo: 'LOT-0007', orderId: 12, stepNo: 3 }
const owner = { personId: 8, role: 'quality' }
const item = kind => ({ id: 91, recipientId: 8, read: true, target: { orderId: 12, batchNo: 'LOT-0007', stepNo: 3, incidentId: 27, report: kind } })
const origin = () => ({ path: '/qa/reports', query: { q: '검색', product_code: ['0017', '0013'], display_status: ['완료', 'CAPA 진행 중'], opened: ['incident:27'], limit: '50', offset: '100' } })
const document = kind => ({ real: true, incident_id: 27, capa_id: 103, capa_no: 'CAPA-27', completion_no: 'CR-27',
  can_edit: false, can_approve: false, product_code: '0017', batch_no: 'LOT-0007',
  report: { code: '0017', batch: 'LOT-0007', docNo: kind === 'completion' ? 'CR-27' : 'CAPA-27' },
  sections: { plan: { incident_no: 'INC-27' }, basic: { linked_documents: [{ kind: 'incident', document_no: 'INC-27' }] } },
  documents: [{ kind, available: true, document_no: kind === 'completion' ? 'CR-27' : 'CAPA-27' }] })
let resolveTarget, back, actualRouter
beforeEach(async () => {
  vi.stubEnv('VITE_AUTH_MODE', 'real')
  vi.stubEnv('VITE_API_REAL', 'incidentReport,capaReport,capaEffectiveness,completionReport')
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() })
  ;({ notificationDocumentTarget: resolveTarget } = await import('./notificationNavigation'))
  ;({ notificationCapaBack: back } = await import('./notificationCapaNavigation'))
  actualRouter = (await import('./router')).default
})
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules() })
function setup(kind, router = actualRouter) {
  const api = { notificationBatch: vi.fn(async () => ({ orderId: 12, batchNo: 'LOT-0007', productCode: '0017' })),
    incidents: vi.fn(async () => ({ items: [incident], total: 1, limit: 100, offset: 0 })),
    capaReport: vi.fn(async () => document('capa')), capaEffectiveness: vi.fn(async () => document('effectiveness')), completionReport: vi.fn(async () => document('completion')) }
  const resolve = (notice = item(kind), user = owner, from = origin(), signal = new AbortController().signal) => resolveTarget(api, router, notice, user, from, { signal })
  return { api, resolve }
}
it.each([['capa', 'report', 'capaReport'], ['effectiveness', 'evaluation', 'capaEffectiveness'], ['completion', 'completion', 'completionReport']])('%s는 실제 router의 본문과 해당 GET만 사용하고 사용자별 목록 복귀를 보존한다', async (kind, suffix, method) => {
  const { api, resolve } = setup(kind), from = origin(), target = await resolve(item(kind), owner, from)
  expect(target.path).toBe(`/qa/capa/incidents/27/${suffix}`)
  expect(actualRouter.resolve(target).matched[0].meta).toMatchObject({ qa: true, capaQuery: true })
  expect(api[method]).toHaveBeenCalledWith(27, { signal: expect.any(AbortSignal) })
  expect(Object.values(api).filter(fn => fn.mock.calls.length)).toHaveLength(3)
  const result = back(document(kind), target.state, owner)
  expect(result.to).toEqual({ path: from.path, query: from.query, state: { reportQueryListFocus: { personId: 8, incidentId: 27 } } })
  from.query.product_code.push('999'); expect(result.to.query.product_code).toEqual(['0017', '0013'])
  expect(back(document(kind), target.state, { personId: 9, role: 'quality' }).to).toEqual({ path: '/qa/reports' })
  expect(back(document(kind), target.state, { ...owner, role: 'process' }).to).toEqual({ path: '/qa/reports' })
})
it.each(['capa', 'effectiveness', 'completion'])('%s 공정은 QA 경로로 보내지 않는다', async kind => {
  const { resolve } = setup(kind)
  const result = await resolve({ ...item(kind), recipientId: 7 }, { personId: 7, role: 'process' })
  expect(result?.path.startsWith('/qa/')).not.toBe(true)
})

it.each(['capa', 'effectiveness', 'completion'])('%s의 null 사건은 단일 관계로만 해소하며 잘못된 식별자는 차단한다', async kind => {
  const { api, resolve } = setup(kind)
  expect((await resolve({ ...item(kind), target: { ...item(kind).target, incidentId: null } })).path).toContain('/27/')
  for (const target of [{ incidentId: 0 }, { incidentId: '27' }, { incidentId: 91 }, { stepNo: 4 }, { orderId: 91 }, { batchNo: 'other' }]) {
    await expect(resolve({ ...item(kind), target: { ...item(kind).target, ...target } })).rejects.toThrow('식별자')
  }
  await expect(resolve({ ...item(kind), recipientId: 7 })).rejects.toThrow('식별자')
  api.incidents.mockResolvedValue({ items: [incident, { ...incident, incidentId: 28 }], total: 2, limit: 100, offset: 0 })
  await expect(resolve({ ...item(kind), target: { ...item(kind).target, incidentId: null } })).rejects.toThrow('식별자')
})
it.each([['capa', 'capaReport'], ['effectiveness', 'capaEffectiveness'], ['completion', 'completionReport']])('%s 문서의 불일치·권한·미생성·미지원 route와 취소를 처리한다', async (kind, method) => {
  const { api, resolve } = setup(kind)
  for (const change of [v => { v.incident_id = 91 }, v => { v.real = false }, v => { v.report.code = v.product_code = '0013' }, v => { v.report.batch = v.batch_no = 'wrong' },
    v => { v.documents[0].document_no = 'wrong' }, v => { v.documents[0].kind = 'rca' }, v => { delete v.can_approve },
    v => { if (kind === 'completion') v.sections.basic.linked_documents[0].document_no = 'wrong'; else if (kind === 'capa') v.sections.plan.incident_no = 'wrong'; else v.capa_no = 'wrong' }]) {
    const value = document(kind); change(value); api[method].mockResolvedValueOnce(value)
    await expect(resolve()).rejects.toThrow('식별자')
  }
  const unavailable = document(kind); unavailable.documents[0].available = false; api[method].mockResolvedValueOnce(unavailable)
  expect(await resolve()).toBeNull()
  for (const status of [403, 404]) { api[method].mockRejectedValueOnce(Object.assign(new Error('서버 거절'), { status })); expect(await resolve()).toBeNull() }
  api[method].mockRejectedValueOnce(Object.assign(new Error('인증 만료'), { status: 401 })); await expect(resolve()).rejects.toMatchObject({ status: 401 })
  const invalidRoute = setup(kind, { resolve: () => ({ matched: [{ path: '/qa/reports/incidents/:id/capa', meta: { serverReport: true, qa: true } }] }) })
  expect(await invalidRoute.resolve()).toBeNull()
  const pending = Promise.withResolvers(), controller = new AbortController(); api[method].mockReturnValueOnce(pending.promise)
  const task = resolve(item(kind), owner, origin(), controller.signal)
  await vi.waitFor(() => expect(api[method].mock.calls.at(-1)[1].signal).toBe(controller.signal))
  controller.abort(); pending.resolve(document(kind)); await expect(task).rejects.toMatchObject({ name: 'AbortError' })
})
it.each(['capa', 'effectiveness', 'completion'])('%s는 대시보드·문서 출발 query 복귀와 사건·사용자 격리를 지킨다', async kind => {
  const { resolve } = setup(kind)
  for (const path of ['/qa/monitoring/history', '/qa/capa', '/qa/capa/incidents/27/evaluation']) {
    const from = { ...origin(), path }, target = await resolve(item(kind), owner, from)
    expect(back(document(kind), target.state, owner).to).toEqual({ path, query: from.query })
    for (const change of [{ incident_id: 28 }, { report: { code: 'other', batch: 'LOT-0007' }, product_code: 'other' }])
      expect(back({ ...document(kind), ...change }, target.state, owner).to).toEqual({ path: '/qa/reports' })
    target.state.notificationDocumentOrigin.returnTo.path = '//external'; expect(back(document(kind), target.state, owner).to.path).toBe('/qa/reports')
  }
})
it('개별 real 키 없이 all 또는 다른 문서 키만으로 활성화하지 않는다', async () => {
  for (const mode of ['', 'all', 'approveCapaReport']) {
    vi.stubEnv('VITE_API_REAL', mode); vi.resetModules()
    const { notificationDocumentTarget } = await import('./notificationNavigation'), { api } = setup('capa')
    for (const kind of ['capa', 'effectiveness', 'completion']) expect(await notificationDocumentTarget(api, actualRouter, item(kind), owner, origin(), { signal: new AbortController().signal })).toBeNull()
    expect(api.notificationBatch).not.toHaveBeenCalled()
  }
})
it('갱신된 읽음 응답의 문서 종류와 실제 사건을 사용하고 중복 클릭을 합친다 (실제 HTTP 없음)', async () => {
  const initial = { ...item('incident'), read: false, target: { ...item('incident').target, incidentId: null } }, fresh = item('completion'), pending = Promise.withResolvers()
  const { api, resolve } = setup('completion')
  api.notificationPage = vi.fn(async () => ({ items: [initial], unreadCount: 1, nextBeforeId: null }))
  api.readNotification = vi.fn(() => pending.promise)
  const center = createNotificationCenter(api); center.setUser(8, 1, 'quality'); await center.load(); center.toggle()
  const nav = { current: () => true, valid: () => true, resolve: (notice, options) => resolve(notice, owner, origin(), options.signal), navigate: vi.fn(async () => true) }
  const first = center.visit(center.items[0], nav); expect(center.visit(center.items[0], nav)).toBe(first)
  pending.resolve({ notification: fresh, unreadCount: 0 }); await first
  expect(api.readNotification).toHaveBeenCalledTimes(1); expect(api.completionReport).toHaveBeenCalledTimes(1); expect(api.capaReport).not.toHaveBeenCalled()
  expect(nav.navigate.mock.calls[0][0].path).toBe('/qa/capa/incidents/27/completion'); expect(center.open).toBe(false)
})
it('실제 API 어댑터와 세 문서 resolver는 GET만 보내며 응답 본문을 기존 D 변환기로 확인한다', async () => {
  const raw = kind => {
    const value = document(kind)
    delete value.real; delete value.report
    if (kind === 'capa') {
      value.can_approve_report = false; value.report_approved_at = null; value.missing_fields = []
      value.sections = { plan: { incident_no: 'INC-27', capa_no: 'CAPA-27', product_code: '0017', batch_no: 'LOT-0007', root_causes: [], actions: [] }, tracking: { actions: [] }, effectiveness: {} }
    } else if (kind === 'completion') {
      value.missing_fields = []
      value.sections = { basic: { completion_no: 'CR-27', product_code: '0017', batch_no: 'LOT-0007', linked_documents: [{ kind: 'incident', document_no: 'INC-27' }] }, yield_detail: {}, causes: { root_causes: [] }, actions: { actions: [] }, qa_review: {} }
    } else Object.assign(value, { yield_chart: [], metrics: [], review: { overall_judgment: null }, pending_actions: [], applied_actions: [], evidence: [] })
    return { ...value, status: '완료', status_label: '서버 문서' }
  }
  const fetch = vi.fn(async url => new Response(JSON.stringify(raw(url.endsWith('/effectiveness') ? 'effectiveness' : url.includes('/completion/') ? 'completion' : 'capa')), { status: 200 }))
  vi.stubGlobal('fetch', fetch)
  const { api: realApi } = await import('./api')
  for (const kind of ['capa', 'effectiveness', 'completion']) {
    const { api } = setup(kind)
    for (const method of ['capaReport', 'capaEffectiveness', 'completionReport']) api[method] = realApi[method]
    const destination = await resolveTarget(api, actualRouter, item(kind), owner, origin(), { signal: new AbortController().signal })
    expect(destination.path).toContain('/27/')
  }
  expect(fetch.mock.calls.map(([url, request]) => [url, request.method, request.body])).toEqual([
    ['/api/v1/capa/27', 'GET', undefined], ['/api/v1/capa/27/effectiveness', 'GET', undefined], ['/api/v1/completion/27', 'GET', undefined],
  ])
})
it('문서 사이 이동도 알림 복귀 정보를 전달하지만 무관한 history 필드는 넘기지 않는다', async () => {
  const { capaIncidentTarget } = await import('./capaFinalReportNavigation'), { resolve } = setup('capa')
  const target = await resolve()
  const next = capaIncidentTarget(27, 'completion', target.query, { ...target.state, position: 123, old: '다른 경로' })
  expect(next.state).toEqual(target.state)
  expect(back(document('completion'), next.state, owner).to.query).toEqual(origin().query)
})


it.each(['capa', 'effectiveness', 'completion'])('%s의 null 공정도 확정 사건 관계와 기존 문서 권한으로만 연결한다', async kind => {
  const { api, resolve } = setup(kind), notice = item(kind); notice.target.stepNo = null
  const destination = await resolve(notice)
  expect(destination.path).toContain('/incidents/27/')
  const unresolved = { ...notice, target: { ...notice.target, incidentId: null } }
  const before = api.incidents.mock.calls.length
  expect(await resolve(unresolved)).toBeNull(); expect(api.incidents).toHaveBeenCalledTimes(before)
  const value = document(kind); value.documents[0].available = false
  api[kind === 'capa' ? 'capaReport' : kind === 'effectiveness' ? 'capaEffectiveness' : 'completionReport'].mockResolvedValueOnce(value)
  expect(await resolve(notice)).toBeNull()
})

it.each([['CAPA 승인','capa','/monitoring'], ['CAPA 보고서 승인','capa','/reports/incidents/27/capa'], ['완료보고서 승인','completion','/reports/incidents/27/completion']])('%s 공정 목적지를 구분한다', async (type, kind, path) => {
  const { resolve } = setup(kind)
  const target = await resolve({ ...item(kind), recipientId: 7, type }, { personId: 7, role: 'process' }, { path: '/reports', query: {} })
  expect(target.path).toBe(path); expect(target.query).toMatchObject({ code: '0017', batch: 'LOT-0007' })
})
it('공정 CAPA 승인 알림은 검증한 사건의 CAPA 대시보드 초점을 전달한다', async () => {
  const { resolve } = setup('capa'), user = { personId: 7, role: 'process' }
  const target = await resolve({ ...item('capa'), recipientId: 7, type: 'CAPA 승인' }, user)
  expect(target).toEqual({ path: '/monitoring', query: { code: '0017', batch: 'LOT-0007' }, state: { processCapaFocus: { ...user, incidentId: 27, code: '0017', batch: 'LOT-0007', stage: 'capa' } } })
})
it.each(['quality', 'process'])('%s CAPA 분석 완료는 해당 배치 대시보드 CAPA 영역으로 이동한다', async role => {
 const { resolve } = setup('capa')
 const user = { personId: role === 'quality' ? 8 : 7, role }
 const notice = { ...item('capa'), recipientId: user.personId, type: 'CAPA 완료' }
 const target = await resolve(notice, user)
 expect(target.path).toBe(`${role === 'quality' ? '/qa' : ''}/monitoring`)
 expect(target.query).toEqual({ code: '0017', batch: 'LOT-0007' })
 expect(target.state[role === 'quality' ? 'qaServerWorkflowFocus' : 'processCapaFocus']).toMatchObject({ ...user, incidentId: 27, code: '0017', batch: 'LOT-0007', stage: 'capa' })
})
