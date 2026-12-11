import { expect, it, vi } from 'vitest'
import { compile } from '@vue/compiler-dom'
import * as Vue from 'vue'
import monitoringSource from './views/Monitoring.vue?raw'
import batchCaseSource from './components/BatchCase.vue?raw'
import { createYieldBatchCardApi, readYieldBatchCard, readYieldLifecycle, yieldBatchDetail, yieldProcessSteps, yieldGaugePosition, yieldSummaryGlance } from './yieldBatchCard'
import { YIELD_STATE } from './yieldDashboardApi'
import { createYieldCardRefresh, emptyYieldCard } from './yieldCardRefresh'
const identity = { code: '13', batch: '001' }
const body = (extra = {}) => ({
  product_code: '13',
  product_name: '제품',
  batch_no: '001',
  order_id: 9,
  incident: null,
  steps: [
    {
      process_name: '타정',
      state: '완료',
      is_current: true,
      on_hold: false,
      work_start: null,
      work_end: null,
      yield_pct: '94.000',
      yield_lower_limit: '95',
      judgment: '하한 미달',
    },
  ],
  current: {
    process_name: '타정',
    yield_pct: '94.000',
    yield_lower_limit: '95',
    min_good_qty: 100.1,
    short_qty: 2.1,
    qty_unit: 'kg',
    equipment: ['설비 1'],
    material_lots: ['L1'],
    work_start: null,
    work_end: null,
  },
  lot_comparison: { batch_nos: ['002'], rows: [{ variable: 'yield_pct', average: 98.2, n_used: 1 }] },
  ...extra,
})
it('기존 상세 칸에 실제 수량·단위·설비·로트·비교 평균을 변환하고 이론량을 만들지 않는다', () => {
  const card = readYieldBatchCard(body(), identity)
  expect(card.glance).toMatchObject({ y: 94, limit: 95, minGoodQty: 100.1, shortQty: 2.1, qtyUnit: 'kg', press: '설비 1', lot: 'L1', start: ['기록 없음', ''] })
  expect(card.glance).not.toHaveProperty('theory')
  expect(card.basic.usual).toEqual({ value: 98.2, count: 1, batches: ['002'] })
  expect(card.actions).toMatchObject({ reportTo: null, approve: false, analyze: false })
})
it('다른 제품·배치의 상세를 섞지 않는다', () => {
  expect(() => readYieldBatchCard(body(), { ...identity, code: '17' })).toThrow()
  expect(() => readYieldBatchCard(body(), { ...identity, batch: '1' })).toThrow()
})
it('미제공 current와 공정 시각을 0이나 완료로 채우지 않는다', () => {
  const card = readYieldBatchCard(body({ current: null, steps: [], lot_comparison: null }), identity)
  expect(card.glance).toMatchObject({ y: null, minGoodQty: null, shortQty: null, press: null })
  expect(yieldProcessSteps(card).every((step) => step.tone === 'unknown' && step.note === '기록 없음')).toBe(true)
  expect(yieldProcessSteps(readYieldBatchCard(body(), identity))[0]).toMatchObject({ tone: 'low', note: '완료' })
})
it('카드의 사건 상태가 누락되면 기존 그래프 상태 우선순위를 보존한다', () => {
  const card = readYieldBatchCard(body({ incident: { incident_id: 4 } }), identity)
  expect(yieldBatchDetail({ real: true, serverState: YIELD_STATE.NORMAL }, card).kind).toBe('ok')
  expect(yieldBatchDetail({ real: true, serverState: YIELD_STATE.ACTION }, card).kind).toBe('active')
})
it('공정 진행·보류는 서버 상태 그대로 기존 공정 띠에 대응한다', () => {
  const card = readYieldBatchCard(
    body({
      steps: [
        { process_name: '타정', state: '진행 중', is_current: true, yield_pct: '94', yield_lower_limit: '95' },
        { process_name: '코팅', state: '수행 전', on_hold: true, yield_pct: null, yield_lower_limit: '95' },
      ],
    }),
    identity,
  )
  expect(yieldProcessSteps(card)).toMatchObject([
    { tone: 'alert', value: '94.000 %' },
    { tone: 'wait', note: '보류' },
  ])
})
it('다른 공정의 로트 평균을 타정 평소 값으로 쓰지 않는다', () => {
  const source = body()
  source.current.process_name = '코팅'
  expect(readYieldBatchCard(source, identity).basic.usual).toBeNull()
})
it('과거 그래프 측정값·누락 상태는 유지하고 오래된 그래프보다 최신 카드의 종결을 따른다', () => {
  const batch = { real: true, no: '001', yield: 93, start: null, end: '2021-01-01', serverState: null }
  expect(yieldBatchDetail(batch, readYieldBatchCard(body(), identity))).toMatchObject({ yield: 93, kind: 'unknown', verdict: '수율 일탈', end: '2021-01-01' })
  const card = readYieldBatchCard(body({ incident: { incident_id: 4, status: '완료', type_label: '수율 일탈' } }), identity)
  expect(yieldBatchDetail(batch, card)).toMatchObject({ yield: 93, kind: 'closed', verdict: '일탈 완료' })
  expect(yieldBatchDetail({ ...batch, serverState: YIELD_STATE.ACTION }, card).kind).toBe('closed')
})
it('정상 수율·사건 미발생 배치와 상태 미제공 배치에는 일탈 배지 문구가 없다', () => {
  const card = readYieldBatchCard(body({ steps: [], current: { yield_pct: '98', yield_lower_limit: '95' } }), identity)
  expect(yieldBatchDetail({ real: true, yield: 98, limit: 95, serverState: YIELD_STATE.NORMAL }, card)).toMatchObject({ kind: 'ok', verdict: null })
  expect(yieldBatchDetail({ real: true, yield: null, serverState: null }, null)).toMatchObject({ kind: 'unknown', verdict: null })
})
it('사건 ID가 없어도 그래프·카드의 하한 미달이나 실제 일탈 판정을 숨기지 않는다', () => {
  expect(yieldBatchDetail({ real: true, yield: 94, limit: 95, serverState: null }, null)).toMatchObject({ kind: 'unknown', verdict: '수율 일탈' })
  const card = readYieldBatchCard(body({ incident: null }), identity)
  expect(yieldBatchDetail({ real: true, yield: null, serverState: null }, card).verdict).toBe('수율 일탈')
  const above = readYieldBatchCard(body({ incident: null, current: null, steps: [{ is_current: true, judgment: '상한 초과' }] }), identity)
  expect(yieldBatchDetail({ real: true, yield: null, serverState: null }, above).verdict).toBe('수율 일탈')
})
it('완료 상세도 공통 게이지에 실제 타정 수율·하한·수량·설비를 연결하고 일탈 완료를 유지한다', () => {
  const source = body({ current: { process_name: '타정', yield_pct: '94.217', yield_lower_limit: '95.000', min_good_qty: 95000, short_qty: 783,
    qty_unit: '정', equipment: ['완료 배치 설비'], material_lots: ['완료 배치 로트'] }, incident: { incident_id: 1, status: '완료', type_label: '수율 일탈' } })
  source.steps[0] = { ...source.steps[0], yield_pct: '94.217', work_start: '2020-08-26T10:08:00+09:00', work_end: '2020-08-26T17:12:00+09:00' }
  const card = readYieldBatchCard(source, identity), detail = yieldBatchDetail({ real: true, yield: 94.217, campaignLimit: 95 }, card)
  const glance = yieldSummaryGlance(card, detail)
  expect(glance).toMatchObject({ process: '타정', y: 94.217, limit: 95, minGoodQty: 95000, shortQty: 783, qtyUnit: '정', press: '완료 배치 설비', lot: '완료 배치 로트', start: ['08.26', '10:08'], end: ['08.26', '17:12'] })
  expect(Math.abs(glance.limit - glance.y).toFixed(3)).toBe('0.783')
  expect(yieldGaugePosition(glance.y, glance.limit, glance.y)).toBeGreaterThan(0)
  expect(detail).toMatchObject({ kind: 'closed', verdict: '일탈 완료', yield: 94.217 })
  expect(yieldProcessSteps(card)[0]).toMatchObject({ tone: 'low', note: '완료' })
  expect(card.actions).toMatchObject({ approve: false, analyze: false })
})
it('다른 현재 공정의 수량·설비를 이력의 타정 정보로 섞거나 수율로 역산하지 않는다', () => {
  const card = readYieldBatchCard(body({ current: { process_name: '코팅', yield_pct: '99', yield_lower_limit: '98', min_good_qty: 98000, short_qty: 100, equipment: ['코팅 설비'], material_lots: ['코팅 로트'] } }), identity)
  const glance = yieldSummaryGlance(card, { yield: 94.217, campaignLimit: 90 })
  expect(glance).toMatchObject({ process: '타정', y: 94.217, limit: 95, minGoodQty: null, shortQty: null, qtyUnit: null, press: null, lot: null })
  expect(yieldSummaryGlance(null, { yield: 94.217, campaignLimit: 95 })).toMatchObject({ y: 94.217, minGoodQty: null, shortQty: null })
  expect(yieldSummaryGlance(card, { yield: null }).y).toBeNull()
  expect(yieldSummaryGlance(card)).toBe(card.glance)
})
it.each([false, true])('공정·QA의 실제 완료 상세는 같은 BatchCase를 쓰고 실제 연결 조건으로 RCA 영역을 연다: QA=%s', readOnly => {
  const component = { name: 'BatchCase' }
  const openingTag = monitoringSource.match(/<component :is="detail\.currentProcess[^\n]+>/)?.[0]
  const tag = openingTag && openingTag + '</component>'
  expect(tag).toBeTruthy()
  const render = new Function('Vue', compile(tag, { mode: 'function' }).code)({ ...Vue, resolveComponent: () => component })
  const context = { BatchCase: component, PlainBatchContent: () => null, processStages: [], detail: { real: true, kind: 'closed', no: '717', verdict: '일탈 완료' }, readOnly, code: '17', selectedCardState: {}, summaryInfo: [],
    processReportTarget: null, processAnalysisTarget: null, focusProcessIncident() {}, focusProcessRca() {}, receiveBatchCase() {} }
  const closed = render(context, [])
  expect(closed.type).toBe(component); expect(closed.props.summary).toBe(context.detail); expect(closed.props['read-only']).toBe(readOnly)
  context.detail = { real: true, kind: 'active', no: '851' }
  const active = render(context, [])
  expect(active.type).toBe(component); expect(active.props.summary).toBeUndefined()
  const opening = batchCaseSource.match(/<section v-else-if="[^"]*analysisVisible[^"]*"[^>]*>/)?.[0]?.replace('v-else-if=', 'v-if=')
  const section = new Function('Vue', compile(opening + '</section>', { mode: 'function' }).code)(Vue)
  expect(section({ currentProcess: false, rcaEntering: false, recordState: null, analysisVisible: false, running: false }, []).type).toBe(Vue.Comment)
  expect(section({ currentProcess: false, rcaEntering: false, recordState: null, analysisVisible: true, running: false }, []).type).toBe('section')
})
it.each(['수율 일탈', '이상 추세'])('진행 중 사건의 기존 %s 문구와 배지 종류를 유지한다', type_label => {
  const card = readYieldBatchCard(body({ incident: { incident_id: 4, status: 'RCA 진행 중', type_label } }), identity)
  expect(yieldBatchDetail({ real: true, yield: 94, serverState: null }, card)).toMatchObject({ kind: 'active', verdict: type_label })
  expect(yieldBatchDetail({ real: true, yield: 94, serverState: YIELD_STATE.ACTION }, null)).toMatchObject({ kind: 'active', verdict: '조치 필요' })
})
it('공통 상세 배지는 완료 문구를 표시하고 미발생·기록 없음에는 빈 span을 남기지 않는다', () => {
  const badge = monitoringSource.match(/<span v-if="detail\.verdict" class="chip"[^>]*>[\s\S]*?<\/span>/)?.[0]
  expect(badge).toBeTruthy()
  const render = new Function('Vue', compile(badge, { mode: 'function' }).code)(Vue)
  const closed = yieldBatchDetail({ real: true, yield: 94.217 }, readYieldBatchCard(body({ incident: { incident_id: 1, status: '완료', type_label: '수율 일탈' } }), identity))
  const vnode = render({ detail: closed }, [])
  expect(vnode.type).toBe('span')
  expect(vnode.children).toBe('일탈 완료')
  expect(vnode.props.class).toBe('chip')
  for (const detail of [yieldBatchDetail({ real: true, yield: 98, limit: 95, serverState: YIELD_STATE.NORMAL }, null), yieldBatchDetail({ real: true, yield: null }, null)]) {
    expect(render({ detail }, []).type).toBe(Vue.Comment)
  }
})
it('QA 단계는 같은 사건·배치의 서버 lifecycle만 사용한다', () => {
  const card = readYieldBatchCard(body({ incident: { incident_id: 4 } }), identity)
  const lifecycle = {
    incident_id: 4,
    batch_no: '001',
    stages: [
      { name: '일탈 발생', state: 'done' },
      { name: 'RCA', state: 'done' },
      { name: 'CAPA', state: 'current' },
      { name: '일탈 완료', state: 'waiting' },
    ],
  }
  expect(readYieldLifecycle(lifecycle, card).stages).toEqual([
    { id: 'incident', label: '일탈 발생', state: 'done' },
    { id: 'rca', label: 'RCA', state: 'done' },
    { id: 'capa', label: 'CAPA', state: 'current' },
    { id: 'complete', label: '일탈 완료', state: 'wait' },
  ])
  expect(() => readYieldLifecycle({ ...lifecycle, batch_no: '999' }, card)).toThrow()
})
it('카드 GET은 정확한 배치를 요청하고 404·401을 mock으로 대체하지 않는다', async () => {
  const get = vi.fn().mockRejectedValueOnce({ status: 404 }).mockRejectedValueOnce({ status: 401 }).mockResolvedValueOnce(body())
  const api = createYieldBatchCardApi({ get })
  expect(await api(identity)).toBeNull()
  await expect(api(identity)).rejects.toMatchObject({ status: 401 })
  expect((await api(identity)).no).toBe('001')
  expect(get.mock.calls[2][0]).toBe('/batches/001/card')
})
it('업무 상태 조회 실패로 수율 카드를 버리지 않고 기존 오류 UI에서 재조회할 수 있게 한다', async () => {
  const get = vi
    .fn()
    .mockResolvedValueOnce(body({ incident: { incident_id: 4 } }))
    .mockRejectedValueOnce({ status: 503 })
  const card = await createYieldBatchCardApi({ get })(identity)
  expect(card.glance.y).toBe(94)
  expect(card.workflow).toBeNull()
  expect(card.workflowError).toEqual({ status: 503 })
})

it('기존 수율 자는 하한 아래·위·같은 값에서도 점과 하한을 유효한 위치에 둔다', () => {
  for (const [value, limit] of [[94, 95], [98, 95], [95, 95]]) {
    for (const point of [value, limit]) {
      const position = yieldGaugePosition(value, limit, point)
      expect(Number.isFinite(position)).toBe(true)
      expect(position).toBeGreaterThanOrEqual(0)
      expect(position).toBeLessThanOrEqual(100)
    }
  }
  expect(yieldGaugePosition(null, 95, 95)).toBeNull()
})

it('일부 업무 상태가 미제공이어도 기존 QA 네 영역은 기록 없음으로 유지한다', () => {
  const card = readYieldBatchCard(body({ incident: { incident_id: 4 } }), identity)
  const stages = readYieldLifecycle({ incident_id: 4, batch_no: '001', stages: [{ name: 'RCA', state: 'current' }] }, card).stages
  expect(stages.map(stage => stage.id)).toEqual(['incident', 'rca', 'capa', 'complete'])
  expect(stages.map(stage => stage.state)).toEqual([null, 'current', null, null])
})

it('같은 851의 단계·문서 가용성을 갱신하고 사건 교체·소멸에 이전 lifecycle을 남기지 않는다', async () => {
  let incidentId = 2, closed = false
  const calls = []
  const transport = { get: async path => {
    calls.push(path)
    return path.startsWith('/batches/') ? body({ batch_no: '851',
      current: { process_name: '타정', yield_pct: '94.002', yield_lower_limit: '95.000' },
      incident: incidentId == null ? null : { incident_id: incidentId, status: closed ? '완료' : 'RCA 진행 중', type_label: '수율 일탈' },
      can_approve: true,
    }) : { incident_id: incidentId, batch_no: '851', stages: [{ name: 'RCA', state: closed ? 'done' : 'current' }], documents: [{ kind: 'rca', available: !closed }] }
  } }
  const read = createYieldBatchCardApi(transport), state = emptyYieldCard()
  const target = { owner: { personId: 7, role: 'process', version: 1 }, code: '13', batch: '851', view: '/monitoring' }
  const refresh = createYieldCardRefresh(state, (source, signal) => read({ ...source, signal }), () => target)
  await refresh.sync(); const previous = state.data.workflow
  closed = true; await refresh.reload()
  expect(state.data.workflow.stages.find(stage => stage.id === 'rca').state).toBe('done')
  expect(state.data.workflow.documents).toEqual([{ kind: 'rca', available: false }])
  expect(previous.stages.find(stage => stage.id === 'rca').state).toBe('current')
  expect(previous.documents).toEqual([{ kind: 'rca', available: true }])
  expect(yieldBatchDetail({ real: true, yield: 94.002, limit: 95, serverState: YIELD_STATE.ACTION }, state.data)).toMatchObject({ kind: 'closed', verdict: '일탈 완료', yield: 94.002 })
  expect(state.data.actions).toMatchObject({ approve: false, analyze: false })
  incidentId = 9; await refresh.reload()
  expect(state.data.workflow.incident_id).toBe(9)
  incidentId = null; await refresh.reload()
  expect(state.data.incident).toBeNull(); expect(state.data.workflow).toBeNull()
  expect(calls).toEqual(['/batches/851/card', '/incidents/2/lifecycle', '/batches/851/card', '/incidents/2/lifecycle', '/batches/851/card', '/incidents/9/lifecycle', '/batches/851/card'])
  refresh.dispose()
})
it('취소를 무시한 옛 카드 응답으로 다른 계정의 lifecycle GET을 새로 시작하지 않는다', async () => {
  const pending = Promise.withResolvers(), controller = new AbortController()
  const get = vi.fn().mockReturnValueOnce(pending.promise)
  const read = createYieldBatchCardApi({ get })
  const request = read({ ...identity, signal: controller.signal })
  controller.abort(); pending.resolve(body({ incident: { incident_id: 2 } }))
  await expect(request).rejects.toMatchObject({ name: 'AbortError' })
  expect(get).toHaveBeenCalledTimes(1)
})
it('늦은 lifecycle 응답도 취소 뒤 버리고 실패를 이전 단계·권한으로 대체하지 않는다', async () => {
  const pending = Promise.withResolvers(), controller = new AbortController()
  const get = vi.fn().mockResolvedValueOnce(body({ incident: { incident_id: 2 } })).mockReturnValueOnce(pending.promise)
  const request = createYieldBatchCardApi({ get })({ ...identity, signal: controller.signal })
  await Promise.resolve(); controller.abort()
  pending.resolve({ incident_id: 2, batch_no: '001', stages: [{ name: 'RCA', state: 'done' }] })
  await expect(request).rejects.toMatchObject({ name: 'AbortError' })
  const failure = Object.assign(new Error('lifecycle failed'), { status: 503 })
  get.mockResolvedValueOnce(body({ incident: { incident_id: 9 } })).mockRejectedValueOnce(failure)
  const next = await createYieldBatchCardApi({ get })(identity)
  expect(next.incident.incident_id).toBe(9); expect(next.workflow).toBeNull(); expect(next.workflowError).toBe(failure)
  expect(next.actions).toMatchObject({ approve: false, analyze: false })
})
