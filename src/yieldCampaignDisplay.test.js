import { describe, expect, it, vi } from 'vitest'
import { compile } from '@vue/compiler-dom'
import * as Vue from 'vue'
import source from './views/Monitoring.vue?raw'
import { DEFAULT_CAMPAIGN_SLOTS, isYieldPlaceholder, yieldCampaignDisplay } from './yieldCampaignDisplay'
import { summarizeYieldCampaign, yieldPlotLayout, yieldPlotSegments } from './yieldPresentation'
import { readActiveCampaigns, withFillerCampaign } from './yieldDashboardApi'

const batch = (no, value = 98) => ({ no, yield: value, state: 'done' })
const run = (batches = [], from = 850) => ({ from, to: batches.at(-1)?.no, batches })

describe('캠페인 표시 자리와 실제 데이터 분리', () => {
  it.each([1, 3])('%i건 수신에도 시작 기준 12자리를 유지한다', (count) => {
    const actual = Array.from({ length: count }, (_, i) => batch(850 + i))
    const campaign = run(actual),
      before = structuredClone(campaign)
    const display = yieldCampaignDisplay(campaign)
    expect(display.slots.map((b) => b.no)).toEqual(Array.from({ length: 12 }, (_, i) => 850 + i))
    expect(display).toMatchObject({ from: 850, to: 861, receivedCount: count })
    expect(display.slots.filter(isYieldPlaceholder)).toHaveLength(12 - count)
    expect(display.slots[0]).toBe(actual[0])
    expect(campaign).toEqual(before)
  })
  it('다른 제품의 명시적 시작 번호에도 동일하게 적용한다', () => {
    expect(yieldCampaignDisplay(run([batch(102)], 102)).to).toBe(113)
  })
  it('후속 수신 시 같은 좌표의 표시 자리만 실제 배치로 대체한다', () => {
    const first = batch(850),
      next = batch(851)
    const old = yieldCampaignDisplay(run([first])),
      fresh = yieldCampaignDisplay(run([next, first]))
    expect(fresh.slots[0]).toBe(first)
    expect(fresh.slots[1]).toBe(next)
    expect(old.slots[1]).toMatchObject({ no: 851, yield: null, placeholder: true })
    expect(yieldPlotLayout(old.slots.length, 1200).centers).toEqual(yieldPlotLayout(fresh.slots.length, 1200).centers)
  })
  it('중간 누락과 후미 미수신을 지나 선과 면적을 연결하지 않는다', () => {
    const { slots } = yieldCampaignDisplay(run([batch(852), batch(850)]))
    expect(yieldPlotSegments(slots, (b, i) => `${i},${b.yield}`)).toEqual(['0,98', '2,98'])
    expect(slots[1]).toMatchObject({ no: 851, yield: null, placeholder: true })
  })
  it('실제 0은 측정값으로 보존하고 미수신은 측정값·서버 상태가 없다', () => {
    const campaign = run([batch(850, 0)])
    const { slots } = yieldCampaignDisplay(campaign)
    expect(slots[0].yield).toBe(0)
    expect(isYieldPlaceholder(slots[0])).toBe(false)
    expect(yieldPlotSegments(slots, (b) => String(b.yield))).toEqual(['0'])
    expect(slots[1]).toEqual({ no: 851, yield: null, placeholder: true })
    expect(summarizeYieldCampaign(campaign).done).toBe(1)
  })
  it('전체 미수신은 명시된 시작 번호가 있을 때만 표시한다', () => {
    const campaign = run([])
    expect(yieldCampaignDisplay(campaign).slots).toHaveLength(DEFAULT_CAMPAIGN_SLOTS)
    expect(yieldPlotSegments(yieldCampaignDisplay(campaign).slots, (b) => b.yield)).toEqual([])
    expect(campaign.batches).toEqual([])
  })
  it.each([undefined, null, '', 'unknown', -1])('시작 정보 %s에서 번호를 추정하지 않는다', (from) => {
    expect(yieldCampaignDisplay({ from, batches: [] }).slots).toEqual([])
  })
  it('real의 수신 from을 시작 번호로 오인하거나 미확정 API 필드를 읽지 않는다', () => {
    const [campaign] = readActiveCampaigns({ product_code: '13', campaigns: [{ campaign_id: 1, batches: [{ batch_no: '852', yield_pct: '98' }] }] }, '13')
    expect(yieldCampaignDisplay(campaign).slots).toEqual(campaign.batches)
    expect(yieldCampaignDisplay(campaign).capacity).toBeUndefined()
    expect(yieldCampaignDisplay(campaign, 850).slots).toHaveLength(12)
  })
  it('12개 초과 배치와 기존 좌표를 보존하고 스크롤 영역을 늘린다', () => {
    const batches = Array.from({ length: 15 }, (_, i) => batch(850 + i))
    const display = yieldCampaignDisplay(run(batches))
    expect(display.slots).toEqual(batches)
    const old = yieldPlotLayout(12, 1200, 12),
      fresh = yieldPlotLayout(15, 1200, 12)
    expect(fresh.centers.slice(0, 12)).toEqual(old.centers)
    expect(fresh.width).toBe(1500)
  })
  it('과거 이력의 실제 집계·상태와 기준선을 바꾸지 않는다', () => {
    const campaign = { ...run([{ ...batch(850, 0), real: true, campaignLimit: 95, history: true }]), status: '종료', history: true, limit: 95 }
    const before = structuredClone(campaign),
      summary = summarizeYieldCampaign(campaign)
    yieldCampaignDisplay(campaign)
    expect(campaign).toEqual(before)
    expect(summarizeYieldCampaign(campaign)).toEqual(summary)
    expect(summary).toMatchObject({ done: 1, low: 1 })
  })
  it('좁은 화면에서도 12자리 최소 간격 76과 가로 스크롤을 유지한다', () => {
    const layout = yieldPlotLayout(12, 240, 12)
    expect(layout.cellWidth).toBe(76)
    expect(layout.width).toBe(912)
  })
})

it('실제 SVG 미수신은 포커스·측정값 없이 hover 영역과 정렬된 번호·점선만 가진다', () => {
  const template = source.match(/<g\s+v-for="\(b, i\) in slotsOf\(r\)"[\s\S]*?<\/g>/)[0]
  const render = new Function('Vue', compile(template, { mode: 'function' }).code)(Vue)
  const placeholder = yieldCampaignDisplay(run([])).slots[0]
  const context = {
    r: {},
    slotsOf: () => [placeholder],
    isYieldPlaceholder,
    month: false,
    open: null,
    pickedNo: null,
    active: () => false,
    below: () => false,
    toggle: vi.fn(),
    hoverOn: vi.fn(),
    cw: () => 76,
    x: () => 38,
    H: 200,
    TOP: 20,
    PLOT: 100,
  }
  const vnode = render(context, []).children[0]
  expect(vnode.props.role).toBe('img')
  expect(vnode.props.tabindex).toBeNull()
  expect(vnode.props['aria-label']).toBe('Batch 850, 미수신')
  const flatten = (node) => [node, ...(Array.isArray(node?.children) ? node.children.flatMap(flatten) : [])]
  const nodes = flatten(vnode)
  expect(nodes.some((n) => n.props?.class === 'hit')).toBe(true)
  const stem = nodes.find((n) => n.type === 'line' && n.props.class === 'stem')
  expect(stem.props.y1).toBe(20)
  expect(stem.props.y2).toBe(128)
  expect(nodes.some((n) => n.type === 'line' && n.props.class === 'stem')).toBe(true)
  expect(nodes.filter((n) => n.type === 'circle')).toHaveLength(1)
  expect(nodes.some((n) => n.type === 'text' && String(n.children) === '850')).toBe(true)
})

it('미수신에 click·Enter·Space가 전달돼도 선택·이동 전에 차단한다', () => {
  const body = source.match(/function toggle\(b\) \{([\s\S]*?)\n\}/)[1]
  const clear = vi.fn()
  const toggle = new Function('b', 'isYieldPlaceholder', 'clearProcessReturn', body)
  for (const event of ['click', 'Enter', 'Space']) {
    toggle({ no: 851, yield: null, placeholder: true, event }, isYieldPlaceholder, clear)
  }
  expect(clear).not.toHaveBeenCalled()
})

it('mock 현재 공정·예정 배치는 원본 상태를 보존하고 동일한 빈 자리로 표시한다', () => {
  const current = { no: 852, yield: null, state: 'running' }
  const planned = { no: 853, yield: null, state: 'planned' }
  const campaign = run([batch(850), batch(851), current, planned])
  const before = structuredClone(campaign)
  const display = yieldCampaignDisplay(campaign)
  expect(display.slots[2]).toEqual({ no: 852, yield: null, placeholder: true })
  expect(display.slots[3]).toEqual({ no: 853, yield: null, placeholder: true })
  expect(isYieldPlaceholder(current)).toBe(true)
  expect(isYieldPlaceholder(planned)).toBe(true)
  expect(campaign).toEqual(before)
  expect(summarizeYieldCampaign(campaign).done).toBe(2)
  expect(isYieldPlaceholder({ ...current, real: true })).toBe(false)
})

it('실제 active/history 예정은 번호 자리를 보존하고 비선택 빈 자리로 표시한다', () => {
  for (const history of [false, true]) {
    const actual = { no: '851', real: true, history, serverState: '예정', state: 'planned', yield: null, end: null, orderId: 5 }
    const campaign = { real: true, history, batches: [actual] }
    expect(isYieldPlaceholder(actual)).toBe(true)
    expect(yieldCampaignDisplay(campaign).slots).toEqual([{ no: '851', yield: null, placeholder: true }])
    expect(actual.orderId).toBe(5)
    expect(actual.state).toBe('planned')
  }
})

it('develop의 880~887 표시 줄은 8개 그대로 보존하고 E의 12자리를 덧붙이지 않는다', () => {
  const actual = { id: 1, live: true, status: '운영 중', limit: 95, batches: [{ no: '850', real: true, yield: 98.4 }] }
  const [original, filler] = withFillerCampaign([actual])
  const shown = yieldCampaignDisplay(filler)
  expect(original).toBe(actual)
  expect(shown.slots.map((b) => b.no)).toEqual(['880', '881', '882', '883', '884', '885', '886', '887'])
  expect(shown.slots.filter(isYieldPlaceholder)).toHaveLength(3)
  expect(shown.slots[4]).toMatchObject({ no: '884', state: 'running', yield: null })
  const body = source.match(/function toggle\(b\) \{([\s\S]*?)\n\}/)[1]
  const clear = vi.fn()
  const toggle = new Function('b', 'isYieldPlaceholder', 'clearProcessReturn', body)
  toggle(filler.batches[0], isYieldPlaceholder, clear)
  toggle(shown.slots[5], isYieldPlaceholder, clear)
  expect(clear).not.toHaveBeenCalled()
})

it('G 현재 공정 표시를 E 자리 위에 적용해 851 부재·예정 모두 중복 없이 보존한다', async () => {
  const { demoCurrentBatchDisplay, demoCurrentBatchConfig } = await import('./demoCurrentBatch')
  const config = demoCurrentBatchConfig({ VITE_DEMO_CURRENT_BATCH: 'true' })
  for (const missing of [true, false]) {
    const rows = Array.from({ length: 12 }, (_, i) => ({ batch_no: String(850 + i), state: i ? '예정' : '정상', yield_pct: i ? null : '98.4' })).filter(
      (row) => !missing || row.batch_no !== '851',
    )
    const [source] = readActiveCampaigns({ product_code: '13', campaigns: [{ campaign_id: 1, campaign_no: '920013', status: '운영 중', batches: rows }] }, '13')
    const before = structuredClone(source)
    const view = demoCurrentBatchDisplay(source, '13', config, yieldCampaignDisplay(source).slots)
    expect(view.batches.map((b) => b.no)).toEqual(Array.from({ length: 12 }, (_, i) => String(850 + i)))
    expect(view.batches[1]).toMatchObject({ no: '851', demoCurrent: true, placeholder: false, state: 'running', yield: null })
    expect(isYieldPlaceholder(view.batches[1])).toBe(false)
    expect(source).toEqual(before)
    expect(view.sourceRun).toBe(source)
    expect(summarizeYieldCampaign(view.sourceRun)).toEqual(summarizeYieldCampaign(source))
    const body = sourceCodeToggle()
    const clear = vi.fn()
    new Function('b', 'isYieldPlaceholder', 'clearProcessReturn', body)(view.batches[1], isYieldPlaceholder, clear)
    expect(clear).not.toHaveBeenCalled()
  }
})
function sourceCodeToggle() {
  return source.match(/function toggle\(b\) \{([\s\S]*?)\n\}/)[1]
}
it.each([
  ['0', '정상'],
  ['94.002', '조치 필요'],
  ['98.3', '종결'],
])('G 시연 설정이 켜져도 실제851 수율%s·상태%s는 E에서 서버 값으로 유지한다', async (value, state) => {
  const { demoCurrentBatchDisplay, demoCurrentBatchConfig } = await import('./demoCurrentBatch')
  const [run] = readActiveCampaigns(
    { product_code: '13', campaigns: [{ campaign_id: 1, campaign_no: '920013', status: '운영 중', batches: [{ batch_no: '851', state, yield_pct: value }] }] },
    '13',
  )
  const view = demoCurrentBatchDisplay(run, '13', demoCurrentBatchConfig({ VITE_DEMO_CURRENT_BATCH: 'true' }), yieldCampaignDisplay(run).slots)
  expect(view).toBe(run)
  expect(yieldCampaignDisplay(view).slots[0]).toMatchObject({ no: '851', yield: Number(value), serverState: state })
  expect(isYieldPlaceholder(view.batches[0])).toBe(false)
})
