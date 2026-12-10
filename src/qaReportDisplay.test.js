import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import * as Vue from 'vue'
import * as reportData from './rcaReportData'
import * as approval from './rcaReportApproval'
import { emptyRcaReportState } from './rcaReportState'
import { rcaApprovalFixture } from '../tools/fixtures/rcaApproval'
import { rcaReportFixture } from '../tools/fixtures/rcaReport'

import { compileView, mount, nodes, text, unmountViews } from '../tools/fixtures/vueMemory'
const empty = { default: { render: () => null } }
const route = () => Vue.reactive({ path: '/qa/reports/incidents/1/rca', fullPath: '/qa/reports/incidents/1/rca', params: { incidentId: '1' }, query: {} })
const router = value => ({ useRoute: () => value, useRouter: () => ({ replace: vi.fn(), push: vi.fn() }), onBeforeRouteLeave: vi.fn(), onBeforeRouteUpdate: vi.fn() })
function editor() {
  return { default: { props: { readOnly: Boolean, statusLabel: String }, setup(props, { slots }) {
    return () => Vue.h('section', { 'data-readonly': props.readOnly, 'data-status': props.statusLabel }, [slots['header-actions']?.(), slots.feedback?.()])
  } } }
}
function reportPage({ status = 'RCA 보고서 검토 중', canApprove = true, actor = 'quality', ready = true, changes = {} } = {}) {
  const body = actor === 'process' ? rcaReportFixture(1) : rcaApprovalFixture(1, status)
  Object.assign(body, { status, can_approve: canApprove })
  const state = Vue.reactive({ ...emptyRcaReportState(), report: reportData.readRcaReport(body, { incidentId: 1 }), ...changes })
  const actions = { save: vi.fn(), submit: vi.fn(), approve: vi.fn(), leave: vi.fn(), reload: vi.fn(), edit: vi.fn(), discard: vi.fn() }
  const session = () => ({ actor, ready, personId: actor === 'quality' ? 8 : 7 })
  const view = compileView('ServerRcaReport', { 'vue-router': router(route()), '../auth': { auth: { user: { personId: 8 } } },
    '../role': { ROLE: { PROCESS: 'process', QUALITY: 'quality' }, role: { value: actor } },
    '../useServerRcaReport': { useServerRcaReport: () => ({ state, actions, session }) }, '../rcaReportData': reportData,
    '../rcaReportNavigation': { serverRcaReportBack: () => ({ label: '보고서 관리', to: '/qa/reports' }), approvedRcaCapaTarget: vi.fn() },
    '../rcaReportApproval': approval, '../components/TopBar.vue': empty, '../components/ReportEditor.vue': editor() })
  const root = mount(view)
  return { root, state, actions, approve: () => nodes(root).filter(n => n.tag === 'button' && /승인하기|승인 확인 중/.test(text(n))) }
}
beforeEach(() => {
  vi.stubGlobal('window', { history: { state: {} } })
  vi.stubGlobal('fetch', vi.fn(() => { throw new Error('실제 HTTP 금지') }))
})
afterEach(() => { unmountViews(); expect(fetch).not.toHaveBeenCalled(); vi.unstubAllGlobals() })
it.each(['완료', 'CAPA 보고서 작성 중', 'CAPA 진행 중', '완료보고서 작성 중'])('%s RCA는 승인 버튼을 렌더링하지 않고 승인 완료 상태·QA 읽기 전용을 전달한다', status => {
  const page = reportPage({ status, canApprove: false })
  expect(page.approve()).toHaveLength(0)
  expect(nodes(page.root).find(n => n.tag === 'section').props).toMatchObject({ 'data-readonly': true, 'data-status': '승인 완료' })
  expect(page.actions.approve).not.toHaveBeenCalled()
})
it('완료 문서는 모순된 can_approve=true가 있어도 기존 업무 상태 판정으로 버튼을 숨긴다', () => {
  expect(reportPage({ status: '완료' }).approve()).toHaveLength(0)
})
it('can_edit=false/can_approve=true인 QA 검토 대상은 읽기 전용 본문과 활성 승인 버튼을 함께 제공한다', () => {
  const page = reportPage(), buttons = page.approve()
  expect(buttons).toHaveLength(1); expect(buttons[0].props.disabled).toBe(false)
  buttons[0].props.onClick(); expect(page.actions.approve).toHaveBeenCalledTimes(1)
  expect(nodes(page.root).find(n => n.tag === 'section').props['data-readonly']).toBe(true)
})
it.each(['loading', 'saving', 'approving', 'submitting', 'capaChecking', 'blocked', 'uncertain'])('%s 중에는 정상 대상 버튼이 남고 비활성화된다', async key => {
  const page = reportPage(); page.state[key] = key === 'uncertain' ? 'approve' : true; await Vue.nextTick()
  expect(page.approve()).toHaveLength(1); expect(page.approve()[0].props.disabled).toBe(true)
  expect(page.actions.approve).not.toHaveBeenCalled()
})
it('서버 승인 권한 없음·인증 미확정·공정 역할에는 QA 승인 버튼이 없다', () => {
  expect(reportPage({ canApprove: false }).approve()).toHaveLength(0)
  expect(reportPage({ ready: false }).approve()).toHaveLength(0)
  const page = reportPage({ actor: 'process', status: 'RCA 보고서 작성 중' })
  expect(page.approve()).toHaveLength(0)
  expect(nodes(page.root).filter(n => n.tag === 'button').map(text)).toEqual(['저장', '품질 담당자에게 보내기'])
})
function monitoringPage(initialQuery = {}, expanded = false) {
  const current = route(); current.path = '/qa/monitoring'; current.query = initialQuery
  const load = { data: Vue.ref(null), loading: Vue.ref(false), error: Vue.ref(null), reload: vi.fn() }
  const detail = Vue.ref(expanded)
  const monitoring = { default: { setup(_props, { slots }) { return () => Vue.h('main', [slots['selection-status']?.({ recordState: undefined }), detail.value ? Vue.h('article', '기존 배치 상세') : null]) } } }
  const view = compileView('QaMonitoring', { 'vue-router': router(current), './Monitoring.vue': monitoring, '../components/QaBatchTimeline.vue': empty,
    '../components/RcaDashboard.vue': empty, '../components/LoadFail.vue': { default: { props: { error: Error }, emits: ['retry'], setup: (props, { emit }) => () => Vue.h('button', { onClick: () => emit('retry') }, props.error.message) } },
    '../yieldConfig': { REAL_YIELD: true }, '../api': { api: { qaSubmissions: vi.fn() }, useLoad: () => load },
    '../qaDashboard': { requestForBatch: () => null, monitoringAnalysis: () => null, monitoringTarget: vi.fn(), sameCapaCase: () => false },
    '../qaCompletionReport': { qaReportProgress: () => ({ completed: false }) }, '../qaMonitoring': { monitoringResultContext: () => null, monitoringCaseRequest: () => null },
    '../submissions': { submissionPath: vi.fn() }, '../useQaCapa': { useQaCapa: () => ({ state: { record: null, loading: false }, load: vi.fn() }) },
    '../qaCapa': { capaIdentity: vi.fn(), QA_FOCUS_STAGE: {} }, '../qaCapaView': { hasStartedCapa: () => false }, '../qaReportNavigation': { reportEntryState: vi.fn() } })
  return { root: mount(view), current, load, detail }
}
it('초기 진입·선택·상세 펼침·전환·새로고침은 null-data 문구와 전용 빈 영역을 렌더링하지 않는다', async () => {
  vi.stubGlobal('fetch', vi.fn(() => { throw new Error('실제 HTTP 금지') }))
  const page = monitoringPage()
  for (const [query, expanded] of [[{}, false], [{ code: '13', batch: '839' }, false], [{ code: '13', batch: '839' }, true], [{ code: '17', batch: '717' }, true]]) {
    page.current.query = query; page.detail.value = expanded; await Vue.nextTick()
    expect(text(page.root)).not.toContain('연결된 품질 담당자 검토 기록이 없습니다.')
    expect(nodes(page.root).filter(n => String(n.props.class ?? '').includes('qamon-state'))).toHaveLength(0)
    if (expanded) expect(text(page.root)).toContain('기존 배치 상세')
  }
  const refreshed = monitoringPage({ code: '13', batch: '839' }, true)
  expect(text(refreshed.root)).not.toContain('연결된 품질 담당자 검토 기록이 없습니다.')
  expect(nodes(refreshed.root).filter(n => String(n.props.class ?? '').includes('qamon-state'))).toHaveLength(0)
  expect(fetch).not.toHaveBeenCalled()
})
it('QA 조회 오류·재시도·빈 목록 분기를 보존한다', async () => {
  const page = monitoringPage(); page.load.error.value = new Error('fixture 조회 오류'); await Vue.nextTick()
  const retry = nodes(page.root).find(n => n.tag === 'button'); expect(text(retry)).toBe('fixture 조회 오류')
  retry.props.onClick(); expect(page.load.reload).toHaveBeenCalledTimes(1)
  page.load.error.value = null; page.load.data.value = []; await Vue.nextTick()
  expect(text(page.root)).toContain('품질 담당자 검토 요청이 없습니다.')
  page.load.loading.value = true; await Vue.nextTick(); expect(text(page.root)).not.toContain('품질 담당자 검토 요청이 없습니다.')
})
