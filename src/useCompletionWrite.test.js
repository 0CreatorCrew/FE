import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { rawCompletion, closedRaw, COMPLETION_STAMP } from '../tools/fixtures/completionWrite'

const lifecycle = vi.hoisted(() => ({ dispose: [], owner: '8', person: 8, transport: null }))
vi.mock('vue', async original => ({ ...await original(), onBeforeUnmount: callback => lifecycle.dispose.push(callback) }))
vi.mock('./auth', async () => {
  const { createAuthSession } = await vi.importActual('./auth'), { reactive } = await import('vue')
  lifecycle.transport = { authStatus: vi.fn(async () => ({ authenticated: true })), currentUser: vi.fn(async () => ({ personId: lifecycle.person, role: 'quality' })),
    login: vi.fn(async () => null), logout: vi.fn(async () => { throw new Error('로그아웃 실패') }) }
  return { auth: createAuthSession({ real: true, transport: lifecycle.transport, roles: reactive({ value: null, login(v) { this.value = v }, clear() { this.value = null } }),
    owner: () => lifecycle.owner, selectOwner: v => { lifecycle.owner = String(v) }, reload: vi.fn() }) }
})
const flush = async () => { for (let i = 0; i < 60; i++) await Promise.resolve() }
const deferred = () => { let resolve; const promise = new Promise(yes => { resolve = yes }); return { promise, resolve } }
let auth, vue, toast, api, storage, scopes, server, fetch
beforeEach(async () => {
  lifecycle.person = 8; lifecycle.owner = '8'; scopes = []; storage = new Map(); server = rawCompletion()
  vi.stubEnv('VITE_AUTH_MODE', 'real')
  vi.stubEnv('VITE_API_REAL', 'capaEffectiveness,capaActions,capaAction,capaReport,approveCapaReport,completionReport,saveCapaEffectiveness,approveCapaEffectiveness,saveCompletionReport,approveCompletionReport')
  vi.stubGlobal('sessionStorage', { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) })
  vi.stubGlobal('window', { history: { state: { qaIncidentOrigin: { incidentId: 29, path: '/qa/reports', query: { batch: '851' } } } } })
  fetch = vi.fn(async (url, req) => {
    if (!/^\/api\/v1\/completion\/(29|31)(\/approve)?$/.test(url)) throw new Error('범위 밖 자동 호출: ' + url)
    if (req.method === 'PATCH') { Object.assign(server.sections.qa_review, JSON.parse(req.body)); server.missing_fields = [] }
    if (req.method === 'POST') { server = closedRaw() }
    return new Response(JSON.stringify(server), { status: 200 })
  })
  vi.stubGlobal('fetch', fetch)
  ;({ auth } = await import('./auth')); ({ api } = await import('./api')); vue = await import('vue'); ({ toast } = await import('./toast'))
  vi.spyOn(toast, 'show').mockImplementation(() => {})
  ;(await import('./http')).observeAuthentication(auth)
  await auth.ensure()
})
afterEach(() => {
  for (const callback of lifecycle.dispose.splice(0)) callback()
  for (const scope of scopes) scope.stop()
  vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules()
})
async function createPage() {
  const route = vue.reactive({ path: '/qa/capa/incidents/29/completion', meta: { capaCompletionQuery: true }, params: { incidentId: '29' }, query: { code: '0013', batch: '851', span: '0' } })
  const router = { currentRoute: { value: route }, push: vi.fn(async target => { router.currentRoute.value = target }) }
  const scope = vue.effectScope(); scopes.push(scope)
  const { useCompletionWrite } = await import('./useCompletionWrite'), page = scope.run(() => useCompletionWrite(route, router))
  await flush(); return { page, route, router }
}
const qaRow = page => page.form.value.report.sections[4].rows.find(row => row.k === 'QA 최종 검토 의견').v
const edit = (page, value) => page.editRow({ section: 5, key: 'QA 최종 검토 의견', value })

describe('완료보고서와 고정 기반 인증·편집기 접점 — DOM/브라우저 없음', () => {
  it('두 필드만 저장·종결 승인·재조회하고 서버 읽기 전용을 반영한 뒤 기존 복귀 문맥을 사용한다', async () => {
    const { page, router } = await createPage()
    expect(page.readOnly.value).toBe(false)
    expect(page.editRow({ section: 4, key: '최종 처분 상태', value: '출하 승인' })).toBe(false)
    expect(page.editRow({ section: 5, key: 'QA 승인자', value: '우회' })).toBe(false)
    edit(page, '새 QA 의견'); expect(page.saveDisabled.value).toBe(false)
    expect(await page.complete()).toBe(true)
    expect(fetch.mock.calls.map(([url, r]) => [url, r.method])).toEqual([
      ['/api/v1/completion/29', 'GET'], ['/api/v1/completion/29', 'PATCH'], ['/api/v1/completion/29/approve', 'POST'], ['/api/v1/completion/29', 'GET'],
    ])
    expect(page.data.value.status).toBe('완료'); expect(page.readOnly.value).toBe(true)
    expect(page.saveDisabled.value).toBe(true); expect(page.completeDisabled.value).toBe(true)
    expect(router.push).toHaveBeenCalledWith({ path: '/qa/reports', query: { batch: '851' } })
  })
  it('인증 확인 중 감춘 QA 입력을 같은 사용자 복구 시 복원하고 자동 저장·승인하지 않는다', async () => {
    const { page } = await createPage(), wait = deferred()
    edit(page, '복원 의견'); lifecycle.transport.currentUser.mockReturnValueOnce(wait.promise)
    const checking = auth.ensure(true)
    expect(page.data.value).toBeNull(); expect(page.readOnly.value).toBe(true)
    expect(storage.has('yield-user:8:yield-completion-input:29')).toBe(true)
    wait.resolve({ personId: 8, role: 'quality' }); await checking; await flush()
    expect(qaRow(page)).toBe('복원 의견')
    expect(fetch.mock.calls.every(([, r]) => r.method === 'GET')).toBe(true)
  })
  it('실패한 로그아웃 뒤 기존 인증 복구에서도 미저장 입력을 보존한다', async () => {
    const { page } = await createPage(); edit(page, '로그아웃 전 입력')
    await expect(auth.logout()).rejects.toThrow('로그아웃'); await flush()
    expect(qaRow(page)).toBe('로그아웃 전 입력')
    expect(fetch.mock.calls.every(([, r]) => r.method === 'GET')).toBe(true)
  })
  it('실제 http 401 만료 후 복구는 QA 입력만 복원하고 PATCH·POST를 자동 반복하지 않는다', async () => {
    const { page, router } = await createPage(); edit(page, '만료 후 입력 보존')
    fetch.mockResolvedValueOnce(new Response(JSON.stringify({ detail: '인증 만료' }), { status: 401 }))
    expect(await page.save()).toBe(false); expect(auth.user).toBeNull(); expect(page.data.value).toBeNull()
    await auth.ensure(true); await flush()
    expect(qaRow(page)).toBe('만료 후 입력 보존')
    expect(fetch.mock.calls.filter(([, r]) => r.method === 'PATCH')).toHaveLength(1)
    expect(fetch.mock.calls.filter(([, r]) => r.method === 'POST')).toHaveLength(0)
    expect(router.push).not.toHaveBeenCalled()
  })
  it('다른 사용자·사건에는 이전 입력을 노출하지 않고 원래 사용자 재진입에만 복원한다', async () => {
    const { page, route } = await createPage(); edit(page, '사용자 8 사건 29')
    lifecycle.person = 9; lifecycle.owner = '9'; await auth.ensure(true); await flush()
    expect(qaRow(page)).toBe('서버 QA 의견')
    lifecycle.person = 8; lifecycle.owner = '8'; await auth.ensure(true); await flush()
    expect(qaRow(page)).toBe('사용자 8 사건 29')
    server = rawCompletion({ incident_id: 31 }); route.params.incidentId = '31'; await flush()
    expect(qaRow(page)).toBe('서버 QA 의견')
  })
  it.each(['PATCH', 'POST'])('계정 변경 중 늦은 %s 응답은 새 상태·복귀·알림을 바꾸지 않는다', async method => {
    const { page, router } = await createPage(), wait = deferred()
    if (method === 'PATCH') edit(page, '이전 계정 입력')
    fetch.mockReturnValueOnce(wait.promise)
    const task = method === 'PATCH' ? page.save() : page.complete(); await flush()
    const signal = fetch.mock.calls.at(-1)[1].signal
    lifecycle.person = 9; lifecycle.owner = '9'; await auth.ensure(true); await flush()
    wait.resolve(new Response(JSON.stringify(closedRaw()), { status: 200 }))
    expect(await task).toBe(false); expect(signal.aborted).toBe(true)
    expect(page.data.value.status).toBe('완료보고서 작성 중'); expect(router.push).not.toHaveBeenCalled(); expect(toast.show).not.toHaveBeenCalled()
  })
  it('문서 이탈·재로딩은 같은 사용자 입력을 복원하며 평가 입력 저장본을 보존한다', async () => {
    const { page } = await createPage(); edit(page, '재로딩 복원')
    api.keepCapaEvaluationInput(8, 29, { value: '기존 평가 보존' })
    for (const callback of lifecycle.dispose.splice(0)) callback()
    for (const scope of scopes.splice(0)) scope.stop()
    const restored = await createPage()
    expect(qaRow(restored.page)).toBe('재로딩 복원'); expect(api.capaEvaluationInput(8, 29)).toEqual({ value: '기존 평가 보존' })
    expect(fetch.mock.calls.every(([, r]) => r.method === 'GET')).toBe(true)
  })
  it('저장소 장애 시 현재 메모리 입력과 복원 한계를 기존 오류 위치에 남긴다', async () => {
    const { page } = await createPage(); sessionStorage.setItem = () => { throw new Error('사용 불가') }
    edit(page, '메모리 입력'); expect(qaRow(page)).toBe('메모리 입력'); expect(page.form.value.error).toContain('재로딩 시 복원할 수 없습니다')
  })
  it('종결 복귀 대기 중 다른 사건으로 이탈하면 이전 성공 알림을 내지 않는다', async () => {
    const { page, route, router } = await createPage(), wait = deferred()
    router.push.mockReturnValueOnce(wait.promise); const task = page.complete(); await flush()
    server = rawCompletion({ incident_id: 31 }); route.params.incidentId = '31'
    router.currentRoute.value = { path: '/qa/capa/incidents/31/completion' }; wait.resolve()
    expect(await task).toBe(false); expect(toast.show).not.toHaveBeenCalled()
  })
  it('승인 POST가 인증 만료되면 복구 후 GET 승인 기록으로만 기존 종결을 반영한다', async () => {
    const { page, router } = await createPage()
    fetch.mockResolvedValueOnce(new Response(JSON.stringify({ detail: '인증 만료' }), { status: 401 }))
    expect(await page.complete()).toBe(false); expect(auth.user).toBeNull()
    server = closedRaw(); await auth.ensure(true); await flush()
    expect(page.readOnly.value).toBe(true); expect(page.data.value.sections.qa_review.qa_approved_at).toBe(COMPLETION_STAMP)
    expect(fetch.mock.calls.filter(([, r]) => r.method === 'POST')).toHaveLength(1)
    expect(router.push).not.toHaveBeenCalled()
  })
})
