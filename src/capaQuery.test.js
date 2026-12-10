import { afterEach, describe, expect, it, vi } from 'vitest'
import { readCapaEffectiveness, readCapaAction, readCapaActions, matchCapaActions, requireCapaIncident, capaQueryNumber } from './capaQueryData'
import { capaQueryMetricRows, capaActionDocument } from './capaQueryPresentation'
import { capaQueryYieldPlot, capaQueryYieldGain } from './capaQueryChart'
import { createCapaQueryRequest } from './capaQueryRequest'

const batch = (number, phase, value) => ({ order_id: number, batch_no: String(number), phase, yield_pct: value, yield_lower_limit: '95.000', work_end: null })
const action = (id = 'CA-R1-01') => ({ action_id: id, action_type: '시정조치', cause_label: 'R1', action_desc: '서버 조치', status: '진행 중', actual_done_date: null,
  assignee: { person_id: 7, person_name: null }, department: '공정팀', due_date: '2026-12-10', status_updated_date: null, remark: null,
  eval_batches: [{ ...batch(4, '조치 후', null), step_no: 1 }], execution_evidence: ['문자열 증빙', 'https://example.invalid/evidence'] })
const response = () => ({ incident_id: 17, capa_id: 2, capa_no: 'CAPA-17', product_code: '0013', batch_no: '3', status: 'CAPA 진행 중', status_label: '작성 중',
  updated_at: '2026-12-08T10:00:00+09:00', can_edit: true, can_approve: true, actions_done: false, pending_actions: ['CA-R1-01'], capa_running: true, missing_fields: ['review_opinion'], documents: [],
  yield_chart: [batch(1, '조치 전', '98.4'), batch(2, '조치 전', '94'), batch(3, '일탈', '94.217'), batch(4, '조치 후', '0'), batch(5, '조치 후', null)],
  applied_actions: [action()], metrics: [{ variable: 'force', label: '배출력', unit: 'N', category_6m: null, cause_labels: ['R1'], before: 0, after: 22.5,
    after_batches: [{ batch_no: '4', value: null }, { batch_no: '5', value: 45 }], acceptance_criteria: ['서버 기준'], met: null }],
  evidence: [{ kind: 'rca_report', label: '원문 근거', ref: 'rca:17', detail: null }],
  review: { evidence_summary: '저장 요약', review_opinion: '저장 의견', overall_judgment: '추가 관찰', reviewer: null, approved_at: null, updated_at: null } })
const actionsResponse = () => ({ incident_id: 17, capa_no: 'CAPA-17', total: 2, done_count: 1, items: [action(), { ...action('PA-R1-01'), status: '완료' }] })
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { promise, resolve, reject } }
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetModules() })

describe('CAPA 실제 응답 변환', () => {
  it('Decimal 문자열·null·0·미판정·서버 평균과 모든 후속 배치를 구분한다', () => {
    const input = response(), result = readCapaEffectiveness(input, '17')
    expect(result.yield_chart.map(point => point.yield_pct)).toEqual([98.4, 94, 94.217, 0, null])
    expect(result.metrics[0]).toMatchObject({ before: 0, after: 22.5, met: null, after_batches: [{ value: null }, { value: 45 }] })
    expect(capaQueryMetricRows(result.metrics[0], result.comparison).map(row => row.text)).toEqual(['0 N', '기록 없음', '45 N'])
    expect(result.evaluation).toMatchObject({ summary: '저장 요약', opinion: '저장 의견', decision: 'observe', status: 'draft' })
    expect(result.evaluation.statusLabel).toContain('평가 작성 중')
    expect(result.evaluation.statusLabel).toContain('미완료 조치: CA-R1-01')
    expect(result).not.toHaveProperty('runId')
    expect(input.yield_chart[0].yield_pct).toBe('98.4')
  })
  it('저장 내용·수율 회복·완료 조치만으로 평가 승인이나 효과적을 만들지 않는다', () => {
    const input = response(); input.review.overall_judgment = null; input.actions_done = true; input.pending_actions = []; input.capa_running = false
    expect(readCapaEffectiveness(input, 17).evaluation).toMatchObject({ status: 'draft', decision: null })
    input.review.approved_at = '2026-12-08T10:00:00+09:00'
    expect(readCapaEffectiveness(input, 17).evaluation.status).toBe('completed')
  })
  it('빈 차트·지표·조치·근거를 mock으로 채우지 않는다', () => {
    const input = response(); input.yield_chart = []; input.metrics = []; input.applied_actions = []; input.evidence = []
    const result = readCapaEffectiveness(input, 17)
    expect(result.comparison).toMatchObject({ points: [], metrics: [], evidence: [] })
    expect(capaQueryYieldPlot(result.comparison).empty).toBe(true)
    expect(result.correctivePoints).toEqual([])
  })
  it('사건·제품·배치·CAPA·조치 식별자 불일치를 차단한다', () => {
    expect(() => readCapaEffectiveness(response(), 3)).toThrow('식별자')
    expect(() => readCapaEffectiveness({ ...response(), batch_no: '다른 배치' }, 17)).toThrow('식별자')
    expect(() => readCapaEffectiveness({ ...response(), product_code: '' }, 17)).toThrow('식별자')
    expect(() => readCapaAction(action(), 'PA-R1-01')).toThrow('식별자')
    expect(() => matchCapaActions(response(), { ...actionsResponse(), capa_no: '다른 CAPA' })).toThrow('식별자')
    expect(() => matchCapaActions(response(), { ...actionsResponse(), incident_id: 99 })).toThrow('식별자')
    expect(() => matchCapaActions(response(), { ...actionsResponse(), items: [] })).toThrow('식별자')
  })
  it.each([0, -1, '3/../4', '0017', 'run-17', '1.5', Number.MAX_SAFE_INTEGER + 1])('실제 사건 ID 이외의 값 %s를 거부한다', value => {
    expect(() => requireCapaIncident(value)).toThrow()
  })
  it.each([undefined, '', ' ', true, NaN, Infinity, '98%'])('없는 수치 %s를 0으로 채우지 않는다', value => {
    expect(() => capaQueryNumber(value)).toThrow()
  })
  it('미완료 조치 기록과 조회 총수·완료 수를 보존하고 공정별 수율을 섞지 않는다', () => {
    const list = matchCapaActions(readCapaEffectiveness(response(), 17), readCapaActions(actionsResponse(), 17))
    const record = readCapaAction(list.items[0], 'CA-R1-01')
    expect(list).toMatchObject({ total: 2, done_count: 1 })
    expect(record).toMatchObject({ status: '진행 중', actual_done_date: null, eval_batches: [{ step_no: 1, yield_pct: null }] })
    const document = capaActionDocument(response(), list, record)
    expect(document.sections[1].body[1].table.rows[0]).toContain('기록 없음')
    expect(document.sections[2].body[0].table.rows[1][1]).toBe('https://example.invalid/evidence')
    expect(document.sections[2].body[0].table).not.toHaveProperty('actionColumn')
    expect(readCapaEffectiveness(response(), 17).evidence[0]).toMatchObject({ ref: 'rca:17', detail: null })
  })
  it('여러 후속 배치의 서버 순서·개별값·단위·하한과 조치별 기록을 각각 보존한다', () => {
    const input = response()
    input.metrics.push({ ...input.metrics[0], variable: 'duration', unit: '분', before: null, after: 12,
      after_batches: [{ batch_no: '5', value: 12 }, { batch_no: '4', value: null }], acceptance_criteria: ['별도 시간 기준'], met: false })
    input.yield_chart.at(-1).yield_lower_limit = '96.5'
    const result = readCapaEffectiveness(input, 17)
    expect(result.comparison.points.map(point => [point.batch_no, point.yield_lower_limit])).toEqual([['1', 95], ['2', 95], ['3', 95], ['4', 95], ['5', 96.5]])
    expect(capaQueryMetricRows(result.metrics[0], result.comparison).map(row => [row.batch, row.text])).toEqual([['3', '0 N'], ['4', '기록 없음'], ['5', '45 N']])
    expect(capaQueryMetricRows(result.metrics[1], result.comparison).map(row => [row.batch, row.text])).toEqual([['3', '기록 없음'], ['5', '12 분'], ['4', '기록 없음']])
    expect(result.metrics[1]).toMatchObject({ after: 12, met: false, acceptance_criteria: ['별도 시간 기준'] })
    expect(capaQueryYieldGain(result.comparison)).toBeNull()
    const record = action('PA-R1-01')
    record.eval_batches = [{ ...batch(5, '조치 후', '0'), step_no: 2 }, { ...batch(4, '조치 후', null), step_no: 1 }]
    const shown = capaActionDocument(result, actionsResponse(), readCapaAction(record, record.action_id))
    expect(shown.sections[1].body[1].table.rows.map(row => row.slice(0, 3))).toEqual([['Batch 5', '2', '0 %'], ['Batch 4', '1', '기록 없음']])
  })
  it('정상 빈 조치 목록·상세의 빈 증빙은 등록된 자료로 보충하지 않는다', () => {
    const input = response(); input.applied_actions = []
    const list = matchCapaActions(input, readCapaActions({ incident_id: 17, capa_no: 'CAPA-17', items: [], total: 0, done_count: 0 }, 17))
    expect(capaActionDocument(input, list).sections[0].body[1].table.rows).toEqual([])
    const record = { ...action(), eval_batches: [], execution_evidence: [] }
    const document = capaActionDocument(input, list, readCapaAction(record, record.action_id))
    expect(document.sections[1].body[1].table.rows).toEqual([])
    expect(document.sections[2].body[0].table.rows).toEqual([])
  })
})

describe('기존 비교 그래프의 여러 배치 처리', () => {
  it('조치 전을 정상으로 단정하지 않고 모든 배치·하한을 그리며 미측정 구간을 잇지 않는다', () => {
    const comparison = readCapaEffectiveness(response(), 17).comparison, plot = capaQueryYieldPlot(comparison)
    expect(plot.points).toHaveLength(5)
    expect(plot.points[1].label).toBe('조치 전')
    expect(plot.points[3].y).not.toBeNull()
    expect(plot.points[4].y).toBeNull()
    expect(plot.segments).toHaveLength(3)
    expect(plot.limits).toHaveLength(1)
    expect(capaQueryYieldGain(comparison)).toBeNull()
    comparison.points[4].yield_lower_limit = 96
    expect(capaQueryYieldPlot(comparison).limits.map(limit => limit.value)).toEqual([95, 96])
  })
})

describe('인증·선택·화면 해제 경계', () => {
  it.each(['resolve', 'reject'])('이전 사건·조치의 늦은 %s를 버린다', async method => {
    const request = createCapaQueryRequest(), old = deferred(); let signal
    const pending = request.read(value => { signal = value; return old.promise }).catch(error => error)
    expect(await request.read(async () => '새 조치')).toBe('새 조치')
    expect(signal.aborted).toBe(true)
    old[method](new Error('오래된 값'))
    expect((await pending).name).toBe('AbortError')
  })
  it.each(['resolve', 'reject'])('로그아웃·사용자 변경 후 늦은 %s를 버린다', async method => {
    const request = createCapaQueryRequest(), old = deferred(); let session = 'qa:1'
    const pending = request.read(() => old.promise, () => session === 'qa:1').catch(error => error)
    session = 'qa:2'; old[method](new Error('이전 사용자'))
    expect((await pending).name).toBe('AbortError')
  })
  it('모달 닫기·화면 해제 때 실제 신호와 늦은 실패를 취소한다', async () => {
    const request = createCapaQueryRequest(), old = deferred(); let signal
    const pending = request.read(value => { signal = value; return old.promise }).catch(error => error)
    request.cancel(); old.reject(new Error('이탈 후 오류'))
    expect(signal.aborted).toBe(true)
    expect((await pending).name).toBe('AbortError')
  })
})

async function realApi(mode) {
  vi.stubEnv('VITE_API_REAL', mode)
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() })
  return (await import('./api')).api
}
describe('선택적 GET 연결', () => {
  it('Batch 851도 별도로 받은 사건·조치 ID로 조회하고 배치 번호를 사건 ID로 쓰지 않는다', async () => {
    // 형식 회귀용 가상 응답이며 851의 실제 사건·조치 존재를 증명하는 자료가 아니다.
    const incidentId = 29, actionId = 'PA-R4-01', input = response()
    Object.assign(input, { incident_id: incidentId, capa_no: 'CAPA-fixture', batch_no: '851', applied_actions: [] })
    input.yield_chart = input.yield_chart.map(point => point.phase === '일탈' ? { ...point, batch_no: '851' } : point)
    const selected = { ...action(actionId), cause_label: 'R4' }
    const list = { incident_id: incidentId, capa_no: input.capa_no, total: 1, done_count: 0, items: [selected] }
    const fetch = vi.fn().mockImplementation(async url => new Response(JSON.stringify(url.endsWith('effectiveness') ? input : url.endsWith('/actions') ? list : selected), { status: 200 }))
    vi.stubGlobal('fetch', fetch)
    const api = await realApi('capaEffectiveness,capaActions,capaAction')
    const result = await api.capaEffectiveness(incidentId)
    const records = matchCapaActions(result, await api.capaActions(result.incident_id))
    await api.capaAction(result.incident_id, records.items[0].action_id)
    expect(result.batch_no).toBe('851')
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(['/api/v1/capa/29/effectiveness', '/api/v1/capa/29/actions', '/api/v1/capa/29/actions/PA-R4-01'])
  })
  it('세 API는 공통 http의 /api/v1 경로·쿠키·취소 신호를 쓰며 재진입도 GET만 호출한다', async () => {
    const fetch = vi.fn().mockImplementation(async url => new Response(JSON.stringify(url.endsWith('effectiveness') ? response() : url.endsWith('/actions') ? actionsResponse() : action()), { status: 200 }))
    vi.stubGlobal('fetch', fetch)
    const api = await realApi('capaEffectiveness,capaActions,capaAction'), controller = new AbortController(), options = { signal: controller.signal }
    await api.capaEffectiveness(17, options); await api.capaActions(17, options); await api.capaAction(17, 'CA-R1-01', options); await api.capaAction(17, 'CA-R1-01', options)
    expect(fetch.mock.calls.map(([url]) => url)).toEqual(['/api/v1/capa/17/effectiveness', '/api/v1/capa/17/actions', '/api/v1/capa/17/actions/CA-R1-01', '/api/v1/capa/17/actions/CA-R1-01'])
    for (const [, request] of fetch.mock.calls) expect(request).toMatchObject({ method: 'GET', credentials: 'include', body: undefined, signal: expect.any(AbortSignal) })
    expect(sessionStorage.setItem).not.toHaveBeenCalled()
  })
  it.each(['', 'all', 'monitoring,yieldHistory'])('명시적인 CAPA 선택 없이 %s에서 mock·가짜 주소를 호출하지 않는다', async mode => {
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch)
    const api = await realApi(mode)
    await expect(api.capaEffectiveness(17)).rejects.toThrow('실제 서버 연결')
    await expect(api.capaActions(17)).rejects.toThrow('실제 서버 연결')
    await expect(api.capaAction(17, 'CA-R1-01')).rejects.toThrow('실제 서버 연결')
    expect(fetch).not.toHaveBeenCalled()
  })
  it.each([401, 403, 404, 500])('HTTP %s를 빈 결과나 mock 성공으로 바꾸지 않는다', async status => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: '서버 조회 오류' }), { status, headers: { 'X-Request-ID': 'capa-test' } })))
    const api = await realApi('capaEffectiveness,capaActions,capaAction')
    await expect(api.capaEffectiveness(17)).rejects.toMatchObject({ status, requestId: 'capa-test', message: '서버 조회 오류' })
    await expect(api.capaActions(17)).rejects.toMatchObject({ status })
    await expect(api.capaAction(17, 'CA-R1-01')).rejects.toMatchObject({ status })
  })
  it('세 GET의 네트워크 실패를 status 0으로 전달하고 mock 성공으로 바꾸지 않는다', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('연결 실패')))
    const api = await realApi('capaEffectiveness,capaActions,capaAction')
    await expect(api.capaEffectiveness(17)).rejects.toMatchObject({ status: 0 })
    await expect(api.capaActions(17)).rejects.toMatchObject({ status: 0 })
    await expect(api.capaAction(17, 'CA-R1-01')).rejects.toMatchObject({ status: 0 })
  })
})
