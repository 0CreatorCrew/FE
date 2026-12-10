import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { incidentReportRows, readIncidentPage } from './incidentReports'
import { incidentOpened, incidentRouteQuery, readIncidentQuery } from './incidentQuery'
import { capaIncidentBack } from './capaFinalReportNavigation'
import { createReportQueryLoader } from './reportQueryLoader'

const owner = { personId: 8, role: 'quality', version: 3 }
const context = () => incidentRouteQuery(readIncidentQuery({ q: '717 검색', status: ['완료', 'CAPA 진행 중'],
  display_status: ['완료'], product_code: ['0017', '0013'], incident_type: ['수율 일탈', '수율 이상'],
  sort: 'batch', order: 'asc', pending_only: true, limit: '50', offset: '100' }), ['incident:27', 'incident:31'])
const serverItem = () => ({ incident_id: 27, incident_no: 'INC-27', incident_type: '수율 일탈', incident_type_label: '수율 일탈',
  product_code: '0017', product_name: '제품', batch_no: '00717', order_id: 8800, step_no: 3, process_name: '타정', status: '완료', display_status: '완료',
  assignee: { role: '품질 담당자', person_id: 8, person_name: null }, updated_at: '2026-12-09T09:00:00', pending: false,
  documents: ['incident', 'rca', 'capa', 'completion'].map(kind => ({ kind, title: kind, document_no: `${kind}-27`, status_label: '완료', available: true })) })
const page = () => readIncidentPage({ items: [serverItem()], total: 1, limit: 20, offset: 0 })
const rows = (query = context(), user = owner) => incidentReportRows(page(), query, user.personId, user.role === 'quality')
const options = (overrides = {}) => ({ owner, path: '/qa/reports', query: context(), ...overrides })
const document = (row, kind) => row.documents.find(item => item.reference.kind === kind)
function freeze(value) {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value) }
  return value
}
vi.mock('vue-router', async original => {
  const router = await original()
  return { ...router, createWebHashHistory: () => router.createMemoryHistory() }
})
vi.mock('./views/IncidentReportList.vue', () => ({ default: { name: 'ServerList' } }))
vi.mock('./views/QaCapaReport.vue', () => ({ default: { name: 'CapaDocument' } }))
vi.mock('./views/QaCompletionReport.vue', () => ({ default: { name: 'CompletionDocument' } }))
vi.mock('./views/Monitoring.vue', () => ({ default: {} }))
vi.mock('./views/QaMonitoring.vue', () => ({ default: {} }))

let supplement
beforeEach(async () => {
  vi.stubEnv('VITE_API_REAL', 'capaReport,completionReport')
  supplement = (await import('./reportListDocumentTargets')).reportListDocumentTargets
})
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules() })

it.each([['capa', 'report'], ['completion', 'completion']])('QA의 available %s는 실제 사건 ID와 문서별 식별자를 기존 목적지에 전달한다', (kind, suffix) => {
  const [row] = supplement(rows(), options()), target = document(row, kind).action.to
  expect(target.path).toBe(`/qa/capa/incidents/27/${suffix}`)
  expect(target.query).toEqual({ code: '0017', batch: '00717', docNo: `${kind}-27` })
  expect(target.state).toEqual({ qaReportOrigin: { personId: 8, incidentId: 27, path: '/qa/reports', query: context() } })
  expect(target.state).not.toHaveProperty('notificationDocumentOrigin')
})
it('공정 목록과 기존 발생보고서·RCA·이미 제공된 action은 보존한다', () => {
  const process = { personId: 7, role: 'process', version: 1 }, original = rows(context(), process)
  expect(supplement(original, options({ owner: process, path: '/reports' }))).toBe(original)
  const input = rows(), oldIncident = document(input[0], 'incident'), oldRca = document(input[0], 'rca')
  const existing = { to: { path: '/existing' }, label: '기존 이동', custom: true }
  document(input[0], 'capa').action = existing
  const [result] = supplement(input, options())
  expect(document(result, 'incident')).toBe(oldIncident)
  expect(document(result, 'rca')).toBe(oldRca)
  expect(document(result, 'capa').action).toBe(existing)
})
it.each([
  ['available false', row => { document(row, 'capa').reference.available = false }],
  ['원본 문서 unavailable', row => { row.incident.documents.find(item => item.kind === 'capa').available = false }],
  ['미발급 문서번호', row => { document(row, 'capa').reference.documentNo = null }],
  ['빈 문서번호', row => { document(row, 'capa').reference.documentNo = ' ' }],
  ['표시 문서번호 불일치', row => { document(row, 'capa').number = 'other' }],
  ['원본 문서번호 불일치', row => { row.incident.documents.find(item => item.kind === 'capa').documentNo = 'other' }],
  ['원본 종류 누락', row => { row.incident.documents = row.incident.documents.filter(item => item.kind !== 'capa') }],
  ['중복 종류', row => { row.incident.documents.push({ ...row.incident.documents.find(item => item.kind === 'capa') }) }],
  ['다른 사건 reference', row => { document(row, 'capa').reference.incidentId = 717 }],
  ['행 사건 불일치', row => { row.id = 'incident:8800' }],
  ['문자 사건 ID', row => { row.incident.incidentId = '27' }],
  ['없는 사건 ID', row => { row.incident.incidentId = null }],
  ['없는 제품', row => { row.incident.productCode = null }],
  ['없는 배치', row => { row.incident.batchNo = '' }],
  ['없는 reference', row => { delete document(row, 'capa').reference }],
])('%s이면 batch/order/다른 문서에서 추정해 CAPA action을 만들지 않는다', (_, change) => {
  const input = rows(); change(input[0])
  expect(supplement(input, options())[0].documents.find(item => item.kindLabel === 'CAPA 보고서').action).toBeNull()
})
it.each([null, { ...owner, role: 'process' }, { ...owner, personId: 0 }, { ...owner, version: undefined }])('현재 QA identity가 없으면 새 연결을 제공하지 않는다: %s', value => {
  const input = rows()
  expect(supplement(input, options({ owner: value }))).toBe(input)
})
it('QA 계정이어도 QA 목록의 활성 경로가 아니면 새 연결을 제공하지 않는다', () => {
  const input = rows()
  expect(supplement(input, options({ path: '/reports' }))).toBe(input)
})
it('문서별 real 키가 빠진 경우 실패를 mock 문서 이동으로 대체하지 않는다', async () => {
  vi.stubEnv('VITE_API_REAL', 'capaReport'); vi.resetModules()
  const add = (await import('./reportListDocumentTargets')).reportListDocumentTargets
  const [row] = add(rows(), options())
  expect(document(row, 'capa').action).not.toBeNull()
  expect(document(row, 'completion').action).toBeNull()
})
it('입력 행·문서·배열 query를 변경하지 않고 기존 소비자로 검색·필터·정렬·페이지·다중 펼침을 왕복한다', () => {
  const query = freeze(context()), input = freeze(rows(query)), baseline = structuredClone(input)
  const result = supplement(input, options({ query }))
  for (const kind of ['capa', 'completion']) {
    const target = document(result[0], kind).action.to
    const loaded = { incident_id: 27, report: { code: '0017', batch: '00717' } }
    const back = capaIncidentBack(loaded, target.query, target.state, owner)
    expect(back.to).toEqual({ path: '/qa/reports', query })
    expect(incidentOpened(back.to.query)).toEqual(new Set(['incident:27', 'incident:31']))
    expect(back.to.query.product_code).not.toBe(query.product_code)
    target.state.qaReportOrigin.query.opened.push('incident:99')
    expect(query.opened).toEqual(['incident:27', 'incident:31'])
  }
  expect(input).toEqual(baseline)
})
it('기존 history origin을 받지 않고 현재 사건·사용자의 새 origin만 생성하며 다른 사건은 소비자가 거절한다', () => {
  const query = { ...context(), qaReportOrigin: { personId: 99, incidentId: 99 }, notificationDocumentOrigin: { personId: 99 } }
  const target = document(supplement(rows(), options({ query }))[0], 'completion').action.to
  expect(target.state.qaReportOrigin).toMatchObject({ personId: 8, incidentId: 27 })
  expect(target.state.qaReportOrigin.query).not.toHaveProperty('qaReportOrigin')
  expect(target.state.qaReportOrigin.query).not.toHaveProperty('notificationDocumentOrigin')
  const wrong = capaIncidentBack({ incident_id: 31, report: { code: '13', batch: '851' } }, target.query, target.state, owner)
  expect(wrong.to).toEqual({ path: '/qa/reports' })
})
it('사용자 전환 중 늦은 목록은 기존 loader가 버리며 새 목적지의 입력으로 남지 않는다', async () => {
  let current = owner, finish
  const loader = createReportQueryLoader(() => new Promise(resolve => { finish = resolve }), () => current)
  const pending = loader.load(readIncidentQuery())
  current = { ...owner, personId: 9, version: 4 }
  finish({ ...page(), summary: { role: '품질 담당자' } }); await pending
  expect(loader.data).toBeNull()
  loader.dispose()
})
it('목록 화면은 기존 행 계산 뒤 보완 계층과 현재 identity를 적용하고 공통 패널에 같은 rows를 전달한다', () => {
  const view = readFileSync(new URL('./views/IncidentReportList.vue', import.meta.url), 'utf8')
  expect(view).toContain("import { reportListDocumentTargets } from '../reportListDocumentTargets'")
  expect(view).toMatch(/const rows = computed\(\(\) => reportListDocumentTargets\(\s*incidentReportRows\(loader\.data, context\.value, auth\.user\?\.personId, quality\.value\),\s*\{ owner: identity\(\), path, query: context\.value \}/)
  expect(view).toContain(':rows="rows"')
})

async function routerFor(role = 'quality', personId = 8) {
  vi.stubEnv('VITE_AUTH_MODE', 'real'); vi.stubEnv('VITE_REPORT_QUERY_MODE', 'real'); vi.resetModules()
  const storage = new Map([['yield-auth-business-owner', String(personId)]])
  vi.stubGlobal('sessionStorage', { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) })
  vi.stubGlobal('window', { addEventListener: vi.fn(), location: { reload: vi.fn() }, history: { state: null, replaceState: vi.fn() } })
  const { api } = await import('./api')
  vi.spyOn(api, 'authStatus').mockResolvedValue({ authenticated: true })
  vi.spyOn(api, 'currentUser').mockResolvedValue({ personId, loginId: 'fixture', role, name: null, department: null })
  return (await import('./router')).default
}
it.each([['capa', 'capaFinalReport', 'CapaDocument'], ['completion', 'capaCompletionQuery', 'CompletionDocument']])('%s의 새 action은 실제 라우터·인증 가드와 기존 복귀 소비자를 거쳐 목록 query로 돌아간다', async (kind, flag, component) => {
  const router = await routerFor(), query = context()
  await router.push({ path: '/qa/reports', query })
  const target = document(supplement(rows(query), options({ query }))[0], kind).action.to
  await router.push(target)
  expect(router.currentRoute.value.params.incidentId).toBe('27')
  expect(router.currentRoute.value.meta).toMatchObject({ qa: true, capaQuery: true, [flag]: true })
  expect(router.currentRoute.value.matched[0].components.default.name).toBe(component)
  expect(router.currentRoute.value.query).toEqual(target.query)
  const back = capaIncidentBack({ incident_id: 27, report: { code: '0017', batch: '00717' } }, target.query, target.state, owner)
  await router.push(back.to)
  expect(router.currentRoute.value.path).toBe('/qa/reports')
  expect(readIncidentQuery(router.currentRoute.value.query)).toEqual(readIncidentQuery(query))
  expect(incidentOpened(router.currentRoute.value.query)).toEqual(incidentOpened(query))
})
it('공정 역할은 실제 라우터 가드에서 QA 문서 경로로 진입하지 못한다', async () => {
  const router = await routerFor('process', 7)
  for (const kind of ['capa', 'completion']) {
    const target = document(supplement(rows(), options())[0], kind).action.to
    await router.push(target)
    expect(router.currentRoute.value.path).toBe('/monitoring')
  }
})

const normalReturnCases = ['capa', 'completion'].flatMap(kind => [false, true].flatMap(pending => ['', '717 검색'].flatMap(q => [false, true].map(selected => [kind, pending, q, selected]))))
it.each(normalReturnCases)('%s 실제 생성 query 왕복: pending=%s q=%j 선택필터=%s', (kind, pending, q, selected) => {
  const query = freeze(incidentRouteQuery(readIncidentQuery({ pending_only: pending, q,
    status: selected ? ['완료', 'CAPA 진행 중'] : [], display_status: selected ? ['완료'] : [],
    product_code: selected ? ['0017', '0013'] : [], incident_type: selected ? ['수율 일탈'] : [],
    sort: 'batch', order: 'asc', limit: '50', offset: '100' }), ['incident:27', 'incident:31']))
  const target = document(supplement(rows(query), options({ query }))[0], kind).action.to
  const history = freeze(target.state), original = structuredClone({ query, history })
  // 실제 생성기는 미선택/빈 검색을 own undefined 항목으로 보존한다. 반환 URL에서는 그 항목만 생략한다.
  expect(Object.hasOwn(history.qaReportOrigin.query, 'pending_only')).toBe(true)
  expect(history.qaReportOrigin.query.pending_only).toBe(pending ? 'true' : undefined)
  expect(history.qaReportOrigin.query.q).toBe(q || undefined)
  const back = capaIncidentBack({ incident_id: 27, report: { code: '0017', batch: '00717' } }, target.query, history, owner)
  const expected = Object.fromEntries(Object.entries(query).filter(([, value]) => value !== undefined))
  expect(back.to).toEqual({ path: '/qa/reports', query: expected })
  if (!pending) expect(back.to.query).not.toHaveProperty('pending_only')
  if (!q) expect(back.to.query).not.toHaveProperty('q')
  expect(readIncidentQuery(back.to.query)).toEqual(readIncidentQuery(query))
  expect(incidentOpened(back.to.query)).toEqual(incidentOpened(query))
  expect(back.to.query.product_code).not.toBe(history.qaReportOrigin.query.product_code)
  expect(back.to.query.opened).not.toBe(history.qaReportOrigin.query.opened)
  back.to.query.product_code.push('9999'); back.to.query.opened.push('incident:99')
  expect({ query, history }).toEqual(original)
})

it.each(['capa', 'completion'])('%s 실제 생성 origin도 #90 사용자·역할·사건·제품/배치·경로 차단을 유지한다', kind => {
  const query = incidentRouteQuery(readIncidentQuery({ q: '', pending_only: false, product_code: ['0017'], offset: '100' }), ['incident:27'])
  const target = document(supplement(rows(query), options({ query }))[0], kind).action.to
  const response = { incident_id: 27, report: { code: '0017', batch: '00717' } }
  for (const [current, data, change] of [
    [{ ...owner, personId: 9 }, response, () => {}], [{ ...owner, role: 'process' }, response, () => {}],
    [owner, { ...response, incident_id: 28 }, () => {}],
    [owner, response, origin => { origin.role = 'process' }],
    [owner, response, origin => { origin.identity = { code: '17' } }],
    [owner, response, origin => { origin.identity = { batch: '717' } }],
    [owner, response, origin => { origin.path = '/qa/reports?old=1' }],
    [owner, response, origin => { origin.query.bad = { nested: 'value' } }],
  ]) {
    const history = structuredClone(target.state); change(history.qaReportOrigin)
    expect(capaIncidentBack(data, target.query, history, current).to).toEqual({ path: '/qa/reports' })
  }
})
