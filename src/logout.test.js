import { expect, it, vi } from 'vitest'
import { createRouter, createMemoryHistory, isNavigationFailure } from 'vue-router'
import { createRoleSession, sessionScope, workspaceVisible, ROLE, LOGIN_PATH } from './role'
import { createRouteGuard, finalRoleGuard } from './routeGuard'
import { createLogoutActions } from './logout'
const deferred = () => { let resolve; const promise = new Promise(yes => { resolve = yes }); return { promise, resolve } }
function fixture(access = async () => true, extra = []) {
  const values = new Map([['yield-qa-reviews', 'saved-review'], ['yield-rca-revisions', 'saved-draft']])
  const storage = { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v), removeItem: k => values.delete(k) }
  const session = createRoleSession(storage); session.login(ROLE.PROCESS)
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: LOGIN_PATH, component: {} }, { path: '/monitoring', component: {} },
    { path: '/qa/monitoring', component: {}, meta: { qa: true } },
    { path: '/reports/:batch/rca', component: {}, meta: { menu: 'reports', needs: 'analysed' } }, ...extra,
  ] })
  router.onError(() => {})
  router.beforeEach(createRouteGuard(session, {}, access))
  router.beforeResolve(finalRoleGuard(session))
  return { values, storage, session, router }
}
it('로그아웃 이동 실패는 역할을 복원하지 않고 재시도만 하며 업무 저장값을 유지한다', async () => {
  const f = fixture(), state = {}; await f.router.push('/monitoring')
  let block = true; f.router.beforeEach(to => to.path === LOGIN_PATH && block ? false : true)
  const clear = vi.spyOn(f.session, 'clear'), logout = createLogoutActions(state, f.session, to => f.router.replace(to))
  expect(await logout.logout()).toBe(false)
  expect(f.session.value).toBeNull()
  expect(workspaceVisible(f.session, f.router.currentRoute.value)).toBe(false)
  expect(state.error).toContain('로그아웃은 완료됐지만')
  block = false
  expect(await logout.logout()).toBe(true)
  expect(f.router.currentRoute.value.path).toBe(LOGIN_PATH)
  expect(clear).toHaveBeenCalledTimes(1)
  expect(f.values.get('yield-qa-reviews')).toBe('saved-review')
  expect(f.values.get('yield-rca-revisions')).toBe('saved-draft')
})
it('역할 삭제 실패는 현재 화면·역할을 유지하고 이동하지 않는다', async () => {
  const f = fixture(), navigate = vi.fn(), state = {}
  f.storage.removeItem = () => { throw new Error('storage denied') }
  expect(await createLogoutActions(state, f.session, navigate).logout()).toBe(false)
  expect(f.session.value).toBe(ROLE.PROCESS)
  expect(navigate).not.toHaveBeenCalled()
  expect(state.error).toContain('로그아웃하지 못했습니다')
})
it('보고서 접근 조회가 끝나기 전 로그아웃하면 오래된 가드는 로그인 화면을 바꾸지 않는다', async () => {
  const gate = deferred(), started = deferred(), f = fixture(() => { started.resolve(); return gate.promise })
  await f.router.push('/monitoring')
  const entering = f.router.push('/reports/851/rca'); await started.promise
  expect(await createLogoutActions({}, f.session, to => f.router.replace(to)).logout()).toBe(true)
  gate.resolve(true)
  expect(isNavigationFailure(await entering)).toBe(true)
  expect(f.router.currentRoute.value.path).toBe(LOGIN_PATH)
})
it('화면 지연 로딩 중 로그아웃하고 다른 역할로 로그인해도 옛 보고서가 되살아나지 않는다', async () => {
  const gate = deferred(), started = deferred()
  const f = fixture(undefined, [{ path: '/qa/reports', component: () => { started.resolve(); return gate.promise }, meta: { qa: true } }])
  f.session.login(ROLE.QUALITY); await f.router.push('/qa/monitoring')
  const entering = f.router.push('/qa/reports'); await started.promise
  await createLogoutActions({}, f.session, to => f.router.replace(to)).logout()
  f.session.login(ROLE.PROCESS); await f.router.replace('/monitoring')
  gate.resolve({}); await entering
  expect(f.router.currentRoute.value.path).toBe('/monitoring')
  expect(workspaceVisible(f.session, { path: '/qa/reports', meta: { qa: true } })).toBe(false)
})
it('같은 역할 재로그인도 이전 응답 범위를 무효화한다', () => {
  const f = fixture(), current = sessionScope(f.session)
  f.session.clear(); f.session.login(ROLE.PROCESS)
  expect(current()).toBe(false)
})

it.each([ROLE.PROCESS, ROLE.QUALITY])('develop의 없는 주소도 %s 역할 알림·업무 틀을 유지하고 로그아웃하면 해제한다', async actor => {
  const f = fixture(undefined, [{ path: '/missing', component: {}, meta: { missing: true } }])
  f.session.login(actor)
  await f.router.push('/missing')
  expect(f.router.currentRoute.value.meta.qa).toBe(actor === ROLE.QUALITY)
  expect(workspaceVisible(f.session, f.router.currentRoute.value)).toBe(true)
  await createLogoutActions({}, f.session, to => f.router.replace(to)).logout()
  expect(f.router.currentRoute.value.path).toBe(LOGIN_PATH)
  expect(workspaceVisible(f.session, f.router.currentRoute.value)).toBe(false)
})
