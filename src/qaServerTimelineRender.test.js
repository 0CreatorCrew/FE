import * as rcaPresentation from './rcaReportPresentation'
import { afterEach, expect, it, vi } from 'vitest'
import { computed, h, nextTick, reactive } from 'vue'
import { compileView, mount, nodes, text, unmountViews } from '../tools/fixtures/vueMemory'
import { planData } from '../tools/fixtures/capaPlanWrite'
import { readQaCapaDashboard, qaCapaDashboardTargets } from './qaCapaDashboard'
import { qaServerWorkflowTarget } from './qaServerWorkflowNavigation'
const block = { default: { render: () => null } }
const user = { personId: 8, role: 'quality' }, identity = { incidentId: 29, code: '0013', batch: '851' }
const auth = reactive({ user, status: 'ready', pending: false, recoverable: false, reloading: false, version: () => 1 })
afterEach(() => { unmountViews(); vi.unstubAllGlobals(); auth.user = user; auth.status = 'ready' })
async function page() {
  const route = reactive({ path: '/qa/monitoring', fullPath: '/qa/monitoring?code=0013&batch=851', query: { code: '0013', batch: '851' }, meta: { qa: true } })
  const router = { replace: vi.fn() }, report = planData(), data = readQaCapaDashboard(report, identity)
  const card = { real: true, code: identity.code, no: identity.batch, incident: { incident_id: 29, status: 'CAPA 보고서 작성 중' },
    workflow: { incident_id: 29, batch_no: '851', status: 'CAPA 보고서 작성 중', stages: [{ id: 'rca', state: 'done', label: 'RCA' }, { id: 'capa', state: 'current', label: 'CAPA' }] },
    rca: { snapshot: { incident_id: 29, run: { run_id: 'actual-run', run_no: 2, status: 'done' }, steps: [], six_m: [] } } }
  const recordState = reactive({ data: card, loading: false, error: null, current: true, reload: vi.fn() })
  const server = { state: reactive({ real: true, data, loading: false, error: null, phase: 'ready' }), targets: computed(() => qaCapaDashboardTargets(report, identity, user, route)), reload: vi.fn() }
  const history = { state: {}, replaceState: vi.fn(function (state) { this.state = state }) }
  const events = new EventTarget()
  vi.stubGlobal('window', { history, addEventListener: events.addEventListener.bind(events), removeEventListener: events.removeEventListener.bind(events), dispatchEvent: events.dispatchEvent.bind(events), matchMedia: () => ({ matches: true }) })
  const causeCard = compileView('components/RcaCauseCard', { './RcaCauseBadge.vue': { default: { props: ['label'], setup: p => () => h('span', p.label) } } })
  const summaryModules = { '../capaActionText': await import('./capaActionText'), './CapaGenerationPending.vue': block, './CapaPlanDecision.vue': {default:{render:()=>h('button','승인하기')}}, './RcaCauseCard.vue': { default: causeCard }, '../capaReportVisibility':await import('./capaReportVisibility'),'../capaCauseHeading': await import('./capaCauseHeading'), '../processCapaDashboardTargets': await import('./processCapaDashboardTargets'), '../auth': { auth, AUTH_STATE: { READY: 'ready' } }, '../processCapaFocus': await import('./processCapaFocus'), 'vue-router': { useRoute: () => route, useRouter: () => router }, '../qaCapaDashboard': await import('./qaCapaDashboard'), '../qaCapa': await import('./qaCapa'), '../reviews': await import('./reviews'),
    '../qaCapaView': await import('./qaCapaView'), '../qaDashboard': await import('./qaDashboard'), '../qaCapaResult': await import('./qaCapaResult'), '../qaCapaEvaluation': await import('./qaCapaEvaluation'), '../qaCompletionReport': await import('./qaCompletionReport'),
    './QaCapaState.vue': block, './QaCapaProgress.vue': block, './QaCapaReportLink.vue': block, './Sk.vue': block, './LoadFail.vue': block,
    './RcaCauseBadge.vue': { default: { props: ['label'], setup: p => () => h('span', p.label) } } }
  const summary = compileView('components/QaCapaSummary', summaryModules)
  const timeline = compileView('components/BatchTimeline', { '../batchTimeline': await import('./batchTimeline'), '../assets/qa-stage-current.svg': { default: '' }, '../assets/qa-stage-done.svg': { default: '' }, '../assets/qa-stage-wait.svg': { default: '' } })
  const modules = { '../rcaReportPresentation':rcaPresentation, './BatchTimeline.vue': { default: timeline }, './TimelineCompletionSummary.vue': { default: { render: () => h('p', { 'data-completion': true }, '완료보고서 실제 본문') } }, 'vue-router': { useRoute: () => route, useRouter: () => router }, '../qaDashboard': await import('./qaDashboard'), '../submissions': await import('./submissions'),
    '../qaCapa': await import('./qaCapa'), '../qaCompletionReport': await import('./qaCompletionReport'), '../similar': { similar: { no: null } }, '../yieldBatchCard': await import('./yieldBatchCard'),
    '../qaReportNavigation': await import('./qaReportNavigation'), '../useQaCapaDashboard': { useQaCapaDashboard: () => server }, '../auth': { auth },
    '../qaServerWorkflowNavigation': await import('./qaServerWorkflowNavigation'), '../qaTimelineRca': await import('./qaTimelineRca'), '../rcaReportNavigation': await import('./rcaReportNavigation'),
    './QaCapaSummary.vue': { default: summary }, './QaCompletionReportLink.vue': block, './RcaPanel.vue': block, './SimilarTable.vue': block, './Sk.vue': block, './LoadFail.vue': block,
    './RcaExecutionPanel.vue': { default: { props: ['remote'], setup: p => () => h('article', { 'data-run': p.remote.progress.snapshot?.run.run_no }, '실제 RCA 실행 기록') } },
    '../assets/qa-stage-current.svg': { default: '' }, '../assets/qa-stage-done.svg': { default: '' }, '../assets/qa-stage-wait.svg': { default: '' } }
  const view = compileView('components/QaBatchTimeline', modules), capa = { state: { record: null }, perform: vi.fn(), load: vi.fn() }
  const root = mount(view, { batch: { no: identity.batch }, code: identity.code, capa, recordState })
  return { root, recordState, server, history, capa, summary }
}
it('실제 lifecycle→RCA 기존 실행→CAPA 원인/조치/보고서 링크가 mock 제출본 없이 함께 보인다', async () => {
  const { root, capa } = await page(); await nextTick()
  expect(text(root)).toContain('실제 RCA 실행 기록'); expect(nodes(root).find(n => n.props['data-run']).props['data-run']).toBe(2)
  expect(text(root)).toContain('R4'); expect(text(root)).toContain('CA-R4-01 조치'); expect(text(root)).toContain('승인하기')
  expect(text(root)).not.toContain('품질 담당자 검토 요청이 없습니다'); expect(capa.perform).not.toHaveBeenCalled(); expect(capa.load).not.toHaveBeenCalled()
})
it('같은 사용자/사건의 CAPA focus는 로딩·실제 렌더 후 한 번만 소비한다', async () => {
  const { root, server, history } = await page(); await nextTick()
  const target = qaServerWorkflowTarget(identity, user); history.state = target.state
  const title = nodes(root).find(n => n.props.id === 'qa-capa-analysis'), scroll = vi.fn(), focus = vi.fn(); title.scrollIntoView = scroll; title.focus = focus
  const section = nodes(root).find(n => n.props.class === 'qbatch'); section.querySelector = selector => nodes(root).find(n => '#' + n.props.id === selector)
  server.state.loading = true; await nextTick(); expect(scroll).not.toHaveBeenCalled()
  server.state.loading = false; await nextTick(); await nextTick()
  expect(scroll).toHaveBeenCalledOnce(); expect(focus).toHaveBeenCalledOnce(); expect(history.state).not.toHaveProperty('qaServerWorkflowFocus')
})

it('A 공정 카드가 제공한 실제 CAPA도 같은 요약을 읽기 전용으로 소비하며 mock 재분석·승인을 열지 않는다', async () => {
  const { summary } = await page(), action = vi.fn()
  auth.user = { personId: 7, role: 'process' }
  const root = mount(summary, { server: planData(), documentTo: { path: '/reports/incidents/29/capa' }, state: { record: null, unavailableReason: '기존 mock 안내' }, onAction: action })
  await nextTick()
  expect(text(root)).toContain('CA-R4-01 조치')
  expect(text(root)).not.toContain('기존 mock 안내'); expect(nodes(root).filter(n => n.tag === 'button')).toHaveLength(0); expect(action).not.toHaveBeenCalled()
})

it('공정 CAPA 알림 초점은 실제 요약 렌더·사용자 확인 후 소비하고 재조회 시 반복하지 않는다', async () => {
  const { summary, history } = await page()
  auth.user = { personId: 7, role: 'process' }
  history.state = { processCapaFocus: { ...auth.user, ...identity, stage: 'capa' } }
  const props = reactive({ server: planData(), state: { record: null } })
  const root = mount(summary, props)
  const title = nodes(root).find(n => n.props.id === 'qa-capa-analysis'), scroll = vi.fn()
  title.isConnected = true; title.scrollIntoView = scroll; title.focus = vi.fn()
  await nextTick(); await nextTick()
  expect(scroll).toHaveBeenCalledOnce(); expect(history.state).not.toHaveProperty('processCapaFocus')
  window.dispatchEvent(new Event('process-capa-focus')); await nextTick(); await nextTick()
  expect(scroll).toHaveBeenCalledOnce()
})

it('실제 focus에 제품코드가 없는 RCA도 카드 문맥을 거쳐 CAPA R 배지 옆 원인 카드를 표시한다', async () => {
 const { root, recordState, server } = await page()
 recordState.data.result = { incident_id:29,rca_no:server.state.data.report.sections.plan.rca_no,batch:'851',focus:{batch_no:'851',process_name:'타정'},run:recordState.data.rca.snapshot.run,
 cards:[{id:'R4',label:'R4',name:'연결 원인명',title:'연결 원인명',stage:'타정',sub:'실제 설명',value:288,unit:'N'}] }
 await nextTick()
 expect(text(root)).toContain('연결 원인명'); expect(text(root)).not.toContain('실제 설명')
 recordState.data.result.rca_no = '다른 RCA'
 await nextTick(); expect(text(root)).not.toContain('연결 원인명')
})

it('QA 공통 타임라인의 완료 본문이 해당 단계에 한 번만 있다', async () => {
 const {root,recordState}=await page()
 recordState.data.workflow.stages.push({id:'complete',label:'일탈 완료',state:'done'})
 await nextTick()
 expect(nodes(root).filter(n=>n.props['data-completion'])).toHaveLength(1)
 expect(text(root)).toContain('완료보고서 실제 본문')
})
