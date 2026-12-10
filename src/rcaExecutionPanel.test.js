import { afterEach, expect, it, vi } from 'vitest'
import { h, nextTick, reactive } from 'vue'
import * as contract from './rcaReadContract'
import * as progressContract from './rcaProgressContract'
import { compileView, mount, nodes, text, unmountViews } from '../tools/fixtures/vueMemory'
const run = status => ({ run_id: '00112233-4455-6677-8899-aabbccddeeff', run_no: 1, status })
const snapshot = status => ({ run: run(status), stage_label: '서버 조사 단계', five_why_done: 2, five_why_total: 3,
  steps: [{ stage: 1, text: '서버 기록 원문' }], six_m: [{ category_6m: '방법', status: '5 Why 중', title: '서버 가설' }] })
const empty = { default: { render: () => null } }
function panel(status = 'running') {
  const remote = reactive({ data: null, error: null, loading: false, reload: vi.fn(), progress: { snapshot: snapshot(status), connection: status === 'running' ? 'connected' : 'finished', reconnects: 0, error: null, reconnect: vi.fn() } })
  const view = compileView('components/RcaExecutionPanel', { vue: { defineAsyncComponent: () => ({ props: ['still', 'state'], setup: props => () => h('span', { 'data-orb-still': props.still, 'data-orb-state': props.state }) }) },
    './RcaPanel.vue': { default: { props: ['no', 'data'], setup: props => () => h('article', { 'data-batch': props.no }, '서버 완료 결과') } },
    './RcaSk.vue': empty, './LoadFail.vue': empty, '../rcaReadContract': contract, '../rcaProgressContract': progressContract })
  return { remote, root: mount(view, { remote, quality: true }) }
}
afterEach(unmountViews)
it('실제 수신 단계·6M·로그를 표시하고 done 결과를 같은 사건으로 이어 표시한다', async () => {
  const p = panel(); expect(text(p.root)).toContain('서버 조사 단계'); expect(text(p.root)).toContain('서버 기록 원문'); expect(text(p.root)).toContain('서버 가설')
  expect(nodes(p.root).find(n => 'data-orb-still' in n.props).props['data-orb-still']).toBe(false)
  p.remote.progress.snapshot = snapshot('done'); p.remote.progress.connection = 'finished'; p.remote.data = { result: { batch: '851', run: run('done') } }; await nextTick()
  expect(text(p.root)).toContain('RCA 분석 완료'); expect(text(p.root)).toContain('서버 완료 결과')
  expect(nodes(p.root).find(n => n.tag === 'article').props['data-batch']).toBe('851')
  expect(nodes(p.root).find(n => 'data-orb-still' in n.props).props['data-orb-still']).toBe(true)
  expect(text(p.root)).not.toContain('서버 기록 원문')
  nodes(p.root).find(n => n.tag === 'button').props.onClick(); await nextTick(); expect(text(p.root)).toContain('서버 기록 원문')
})
it.each(['done', 'failed', 'cancelled'])('최초 수신이 %s이면 진행을 재생하거나 성공을 만들어내지 않는다', status => {
  const p = panel(status); expect(nodes(p.root).find(n => 'data-orb-still' in n.props).props['data-orb-still']).toBe(true)
  expect(text(p.root)).not.toContain('RCA Agent가 분석하는 중'); expect(text(p.root)).not.toContain('서버 완료 결과')
  expect(p.remote.reload).not.toHaveBeenCalled(); expect(p.remote.progress.reconnect).not.toHaveBeenCalled()
})
it.each(['failed', 'cancelled'])('%s는 저장된 이전 결과를 최신 완료 결과로 표시하지 않는다', async status => {
  const p = panel(status); p.remote.data = { result: { batch: '717', run: run('done') } }; await nextTick(); expect(text(p.root)).not.toContain('서버 완료 결과')
})
