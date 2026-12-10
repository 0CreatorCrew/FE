import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { reactive, h, nextTick } from 'vue'
import { compileView, mount, nodes, unmountViews } from '../tools/fixtures/vueMemory'
const transport = vi.hoisted(() => ({ rcaResult: vi.fn(), rcaEvidence: vi.fn(), rcaEvents: vi.fn() }))
vi.mock('./api', () => ({ api: transport }))
vi.mock('./auth', async () => {
  const { reactive } = await import('vue')
  return { AUTH_STATE: { READY: 'ready' }, auth: reactive({ status: 'ready', user: { personId: 8, role: 'quality' }, pending: false, reloading: false, recoverable: false, version: () => 1 }) }
})
let calls, result
const run = status => ({ run_id: '00112233-4455-6677-8899-aabbccddeeff', run_no: 1, status, started_at: '2026-12-09T00:00:00Z', finished_at: null })
const frame = status => ({ type: 'progress', content: { incident_id: 2, run: run(status), stage: 1, stage_label: '서버 단계', five_why_done: 0, five_why_total: 0, steps: [], six_m: [] } })
beforeEach(() => {
  vi.stubEnv('VITE_AUTH_MODE', 'real'); vi.stubEnv('VITE_RCA_READ_API', 'real'); vi.stubEnv('VITE_RCA_REPORT_API', 'real')
  calls = []; result = { incident_id: 2, rca_id: 22, rca_no: 'RCA-fixture', batch: '00851', focus: { product_code: '013' }, run: null }
  transport.rcaResult.mockImplementation(async () => structuredClone(result))
  transport.rcaEvents.mockImplementation((id, receive, options) => new Promise(resolve => { calls.push({ id, receive, options }); options.signal.addEventListener('abort', resolve) }))
})
afterEach(() => { unmountViews(); vi.unstubAllEnvs(); vi.resetModules(); vi.resetAllMocks() })
it('실제 대시보드 SFC→선택 사건→기존 hook→진행/완료 결과를 한 구독으로 연결한다', async () => {
  const { useRcaRead } = await import('./useRcaRead'), contract = await import('./rcaReadContract'), dashboard = await import('./rcaDashboard'), navigation = await import('./rcaReportNavigation'), { auth } = await import('./auth')
  const route = reactive({ path: '/qa/monitoring', meta: { qa: true }, query: { code: '013', batch: '00851' } })
  const recordState = reactive({ current: true, data: { real: true, code: '013', no: '00851', incident: { incident_id: 2, status: '발생보고서 확인 중' } } })
  const view = compileView('components/RcaDashboard', { 'vue-router': { useRoute: () => route }, '../auth': { auth, AUTH_STATE: { READY: 'ready' } }, '../rcaReadContract': contract,
    '../incidentQuery': await import('./incidentQuery'), '../useRcaRead': { useRcaRead }, '../rcaDashboard': dashboard, '../rcaReportNavigation': navigation,
    './RcaExecutionPanel.vue': { default: { props: ['remote'], setup: props => () => h('article', { 'data-status': props.remote.progress.snapshot?.run.status, 'data-batch': props.remote.data?.result.batch }) } } })
  const envelopes = []
  const root = mount(view, { recordState, headless: false, onOwnerState: value => envelopes.push(value) }); expect(transport.rcaResult).not.toHaveBeenCalled(); expect(transport.rcaEvents).not.toHaveBeenCalled()
  recordState.data.incident.status = 'RCA 진행 중'; await vi.waitFor(() => expect(calls).toHaveLength(1))
  expect(envelopes.at(-1)).toMatchObject({ owner: { personId: 8, role: 'quality', version: 1 }, identity: { incidentId: 2, code: '013', batch: '00851' } })
  expect(envelopes.at(-1).remote.progress).toBeTruthy()
  const emitted = envelopes.length
  recordState.data = { ...recordState.data }; await nextTick()
  expect(envelopes).toHaveLength(emitted); expect(calls).toHaveLength(1)
  expect(calls[0].id).toBe(2); expect(nodes(root).find(n => n.tag === 'article').props['data-batch']).toBeUndefined()
  calls[0].receive(frame('running')); await nextTick(); expect(nodes(root).find(n => n.tag === 'article').props['data-status']).toBe('running')
  result.run = run('done'); calls[0].receive(frame('done'))
  await vi.waitFor(() => expect(nodes(root).find(n => n.tag === 'article').props['data-batch']).toBe('00851'))
  expect(nodes(root).find(n => n.tag === 'article').props['data-status']).toBe('done'); expect(calls).toHaveLength(1); expect(calls[0].options.signal.aborted).toBe(true)
  route.query.batch = '717'; await nextTick(); expect(nodes(root).filter(n => n.tag === 'article')).toHaveLength(0)
  route.query.batch = '00851'
  const context = reactive({}), owned = []
  const parent = mount(view, { headless: true, context, onOwnerState: value => owned.push(value) })
  await nextTick(); const count = calls.length
  Object.assign(context, { owner: { personId: 8, role: 'quality', version: 1 }, identity: { incidentId: 2, code: '013', batch: '00851' } })
  await vi.waitFor(() => expect(calls.length).toBe(count + 1))
  expect(owned.at(-1).identity.incidentId).toBe(2)
  expect(nodes(parent).filter(n => n.tag === 'article')).toHaveLength(0)
  context.owner.personId = 9; await nextTick()
  expect(owned.at(-1)).toBeNull()
})
