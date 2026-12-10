import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { createApp, computed } from 'vue'
import { useLink, routerKey, routeLocationKey } from 'vue-router'
import { parse, compileScript } from '@vue/compiler-sfc'
import { baseParse } from '@vue/compiler-dom'
import { capaEvaluationTarget, capaEvaluationBack } from './capaEvaluationNavigation'
import { capaIncidentBack } from './capaFinalReportNavigation'
import { notificationCapaBack } from './notificationCapaNavigation'
import { readIncidentPage, incidentReportRows } from './incidentReports'
import { incidentRouteQuery, readIncidentQuery, incidentOpened } from './incidentQuery'
import { createCapaFinalReportApi } from './capaFinalReportApi'
import { createCapaQueryApi } from './capaQueryApi'
import { rawPlan, planData } from '../tools/fixtures/capaPlanWrite'
import { rawEffectiveness } from '../tools/fixtures/capaEffectivenessWrite'
import { closedRaw } from '../tools/fixtures/completionWrite'

vi.mock('vue-router', async original => {
  const module = await original()
  return { ...module, createWebHashHistory: module.createMemoryHistory }
})
const user = { personId: 8, role: 'quality' }
const owner = { ...user, version: 1 }
const descriptor = name => parse(readFileSync(new URL(`./views/${name}.vue`, import.meta.url), 'utf8')).descriptor
const evaluate = (source, values) => { values = { processMode: { value: false }, canWrite: { value: true }, ...values }; return new Function(...Object.keys(values), `return (${source})`)(...Object.values(values)) }
function binding(name, key) {
  const part = descriptor(name), compiled = compileScript(part, { id: 'real-navigation-contact' })
  const item = compiled.scriptSetupAst.filter(node => node.type === 'VariableDeclaration').flatMap(node => node.declarations).find(node => node.id.name === key)
  return part.scriptSetup.content.slice(item.init.start, item.init.end)
}
function viewValue(name, key, data, route, history, current = user, extra = {}) {
  return evaluate(binding(name, key), { computed, realQuery: { value: true }, data: { value: data }, route,
    window: { history }, auth: { user: current, status: 'ready', pending: false, reloading: false, recoverable: false },
    capaEvaluationTarget, capaEvaluationBack, notificationCapaBack, capaIncidentBack, ...extra }).value
}
function linkNode() {
  const found = [], text = node => node.type === 2 ? node.content : (node.children ?? []).map(text).join('')
  const visit = node => { if (node.tag === 'RouterLink' && text(node).includes('유효성 평가 보기')) found.push(node); (node.children ?? []).forEach(visit) }
  visit(baseParse(descriptor('QaCapaReport').template.content)); expect(found).toHaveLength(1)
  return found[0]
}
const listQuery = (pending, q, selected = true) => incidentRouteQuery(readIncidentQuery({ pending_only: pending, q,
  status: selected ? ['완료', 'CAPA 진행 중'] : [], display_status: selected ? ['완료'] : [], product_code: selected ? ['0013', '0017'] : [],
  incident_type: selected ? ['수율 일탈'] : [], sort: 'batch', order: 'asc', limit: '50', offset: '100' }), ['incident:29', 'incident:31'])
async function listTargets(query) {
  const { reportListDocumentTargets } = await import('./reportListDocumentTargets')
  const item = { incident_id: 29, incident_no: 'INC-plan-fixture', incident_type: '수율 일탈', incident_type_label: '수율 일탈',
    product_code: '0013', product_name: 'fixture', batch_no: '851', order_id: 12, step_no: 3, process_name: '타정', status: '완료', display_status: '완료',
    assignee: { role: '품질 담당자', person_id: 8, person_name: null }, updated_at: '2026-12-09T15:00:00+09:00', pending: false,
    documents: ['incident', 'rca', 'capa', 'completion'].map(kind => ({ kind, title: kind,
      document_no: kind === 'capa' ? 'CAPA-plan-fixture' : kind === 'completion' ? 'CR-fixture' : kind+'-fixture', status_label: '완료', available: true })) }
  const page = readIncidentPage({ items: [item], total: 1, limit: 50, offset: 100 })
  return reportListDocumentTargets(incidentReportRows(page, query, 8, true), { owner, path: '/qa/reports', query })[0].documents
}
function fixtureTransport() {
  const capa = rawPlan({ status: '완료', can_edit: false, can_approve: false }), completion = closedRaw()
  completion.sections.actions.capa_no = capa.capa_no
  return { get: vi.fn(async path => {
    if (path === '/capa/29') return structuredClone(capa)
    if (path === '/completion/29') return structuredClone(completion)
    if (path === '/capa/29/effectiveness') return rawEffectiveness({ capa_no: capa.capa_no, status: '완료', can_edit: false, can_approve: false })
    throw new Error('범위 밖 fixture GET')
  }), patch: vi.fn(() => { throw new Error('조회 이동에서 PATCH 금지') }), post: vi.fn(() => { throw new Error('조회 이동에서 POST 금지') }) }
}
let fetch, router
beforeEach(async () => {
  vi.stubEnv('VITE_AUTH_MODE', 'real'); vi.stubEnv('VITE_REPORT_QUERY_MODE', 'real'); vi.stubEnv('VITE_NOTIFICATION_API', 'mock')
  vi.stubEnv('VITE_API_REAL', 'capaReport,capaEffectiveness,completionReport')
  vi.resetModules()
  const storage = new Map([['yield-auth-business-owner', '8']])
  vi.stubGlobal('sessionStorage', { getItem: key => storage.get(key) ?? null, setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) })
  vi.stubGlobal('window', { addEventListener: vi.fn(), location: { reload: vi.fn() }, history: { state: null, replaceState: vi.fn() } })
  fetch = vi.fn(() => { throw new Error('공유 서버 호출 금지') }); vi.stubGlobal('fetch', fetch)
  const { api } = await import('./api')
  vi.spyOn(api, 'authStatus').mockResolvedValue({ authenticated: true }); vi.spyOn(api, 'currentUser').mockResolvedValue(user)
  router = (await import('./router')).default
})
afterEach(() => { expect(fetch).not.toHaveBeenCalled(); router.options.history.destroy(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules() })
async function click(target) {
  const app = createApp({})
  app.provide(routerKey, router); app.provide(routeLocationKey, router.currentRoute.value)
  const link = app.runWithContext(() => useLink({ to: target }))
  const event = { button: 0, preventDefault: vi.fn(), currentTarget: { getAttribute: () => null } }
  await link.navigate(event)
  expect(event.preventDefault).toHaveBeenCalledOnce()
}
async function clickBack(name, data) {
  const history = { get state() { return router.options.history.state } }
  const key = name === 'QaCapaEvaluation' ? 'back' : 'entryBack'
  const back = viewValue(name, key, data, router.currentRoute.value, history)
  // 실제 TopBar의 뒤로 버튼 handler도 그대로 호출한다. DOM/브라우저는 만들지 않는다.
  const part = parse(readFileSync(new URL('./components/TopBar.vue', import.meta.url), 'utf8')).descriptor
  const ast = compileScript(part, { id: 'topbar-navigation' }).scriptSetupAst
  const fn = ast.find(node => node.type === 'FunctionDeclaration' && node.id.name === 'back')
  const push = vi.spyOn(router, 'push')
  evaluate(part.scriptSetup.content.slice(fn.start, fn.end), { props: { crumbs: [back, { label: '문서' }] }, router, route: router.currentRoute.value, ROOT: {} })()
  await push.mock.results.at(-1).value
  push.mockRestore()
  return back
}
const combinations = [false, true].flatMap(pending => ['', '검색'].flatMap(q => [false, true].map(selected => [pending, q, selected])))
it.each(combinations)('실제 목록→CAPA→헤더 조회 링크 클릭→평가→TopBar 복귀: pending=%s q=%j 필터=%s', async (pending, q, selected) => {
  const query = listQuery(pending, q, selected), original = structuredClone(query)
  await router.push({ path: '/qa/reports', query })
  const target = (await listTargets(query)).find(item => item.reference.kind === 'capa').action.to
  await click(target)
  expect(router.currentRoute.value.path).toBe('/qa/capa/incidents/29/report')
  const transport = fixtureTransport(), capaApi = createCapaFinalReportApi(transport), capa = await capaApi.report(29)
  const history = { get state() { return router.options.history.state } }
  expect(Object.hasOwn(history.state.qaReportOrigin.query, 'pending_only')).toBe(true)
  expect(history.state.qaReportOrigin.query.pending_only).toBe(pending ? 'true' : undefined)
  const evaluationLink = viewValue('QaCapaReport', 'evaluationLink', capa, router.currentRoute.value, history)
  const node = linkNode(), to = node.props.find(item => item.type === 7 && item.name === 'bind' && item.arg.content === 'to').exp.content
  expect(node.props.some(item => item.type === 7 && item.name === 'on')).toBe(false)
  const visible = node.props.find(item => item.type === 7 && item.name === 'if').exp.content
  expect(evaluate(visible, { evaluationLink })).toBeTruthy()
  const clickedTarget = evaluate(to, { evaluationLink })
  await click(clickedTarget)
  expect(router.currentRoute.value.path).toBe('/qa/capa/incidents/29/evaluation')
  expect(router.currentRoute.value.meta).toMatchObject({ qa: true, capaQuery: true })
  const evaluation = await createCapaQueryApi(transport).effectiveness(29)
  await clickBack('QaCapaEvaluation', evaluation)
  expect(router.currentRoute.value.path).toBe('/qa/reports')
  expect(readIncidentQuery(router.currentRoute.value.query)).toEqual(readIncidentQuery(query))
  expect(incidentOpened(router.currentRoute.value.query)).toEqual(incidentOpened(query))
  expect(query).toEqual(original)
  expect(transport.get.mock.calls.map(([path]) => path)).toEqual(['/capa/29', '/capa/29/effectiveness'])
  expect(transport.patch).not.toHaveBeenCalled(); expect(transport.post).not.toHaveBeenCalled()
})
it.each([false, true])('실제 목록→완료보고서→TopBar 복귀도 유지: pending=%s', async pending => {
  const query = listQuery(pending, '')
  await router.push({ path: '/qa/reports', query }); const target = (await listTargets(query)).find(item => item.reference.kind === 'completion').action.to
  await click(target)
  const transport = fixtureTransport(), data = await createCapaFinalReportApi(transport).completion(29)
  await clickBack('QaCompletionReport', data)
  expect(router.currentRoute.value.path).toBe('/qa/reports')
  expect(readIncidentQuery(router.currentRoute.value.query)).toEqual(readIncidentQuery(query)); expect(incidentOpened(router.currentRoute.value.query)).toEqual(incidentOpened(query))
  expect(transport.patch).not.toHaveBeenCalled(); expect(transport.post).not.toHaveBeenCalled()
})
it('유효한 알림 출발은 목록 origin보다 우선해 평가와 복귀까지 전달한다', async () => {
  const query = listQuery(false, ''), capa = planData(), state = { qaReportOrigin: { personId: 8, incidentId: 29, path: '/qa/reports', query },
    notificationDocumentOrigin: { personId: 8, role: 'quality', incidentId: 29, productCode: '0013', batchNo: '851', kind: 'capa', returnTo: { path: '/qa/reports', query: { q: '알림 출발' } } } }
  const target = capaEvaluationTarget(capa, {}, state, user)
  expect(target.state).toEqual({ notificationDocumentOrigin: state.notificationDocumentOrigin })
  const evaluation = rawEffectiveness()
  expect(capaEvaluationBack(evaluation, target.query, target.state, user).to).toEqual({ path: '/qa/reports', query: { q: '알림 출발' }, state: { reportQueryListFocus: { personId: 8, incidentId: 29 } } })
})
it.each([null, { personId: 8, role: 'process' }, { personId: '8', role: 'quality' }])('QA 현재 사용자 없이는 조회 링크를 만들지 않는다: %j', current => {
  expect(capaEvaluationTarget(planData(), { incidentId: '29' }, {}, current)).toBeNull()
})
it.each([{ real: false }, { incident_id: null }, { incident_id: '29' }, { capa_no: null }, { report: { code: null, batch: '851' } }])('누락·다른 타입·mock 식별자를 route로 보충하지 않는다: %j', change => {
  expect(capaEvaluationTarget({ ...planData(), ...change }, { incidentId: '29', code: '0013', batch: '851', docNo: 'mock' }, {}, user)).toBeNull()
})
it.each([{ personId: 9 }, { incidentId: 31 }, { role: 'process' }, { query: { invalid: {} } }])('다른 소유자/사건/역할·잘못된 문맥은 전달하지 않는다: %j', change => {
  const origin = { personId: 8, role: 'quality', incidentId: 29, path: '/qa/reports', query: { q: '이전 문맥' }, ...change }
  const target = capaEvaluationTarget(planData(), {}, { qaReportOrigin: origin }, user)
  expect(target.state).toEqual({})
  expect(capaEvaluationBack(rawEffectiveness(), target.query, target.state, user)).toEqual({ label: 'CAPA', to: '/qa/capa' })
})
it('직접 진입도 실제 사건 ID만 사용하며 source query의 다른 사건을 전달하지 않는다', () => {
  const target = capaEvaluationTarget(planData(), { incidentId: '31', batch: 'mock' }, {}, user)
  expect(target).toEqual({ path: '/qa/capa/incidents/29/evaluation', query: { code: '0013', batch: '851', docNo: 'CAPA-plan-fixture' }, state: {} })
})
it.each([404, 403, 503])('평가 미생성·권한·통신 응답%s는 기존 실제 GET 오류로 남고 대체 자료/쓰기를 만들지 않는다', async status => {
  const target = capaEvaluationTarget(planData(), {}, {}, user); await click(target)
  const transport = fixtureTransport(), error = Object.assign(new Error('fixture 조회 실패'), { status })
  transport.get.mockRejectedValueOnce(error)
  await expect(createCapaQueryApi(transport).effectiveness(29)).rejects.toBe(error)
  expect(transport.get).toHaveBeenCalledExactlyOnceWith('/capa/29/effectiveness', undefined, undefined)
  expect(transport.patch).not.toHaveBeenCalled(); expect(transport.post).not.toHaveBeenCalled()
})
it('인증 중단/복구·mock 경로는 실제 조회 링크를 노출하지 않는다', () => {
  for (const auth of [{ ...user, pending: true }, { ...user, reloading: true }, { ...user, recoverable: true }]) {
    const state = { user, status: 'ready', ...auth }
    expect(viewValue('QaCapaReport', 'evaluationLink', planData(), { query: {} }, { state: {} }, user, { auth: state })).toBeNull()
  }
  expect(viewValue('QaCapaReport', 'evaluationLink', planData(), { query: {} }, { state: {} }, user, { realQuery: { value: false } })).toBeNull()
})
