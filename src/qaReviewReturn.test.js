import { expect, it, vi } from 'vitest'
import { createRouter, createMemoryHistory, isNavigationFailure } from 'vue-router'
import { createReviewReturn } from './qaReviewReturn'
import { createReviewActions, createReviewStore, QA_REVIEW } from './reviews'
import { reportEntryState, reportBackLink, qaReportStatus } from './qaReportNavigation'
import { createRoleSession, sessionScope, ROLE, LOGIN_PATH, workspaceVisible } from './role'
import { createRouteGuard, finalRoleGuard } from './routeGuard'
import { createLogoutActions } from './logout'
import { revisionNotices } from './rcaRevision'

const identity = { code: 13, batch: 851, docNo: 'RCA-851', submission: 'submitted' }
const detail = '/qa/reports/13/851/RCA-851/submitted'
const deferred = () => { let resolve; const promise = new Promise(yes => { resolve = yes }); return { promise, resolve } }
function fixture(decision) {
  const values = new Map([['yield-rca-revisions', 'saved-draft']])
  const storage = { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v), removeItem: k => values.delete(k) }
  const session = createRoleSession(storage); session.login(ROLE.QUALITY)
  const store = createReviewStore(storage), review = { comment: '보존할 검토 의견', status: QA_REVIEW.PENDING }, state = {}
  const notify = vi.fn(), decide = vi.fn(decision ?? ((...args) => store.decide(...args)))
  const current = sessionScope(session)
  const actions = createReviewActions(review, identity, store.saveComment, decide, notify, current)
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: detail, component: {}, meta: { qa: true } }, { path: '/qa/reports', component: {}, meta: { qa: true } },
    { path: '/qa/monitoring', component: {}, meta: { qa: true } }, { path: '/qa/monitoring/history', component: {}, meta: { qa: true } },
    { path: '/monitoring', component: {} }, { path: LOGIN_PATH, component: {} },
  ] })
  router.onError(() => {})
  router.beforeEach(createRouteGuard(session, {}, async () => false))
  router.beforeResolve(finalRoleGuard(session))
  return { values, storage, session, store, review, state, decide, notify, router, actions, current,
    controller: createReviewReturn(actions, state, target => router.push(target), current) }
}
const destination = (origin = {}) => reportBackLink(identity, 'rca', origin, { label: '보고서 관리', to: '/qa/reports' }).to
it.each(['/qa/monitoring', '/qa/monitoring/history'])('%s에서 들어온 보완 요청은 같은 사건 RCA 영역으로 복귀한다', async path => {
  const f = fixture(); await f.router.push(detail)
  const query = { month: '2021-01', cause: 'R1', analysis: '1' }
  const target = destination(reportEntryState(identity, { path, query }))
  expect(await f.controller.perform(QA_REVIEW.CHANGES, target)).toBe(true)
  expect(f.router.currentRoute.value.path).toBe(path)
  expect(f.router.currentRoute.value.query).toMatchObject({ ...query, code: '13', batch: '851', submission: identity.submission })
  expect(f.router.options.history.state).toMatchObject({ qaCapaFocusStage: 'rca', qaCapaFocus: { code: '13', batch: '851', docNo: identity.docNo, submission: identity.submission } })
  expect(f.store.get(identity).status).toBe(QA_REVIEW.CHANGES)
})
it('보고서 관리 검색·필터·정렬·펼침 문맥과 직접 진입의 기본 복귀를 유지한다', async () => {
  const f = fixture(); await f.router.push(detail)
  const query = { search: '851', filters: '{"status":["검토 중"]}', sort: 'batch', direction: 'desc', opened: '["case"]' }
  await f.controller.perform(QA_REVIEW.CHANGES, destination(reportEntryState(identity, { path: '/qa/reports', query })))
  expect(f.router.currentRoute.value.query).toEqual(query)
  expect(destination()).toEqual({ path: '/qa/reports', query: {}, state: { qaReportListFocus: { ...identity, code: '13', batch: '851' } } })
})
it('요청 실패는 의견과 현재 주소를 유지하고 이동하지 않는다', async () => {
  const f = fixture(async () => { throw new Error('저장 실패') }); await f.router.push(detail)
  expect(await f.controller.perform(QA_REVIEW.CHANGES, destination())).toBe(false)
  expect(f.review).toMatchObject({ comment: '보존할 검토 의견', status: QA_REVIEW.PENDING, error: '저장 실패' })
  expect(f.router.currentRoute.value.path).toBe(detail)
  expect(f.state.saved).not.toBe(true)
})
it('저장 성공 뒤 라우터 중단은 요청을 다시 보내지 않고 복귀만 재시도한다', async () => {
  const f = fixture(); await f.router.push(detail)
  let block = true
  f.router.beforeEach(to => to.path === '/qa/reports' && block ? false : true)
  expect(await f.controller.perform(QA_REVIEW.CHANGES, destination())).toBe(false)
  expect(f.state).toMatchObject({ saved: true, returning: false })
  expect(f.state.error).toContain('검토 결과는 저장됐지만')
  expect(f.review.status).toBe(QA_REVIEW.CHANGES)
  expect(f.review.error).toBe('')
  expect(await f.controller.perform(QA_REVIEW.CHANGES, destination())).toBe(false)
  block = false
  expect(await f.controller.retry()).toBe(true)
  expect(f.router.currentRoute.value.path).toBe('/qa/reports')
  expect(f.decide).toHaveBeenCalledTimes(1)
  expect(f.notify).toHaveBeenCalledTimes(1)
})
it('이동 예외도 저장 실패와 구분하고 복귀 재시도를 중복 실행하지 않는다', async () => {
  const f = fixture(), gate = deferred(), state = {}, navigate = vi.fn().mockRejectedValueOnce(new Error('route loader failed')).mockReturnValue(gate.promise)
  const controller = createReviewReturn(f.actions, state, navigate, f.current)
  expect(await controller.perform(QA_REVIEW.CHANGES, destination())).toBe(false)
  expect(state.error).toContain('검토 결과는 저장됐지만')
  expect(state.failure.message).toBe('route loader failed')
  const retry = controller.retry()
  expect(await controller.retry()).toBe(false)
  gate.resolve()
  expect(await retry).toBe(true)
  expect(f.decide).toHaveBeenCalledTimes(1)
})
it('로그아웃 후 도착한 보완 저장 응답은 업무 자료만 보존하고 이동·토스트·옛 화면 갱신을 하지 않는다', async () => {
  const gate = deferred(), started = deferred()
  const f = fixture(async (...args) => { started.resolve(); await gate.promise; return f.store.decide(...args) })
  await f.router.push(detail)
  const pending = f.controller.perform(QA_REVIEW.CHANGES, destination())
  await started.promise
  const logout = createLogoutActions({}, f.session, target => f.router.replace(target))
  expect(await logout.logout()).toBe(true)
  expect(f.router.currentRoute.value.path).toBe(LOGIN_PATH)
  expect(workspaceVisible(f.session, { path: detail, meta: { qa: true } })).toBe(false)
  f.session.login(ROLE.PROCESS); await f.router.replace('/monitoring')
  gate.resolve()
  expect(await pending).toBe(false)
  expect(f.router.currentRoute.value.path).toBe('/monitoring')
  expect(f.notify).not.toHaveBeenCalled()
  expect(f.review.status).toBe(QA_REVIEW.PENDING)
  const review = f.store.get(identity)
  expect(revisionNotices([{ id: identity.submission, report: identity, review }], {})).toHaveLength(1)
  expect(f.values.get('yield-rca-revisions')).toBe('saved-draft')
})
it('복귀가 지연되는 동안 로그아웃하면 로그인 이동이 우선하고 늦은 복귀는 취소된다', async () => {
  const f = fixture(), gate = deferred(), started = deferred(); await f.router.push(detail)
  f.router.beforeEach(async to => { if (to.path === '/qa/reports') { started.resolve(); await gate.promise } })
  const returning = f.controller.perform(QA_REVIEW.CHANGES, destination())
  await started.promise
  expect(await createLogoutActions({}, f.session, to => f.router.replace(to)).logout()).toBe(true)
  gate.resolve(); await returning
  expect(f.router.currentRoute.value.path).toBe(LOGIN_PATH)
  expect(f.state.error).toBe('')
  expect(f.decide).toHaveBeenCalledTimes(1)
})
it('조회 전·조회 실패에도 보고서 상태 계산은 null을 읽지 않는다', () => {
  expect(qaReportStatus(null, { status: QA_REVIEW.PENDING })).toBe('품질 담당자 검토 중')
  expect(qaReportStatus(undefined, {}, true)).toBe('읽기 전용')
  expect(qaReportStatus({ parentSubmission: 'old' }, { status: QA_REVIEW.PENDING })).toBe('재검토 중')
})
it('승인 성공은 기존 CAPA 포커스로 복귀한다', async () => {
  const f = fixture(); await f.router.push(detail)
  const target = { path: '/qa/monitoring', query: { code: '13', batch: '851', submission: identity.submission, capaRcaDoc: identity.docNo } }
  expect(await f.controller.perform(QA_REVIEW.APPROVED, target)).toBe(true)
  expect(f.router.options.history.state.qaCapaFocus).toEqual({ ...identity, code: '13', batch: '851' })
  expect(f.router.options.history.state.qaCapaFocusStage).toBeUndefined()
  expect(isNavigationFailure(undefined)).toBe(false)
})
