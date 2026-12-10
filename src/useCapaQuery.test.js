import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const lifecycle = vi.hoisted(() => ({ dispose: [], generation: 1 }))
vi.mock('vue', async original => ({ ...await original(), onBeforeUnmount: callback => lifecycle.dispose.push(callback) }))
vi.mock('./auth', async () => {
  const { reactive } = await import('vue')
  const state = reactive({ user: null, status: 'ready', pending: false, reloading: false })
  return { auth: Object.assign(state, { version: () => lifecycle.generation }) }
})

let auth, ref, effectScope, useCapaQueryLoad
const scopes = []
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { promise, resolve, reject } }
const flush = async () => { for (let index = 0; index < 8; index++) await Promise.resolve() }
function loadFor(selection) {
  const pending = [], scope = effectScope()
  const load = scope.run(() => useCapaQueryLoad(selection, signal => {
    const request = deferred()
    pending.push({ ...request, signal, selection: selection.value })
    return request.promise
  }))
  scopes.push(scope)
  return { load, pending }
}

beforeEach(async () => {
  vi.stubEnv('VITE_AUTH_MODE', 'real')
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() })
  ;({ ref, effectScope } = await import('vue'))
  ;({ auth } = await import('./auth'))
  lifecycle.generation = 1
  Object.assign(auth, { user: { personId: 8 }, status: 'ready', pending: false, reloading: false })
  ;({ useCapaQueryLoad } = await import('./useCapaQuery'))
})
afterEach(() => {
  for (const dispose of lifecycle.dispose.splice(0)) dispose()
  for (const scope of scopes.splice(0)) scope.stop()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe('CAPA 조회의 반응형 상태 경계 (DOM·브라우저 없음)', () => {
  it('인증 복구의 사용자 임시 반영 중에는 READY·복구 완료까지 조회하지 않는다', async () => {
    auth.status = 'checking'
    const { pending } = loadFor(ref(29))
    await flush(); expect(pending).toHaveLength(0)
    auth.recoverable = true; auth.status = 'ready'
    await flush(); expect(pending).toHaveLength(0)
    auth.recoverable = false
    expect(pending).toHaveLength(1)
    pending[0].resolve('복구된 사용자 결과'); await flush()
  })
  it.each(['resolve', 'reject'])('사건 변경과 조치 변경 뒤 이전 %s가 새 결과를 덮지 않는다', async method => {
    const selection = ref([29, 'CA-R4-01']), { load, pending } = loadFor(selection)
    pending[0].resolve({ incident: 29, action: 'CA-R4-01' }); await flush()
    expect(load.data.value).toEqual({ incident: 29, action: 'CA-R4-01' })
    selection.value = [31, 'CA-R8-01']
    expect(load.data.value).toBeNull()
    expect(load.loading.value).toBe(true)
    expect(pending[0].signal.aborted).toBe(true)
    selection.value = [31, 'PA-R8-01']
    expect(pending[1].signal.aborted).toBe(true)
    pending[2].resolve({ incident: 31, action: 'PA-R8-01' }); await flush()
    pending[1][method](new Error('이전 조치')); await flush()
    expect(load.data.value).toEqual({ incident: 31, action: 'PA-R8-01' })
    expect(load.error.value).toBeNull()
    expect(load.loading.value).toBe(false)
  })
  it.each(['resolve', 'reject'])('로그아웃·다른 계정 로그인 뒤 이전 %s를 버린다', async method => {
    const { load, pending } = loadFor(ref(29))
    lifecycle.generation++; auth.pending = true; auth.user = null
    expect(pending[0].signal.aborted).toBe(true)
    expect(load.data.value).toBeNull()
    auth.user = { personId: 7 }; auth.pending = false
    expect(pending).toHaveLength(2)
    pending[1].resolve('새 계정 결과'); await flush()
    pending[0][method](new Error('이전 계정')); await flush()
    expect(load.data.value).toBe('새 계정 결과')
    expect(load.error.value).toBeNull()
  })
  it('인증 복원·재로딩 중 호출하지 않고 선택 해제·재진입·재조회는 새 요청을 만든다', async () => {
    auth.user = null; auth.reloading = true
    const selection = ref(29), { load, pending } = loadFor(selection)
    await flush(); expect(pending).toHaveLength(0)
    auth.user = { personId: 8 }; auth.reloading = false
    expect(pending).toHaveLength(1)
    pending[0].resolve('첫 결과'); await flush()
    selection.value = null
    expect(load.data.value).toBeNull()
    expect(pending[0].signal.aborted).toBe(true)
    selection.value = 29
    pending[1].resolve('재진입 결과'); await flush()
    const reloaded = load.reload()
    pending[2].resolve('재조회 결과'); await reloaded
    expect(load.data.value).toBe('재조회 결과')
  })
  it('정상 빈 목록·자료 없음·권한·서버·네트워크 실패를 구분하고 재시도할 수 있다', async () => {
    const { load, pending } = loadFor(ref(29))
    pending[0].resolve({ items: [], total: 0 }); await flush()
    expect(load.data.value).toEqual({ items: [], total: 0 })
    for (const status of [401, 403, 404, 500, 0]) {
      const reloaded = load.reload(), failure = Object.assign(new Error('실제 실패 전달'), { status })
      pending.at(-1).reject(failure); await reloaded
      expect(load.data.value).toBeNull()
      expect(load.error.value).toBe(failure)
      expect(load.loading.value).toBe(false)
    }
    const reloaded = load.reload()
    expect(load.error.value).toBeNull()
    pending.at(-1).resolve(null); await reloaded
    expect(load.data.value).toBeNull()
    expect(load.error.value).toBeNull()
  })
  it('화면·모달 해제 후 늦은 성공은 결과에 들어가지 않는다', async () => {
    const { load, pending } = loadFor(ref(29))
    lifecycle.dispose[0]()
    expect(pending[0].signal.aborted).toBe(true)
    pending[0].resolve('해제된 화면'); await flush()
    expect(load.data.value).toBeNull()
  })
})
