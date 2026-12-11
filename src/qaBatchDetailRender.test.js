import { afterEach, expect, it, vi } from 'vitest'
import { h, nextTick, reactive } from 'vue'
import { useLoad } from './api'
import { createYieldCardRefresh, emptyYieldCard } from './yieldCardRefresh'
import { compileView, mount, nodes, text, unmountViews } from '../tools/fixtures/vueMemory'
afterEach(unmountViews)
function page(read, recordState) {
  const actor = reactive({ version: 1 }), session = reactive({ status: 'ready', pending: false, version: () => actor.version })
  const view = compileView('components/QaBatchDetail', {
    '../api': { api: { qaBatchIncident: read }, useLoad: fn => useLoad(fn, { sk: false }) },
    '../auth': { auth: session }, '../role': { role: actor }, '../qaBatchDetail': { qaBatchDetailMode: mode },
    './QaBatchTimeline.vue': { default: { render: () => h('p', '사건 타임라인') } },
    './Sk.vue': { default: { render: () => h('p', '불러오는 중') } },
    './LoadFail.vue': { default: { render: () => h('p', '조회 실패') } },
  })
  const props = reactive({ batch: { no: '850' }, code: '13', capa: { state: {} }, recordState })
  const root = mount({ setup: () => () => h(view, props, { default: () => h('article', '공통 공정 상세') }) })
  return { root, props, actor }
}
import { qaBatchDetailMode as mode } from './qaBatchDetail'
it('실제 사건 없는 카드는 조회를 추가하지 않고 같은 공정 상세 슬롯을 표시한다', async () => {
  const read = vi.fn(), { root } = page(read, { data: { incident: null }, loading: false })
  await nextTick(); expect(text(root)).toContain('공통 공정 상세'); expect(text(root)).not.toContain('사건 타임라인'); expect(read).not.toHaveBeenCalled()
})
it('실제 lifecycle 오류는 공정 상세나 사건 없음으로 대체하지 않는다', async () => {
  const { root } = page(vi.fn(), { data: { incident: { incident_id: 1 }, workflowError: new Error('실패') } })
  await nextTick(); expect(text(root)).toBe('조회 실패')
})
it('mock 배치와 계정 전환 후 이전 조회의 늦은 응답을 폐기한다', async () => {
  let finish
  const read = vi.fn().mockImplementationOnce(() => new Promise(resolve => { finish = resolve })).mockResolvedValueOnce({ docNo: 'INC-851' }).mockResolvedValue(null)
  const { root, props, actor } = page(read)
  expect(text(root)).toBe('불러오는 중')
  props.batch = { no: '851' }; await nextTick(); await vi.waitFor(() => expect(text(root)).toBe('사건 타임라인'))
  finish(null); await nextTick(); expect(text(root)).toBe('사건 타임라인')
  actor.version++; await nextTick(); await vi.waitFor(() => expect(text(root)).toBe('공통 공정 상세'))
})
it('mock 조회 실패 시 빈 사건 타임라인을 표시하지 않는다', async () => {
  const { root } = page(vi.fn().mockRejectedValue(new Error('실패')))
  await vi.waitFor(() => expect(text(root)).toBe('조회 실패'))
})

it('재조회 중 사건 타임라인 DOM을 유지하고 배치 초기화와 실패에서는 제거한다', async () => {
  const record = reactive({ current: true, refreshing: false, loading: false, data: { incident: { incident_id: 5 } }, error: null })
  const { root } = page(vi.fn(), record)
  await nextTick()
  const timeline = nodes(root).find(n => n.tag === 'p' && n.text === '사건 타임라인')
  record.current = false; record.refreshing = true; await nextTick()
  expect(text(root)).toBe('사건 타임라인')
  expect(nodes(root)).toContain(timeline)
  record.current = true; record.refreshing = false; record.data = { incident: { incident_id: 5 } }; await nextTick()
  expect(nodes(root)).toContain(timeline)
  record.error = new Error('재조회 실패'); await nextTick()
  expect(text(root)).toBe('조회 실패'); expect(nodes(root)).not.toContain(timeline)
  record.error = null; record.data = null; record.current = false; record.loading = true; await nextTick()
  expect(text(root)).toBe('불러오는 중')
})

it('실제 카드 갱신 컨트롤러의 current=false 중에도 일탈 블록을 재생성하지 않는다', async () => {
  const record = reactive(emptyYieldCard())
  let finish
  const fetch = vi.fn().mockResolvedValueOnce({ incident: { incident_id: 5 } }).mockImplementationOnce(() => new Promise(resolve => { finish = resolve }))
  const controller = createYieldCardRefresh(record, fetch, () => ({ owner: { personId: 8, role: 'quality', version: 1 }, code: '13', batch: '851', view: '/qa/monitoring' }))
  await controller.sync()
  const { root } = page(vi.fn(), record)
  await nextTick()
  const timeline = nodes(root).find(n => n.tag === 'p' && n.text === '사건 타임라인')
  const pending = controller.reload()
  await nextTick()
  expect(record.current).toBe(false); expect(record.refreshing).toBe(true)
  expect(text(root)).toBe('사건 타임라인'); expect(nodes(root)).toContain(timeline)
  finish({ incident: { incident_id: 5 } }); await pending; await nextTick()
  expect(record.current).toBe(true); expect(nodes(root)).toContain(timeline)
  controller.dispose()
})
