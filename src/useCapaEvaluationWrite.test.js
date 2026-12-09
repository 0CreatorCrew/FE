import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { rawEffectiveness, nextCapaReport, APPROVED_AT } from '../tools/fixtures/capaEffectivenessWrite'

const lifecycle = vi.hoisted(() => ({ dispose: [], owner: '8', profileId: 8, transport: null }))
vi.mock('vue', async original => ({ ...await original(), onBeforeUnmount: callback => lifecycle.dispose.push(callback) }))
vi.mock('./auth', async () => {
  const { createAuthSession } = await vi.importActual('./auth')
  const { reactive } = await import('vue')
  const roles = reactive({ value: null, login(value) { this.value = value }, clear() { this.value = null } })
  lifecycle.transport = {
    authStatus: vi.fn(async () => ({ authenticated: true })),
    currentUser: vi.fn(async () => ({ personId: lifecycle.profileId, role: 'quality' })),
    login: vi.fn(async () => null), logout: vi.fn(async () => { throw new Error('로그아웃 통신 실패') }),
  }
  const auth = createAuthSession({ transport: lifecycle.transport, roles, real: true,
    owner: () => lifecycle.owner, selectOwner: value => { lifecycle.owner = String(value) }, reload: vi.fn() })
  return { auth, createAuthSession }
})
const flush = async () => { for (let i = 0; i < 50; i++) await Promise.resolve() }
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { promise, resolve, reject } }
let auth, api, vue, toast, storage, scopes, server, fetch
beforeEach(async () => {
  lifecycle.owner = '8'; lifecycle.profileId = 8; scopes = []; storage = new Map()
  vi.stubEnv('VITE_AUTH_MODE', 'real')
  vi.stubEnv('VITE_API_REAL', 'capaEffectiveness,capaActions,capaAction,capaReport,approveCapaReport,completionReport,saveCapaEffectiveness,approveCapaEffectiveness')
  vi.stubGlobal('sessionStorage', { getItem: k => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) })
  vi.stubGlobal('window', { history: { state: { qaIncidentOrigin: { incidentId: 29, path: '/qa/reports' } } } })
  server = rawEffectiveness()
  fetch = vi.fn().mockImplementation(async (url, request) => {
    if (request.method === 'PATCH') Object.assign(server.review, JSON.parse(request.body))
    if (request.method === 'POST') { server.review.approved_at = APPROVED_AT; server.status = '완료보고서 작성 중'; server.can_edit = false; server.can_approve = false }
    return new Response(JSON.stringify(server), { status: 200 })
  })
  vi.stubGlobal('fetch', fetch)
  ;({ auth } = await import('./auth')); ({ api } = await import('./api')); vue = await import('vue')
  ;({ toast } = await import('./toast')); vi.spyOn(toast, 'show').mockImplementation(() => {})
  ;(await import('./http')).observeAuthentication(auth)
  vi.spyOn(api, 'capaReport').mockImplementation(async () => nextCapaReport())
  await auth.ensure()
})
afterEach(() => {
  for (const dispose of lifecycle.dispose.splice(0)) dispose()
  for (const scope of scopes) scope.stop()
  vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules()
})
async function pageFor() {
  const { useCapaEvaluationWrite } = await import('./useCapaEvaluationWrite')
  const route = vue.reactive({ meta: { capaQuery: true }, params: { incidentId: '29' }, query: { code: '0013', batch: '851', span: '0' } })
  const router = { currentRoute: { value: { path: '/qa/capa/incidents/29/evaluation' } } }
  router.push = vi.fn(async target => { router.currentRoute.value = target })
  const scope = vue.effectScope(); scopes.push(scope)
  const page = scope.run(() => useCapaEvaluationWrite(route, router)); await flush()
  return { page, route, router }
}

describe('실제 인증 상태와 평가 입력 보존의 접점 (DOM·브라우저 없음)', () => {
  it('임시저장 뒤 평가 승인만 수행하고 기존 query·복귀 문맥으로 QA 9에 이동한다', async () => {
    const { page, route, router } = await pageFor()
    expect(page.readOnly.value).toBe(false)
    page.edit('review_opinion', '작성한 의견')
    expect(page.saveDisabled.value).toBe(false)
    expect(await page.complete()).toBe(true)
    expect(fetch.mock.calls.map(([, request]) => request.method)).toEqual(['GET', 'PATCH', 'POST', 'GET'])
    expect(router.push).toHaveBeenCalledWith({ path: '/qa/capa/incidents/29/report', query: { ...route.query }, state: window.history.state })
    expect(api.capaReport).toHaveBeenCalledTimes(1)
    expect(page.form.value.status).toBe('completed')
    expect(page.approveDisabled.value).toBe(true)
  })
  it('인증 확인 중 입력은 감추고 같은 사용자 복구 시 미저장 입력만 복원한다', async () => {
    const { page } = await pageFor(), wait = deferred()
    page.edit('review_opinion', '복원할 입력')
    lifecycle.transport.currentUser.mockReturnValueOnce(wait.promise)
    const checking = auth.ensure(true)
    expect(page.data.value).toBeNull()
    expect(page.readOnly.value).toBe(true)
    expect([...storage.keys()]).toContain('yield-user:8:yield-capa-evaluation-input:29')
    wait.resolve({ personId: 8, role: 'quality' }); await checking; await flush()
    expect(page.form.value.opinion).toBe('복원할 입력')
    expect(page.form.value.statusLabel).toContain('미저장')
    expect(fetch.mock.calls.every(([, request]) => request.method === 'GET')).toBe(true)
  })
  it('실패한 로그아웃의 기존 인증 복구에서도 입력을 유지하고 자동 저장·승인하지 않는다', async () => {
    const { page } = await pageFor()
    page.edit('evidence_summary', '사용자 요약')
    await expect(auth.logout()).rejects.toThrow('로그아웃')
    await flush()
    expect(auth.user.personId).toBe(8)
    expect(page.form.value.summary).toBe('사용자 요약')
    expect(fetch.mock.calls.every(([, request]) => request.method === 'GET')).toBe(true)
  })
  it('실제 http의 401 인증 만료 뒤 같은 사용자 복구는 입력을 보존하고 자동 재전송하지 않는다', async () => {
    const { page, router } = await pageFor()
    page.edit('review_opinion', '401 이후 보존할 입력')
    fetch.mockResolvedValueOnce(new Response(JSON.stringify({ detail: '로그인 필요' }), { status: 401 }))
    expect(await page.save()).toBe(false)
    expect(auth.user).toBeNull(); expect(page.data.value).toBeNull()
    await auth.ensure(true); await flush()
    expect(page.form.value.opinion).toBe('401 이후 보존할 입력')
    expect(fetch.mock.calls.filter(([, request]) => request.method === 'PATCH')).toHaveLength(1)
    expect(fetch.mock.calls.filter(([, request]) => request.method === 'POST')).toHaveLength(0)
    expect(router.push).not.toHaveBeenCalled()
  })
  it('다른 계정·다른 사건은 이전 입력을 공유하지 않으며 원래 계정 재진입 때만 복원한다', async () => {
    const { page, route } = await pageFor()
    page.edit('review_opinion', '사용자 8의 사건 29')
    lifecycle.profileId = 9; lifecycle.owner = '9'
    await auth.ensure(true); await flush()
    expect(page.form.value.opinion).toBe('서버 의견')
    lifecycle.profileId = 8; lifecycle.owner = '8'
    await auth.ensure(true); await flush()
    expect(page.form.value.opinion).toBe('사용자 8의 사건 29')
    server = rawEffectiveness({ incident_id: 31 }); route.params.incidentId = '31'
    await flush()
    expect(page.form.value.opinion).toBe('서버 의견')
  })
  it('계정 전환 중 늦은 PATCH 성공은 새 계정 상태·입력·토스트에 반영하지 않는다', async () => {
    const { page } = await pageFor(), wait = deferred()
    page.edit('review_opinion', '이전 계정 입력'); fetch.mockReturnValueOnce(wait.promise)
    const saving = page.save(), signal = fetch.mock.calls.at(-1)[1].signal
    lifecycle.profileId = 9; lifecycle.owner = '9'
    await auth.ensure(true); await flush()
    wait.resolve(new Response(JSON.stringify(rawEffectiveness()), { status: 200 }))
    expect(await saving).toBe(false); expect(signal.aborted).toBe(true)
    expect(page.form.value.opinion).toBe('서버 의견')
    expect(toast.show).not.toHaveBeenCalled()
  })
  it('새 문서 인스턴스는 같은 사용자별 미저장 입력을 복원하되 기존 자료를 업로드하지 않는다', async () => {
    const { page } = await pageFor()
    page.edit('review_opinion', '재로딩 복원')
    for (const dispose of lifecycle.dispose.splice(0)) dispose()
    for (const scope of scopes.splice(0)) scope.stop()
    const restored = await pageFor()
    expect(restored.page.form.value.opinion).toBe('재로딩 복원')
    expect(fetch.mock.calls.every(([, request]) => request.method === 'GET')).toBe(true)
  })
  it('브라우저 저장소 실패는 현재 입력을 유지하고 복원 한계를 기존 피드백에 알린다', async () => {
    const { page } = await pageFor()
    sessionStorage.setItem = () => { throw new Error('저장소 사용 불가') }
    page.edit('review_opinion', '메모리에 유지')
    expect(page.form.value.opinion).toBe('메모리에 유지')
    expect(page.form.value.error).toContain('재로딩 시 복원할 수 없습니다')
  })
  it('이동 완료를 기다리는 사이 다른 사건·화면으로 전환하면 이전 성공 토스트를 내지 않는다', async () => {
    const { page, route, router } = await pageFor(), wait = deferred()
    router.push.mockReturnValueOnce(wait.promise)
    const completing = page.complete(); await flush()
    expect(router.push).toHaveBeenCalledTimes(1)
    server = rawEffectiveness({ incident_id: 31 }); route.params.incidentId = '31'
    router.currentRoute.value = { path: '/qa/capa/incidents/31/evaluation' }
    wait.resolve(); expect(await completing).toBe(false)
    expect(toast.show).not.toHaveBeenCalled()
  })
})
