import { expect, it, vi } from 'vitest'
import { createRouter, createMemoryHistory } from 'vue-router'
import { rcaReadRoutes } from './rcaReadRoutes'
import { createRouteGuard } from './routeGuard'
import { rcaEvidencePath, rcaResultPath } from './rcaReadContract'
vi.mock('./views/Rca.vue', () => ({ default: {} }))
vi.mock('./views/RcaSources.vue', () => ({ default: {} }))
function setup(quality) {
  const router = createRouter({ history: createMemoryHistory(), routes: [...rcaReadRoutes,
    { path: '/rca/:batch(\\d+)', component: {} }, { path: '/:all(.*)*', component: {} }] })
  const canOpen = vi.fn(), session = { value: quality ? 'quality' : 'process', version: 0 }
  router.beforeEach(createRouteGuard(session, { analysed: false, confirmed: false }, canOpen))
  return { router, canOpen }
}
it.each([false, true])('실제 사건 경로 qa=%s는 mock 분석 플래그를 요구하지 않는다', async quality => {
  const { router, canOpen } = setup(quality)
  await router.push(rcaResultPath(1, quality))
  expect(router.currentRoute.value.params).toEqual({ incidentId: '1' })
  expect(router.currentRoute.value.meta).toMatchObject({ rcaIncident: true, qa: quality })
  await router.push(rcaEvidencePath(1, 'method', quality))
  expect(router.currentRoute.value.params).toEqual({ incidentId: '1', tab: 'method' })
  expect(canOpen).not.toHaveBeenCalled()
})
it('기존 batch 경로를 사건으로 재해석하지 않는다', () => {
  const { router } = setup(false)
  expect(router.resolve('/rca/717').params).toEqual({ batch: '717' })
  expect(router.resolve('/rca/717').meta.rcaIncident).toBeUndefined()
  expect(router.resolve('/rca/incidents/717').params).toEqual({ incidentId: '717' })
  expect(router.resolve('/rca/incidents/0').meta.rcaIncident).toBeUndefined()
})
it('새 실제 경로도 로그인과 역할별 진입 제한을 유지한다', async () => {
  const route = { path: '/rca/incidents/1', meta: { qa: false }, params: { incidentId: '1' } }
  expect(await createRouteGuard({ value: null, version: 0 }, {}, vi.fn())(route)).toBe('/login')
  expect(await createRouteGuard({ value: 'quality', version: 0 }, {}, vi.fn())(route)).toBe('/qa/monitoring')
  expect(await createRouteGuard({ value: 'process', version: 0 }, {}, vi.fn())({ ...route, path: '/qa/rca/incidents/1', meta: { qa: true } })).toBe('/monitoring')
})
