import { expect, it, vi } from 'vitest'
import { compile } from '@vue/compiler-dom'
import * as Vue from 'vue'
import monitoringSource from './views/Monitoring.vue?raw'
import { createYieldBatchCardApi, readYieldBatchCard, readYieldLifecycle, yieldBatchDetail, yieldProcessSteps, yieldGaugePosition } from './yieldBatchCard'
import { YIELD_STATE } from './yieldDashboardApi'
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
it('과거 그래프 측정값을 카드 current 값으로 덮지 않고 누락 상태를 종결로 추정하지 않는다', () => {
  const batch = { real: true, no: '001', yield: 93, start: null, end: '2021-01-01', serverState: null }
  expect(yieldBatchDetail(batch, readYieldBatchCard(body(), identity))).toMatchObject({ yield: 93, kind: 'unknown', verdict: '수율 일탈', end: '2021-01-01' })
  const card = readYieldBatchCard(body({ incident: { incident_id: 4, status: '완료', type_label: '수율 일탈' } }), identity)
  expect(yieldBatchDetail(batch, card)).toMatchObject({ yield: 93, kind: 'closed', verdict: '일탈 완료' })
  expect(yieldBatchDetail({ ...batch, serverState: YIELD_STATE.ACTION }, card).kind).toBe('active')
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
