import { afterEach, describe, expect, it, vi } from 'vitest'
import { readCapaFinalReport, readCapaCompletion } from './capaFinalReportData'
import { createFinalReportActions, finalReportState, receiveFinalReport, finalApprovalDisabled } from './capaFinalReportActions'
import { capaIncidentBack, capaIncidentTarget } from './capaFinalReportNavigation'
import { capaReportLayout } from './capaReportLayout'

const stamp = '2026-12-09T12:00:00+09:00'
const person = { person_id: 8, person_name: '서버 품질 담당자' }
// 격리된 가상 사건이다. Batch 번호·CAPA ID를 incident_id로 사용하지 않는다.
const raw = (approved = false) => ({ incident_id: 29, capa_id: 84, capa_no: 'CAPA-fixture', status: '완료보고서 작성 중', status_label: approved ? '승인 완료' : '검토 중',
  updated_at: stamp, can_edit: false, can_approve: false, can_approve_report: !approved, report_approved_at: approved ? stamp : null, missing_fields: [], documents: [],
  sections: { plan: { capa_no: 'CAPA-fixture', product_code: '0013', batch_no: '851', plan_version: '2', written_date: '2026-12-08', owner: person,
    incident_no: 'INC-fixture', rca_no: 'RCA-fixture', root_causes: [{ label: 'R4', category_6m: '방법', cause_desc: '서버 원인' }],
    actions: [{ action_id: 'CA-R4-01', action_type: '시정조치', cause_label: 'R4', action_desc: '서버 조치', risk_desc: '서버 위험', scope: '서버 범위', department: null, due_date: null,
      assignee: person, eval_metric: '서버 지표', eval_scope: '서버 관찰 범위', eval_period: '서버 기간', acceptance_criteria: '서버 기준' }] },
    tracking: { done_count: 1, total: 1, actions: [{ action_id: 'CA-R4-01', status: '완료', status_updated_date: null, actual_done_date: null, execution_evidence: [], remark: null }] },
    effectiveness: { status_label: '평가 완료', overall_judgment: '추가 관찰', review_opinion: '의견을 판정 근거로 복사하지 않는다', approved_at: stamp, reviewer: person } } })
const rawCompletion = () => ({ incident_id: 29, completion_no: 'CR-fixture', status: '완료보고서 작성 중', status_label: '작성 중', updated_at: stamp,
  can_edit: true, can_approve: true, missing_fields: ['qa_review_comment'], documents: [], sections: {
    basic: { completion_no: 'CR-fixture', product_code: '0013', product_name: '서버 제품', batch_no: '851', reporter: person },
    yield_detail: { actual_yield_pct: null, recorded_yield_pct: '0', yield_lower_limit: '95.000', yield_upper_limit: null, compare_avg_yield: null, losses: [] },
    causes: { root_causes: [] }, actions: { capa_no: 'CAPA-fixture', actions: [] }, qa_review: { final_disposition: null, qa_review_comment: null } } })
const data = approved => readCapaFinalReport(raw(approved), 29)
const completionData = () => readCapaCompletion(rawCompletion(), 29)
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { promise, resolve, reject } }
function setup(input = data(false), options = {}) {
  const state = finalReportState(); receiveFinalReport(state, input)
  const calls = { approve: vi.fn().mockResolvedValue(data(true)), report: vi.fn().mockResolvedValue(data(true)), completion: vi.fn().mockResolvedValue(completionData()) }
  const onCompleted = vi.fn(), onConfirmed = vi.fn()
  const actions = createFinalReportActions(state, calls, { onCompleted, onConfirmed, ...options })
  return { state, calls, actions, onCompleted, onConfirmed }
}
afterEach(() => { vi.doUnmock('./auth'); vi.doUnmock('vue'); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules() })

describe('QA 9 실제 보고서 매핑·권한·이동', () => {
  it('본문 편집 권한 없이 최종 승인만 가능하고 서버 값·기존 27개 표시 항목을 보존한다', () => {
    const input = data(false), { state } = setup(input)
    expect(input).toMatchObject({ readOnly: true, can_edit: false, can_approve_report: true })
    expect(finalApprovalDisabled(state)).toBe(false)
    expect(input.report).toMatchObject({ docNo: 'CAPA-fixture', code: '0013', batch: '851' })
    const layout = capaReportLayout(input.report)
    expect(layout.flatMap(s => s.items)).toHaveLength(27)
    expect(layout[2].items.find(i => i.label === '판정 근거').entries[0].row.v).toBe('기록 없음')
    expect(JSON.stringify(input.report)).not.toContain('의견을 판정 근거로 복사하지 않는다')
    expect(input.sections.effectiveness.review_opinion).toContain('의견')
    expect(JSON.stringify(input.report)).toContain('CA-R4-01')
    expect(JSON.stringify(input.report)).toContain('서버 원인')
  })
  it('사건·CAPA·배치·최종 승인 권한 필드의 형식 오류를 거부한다', () => {
    expect(() => readCapaFinalReport(raw(), 851)).toThrow()
    expect(() => readCapaFinalReport({ ...raw(), can_approve_report: undefined }, 29)).toThrow()
    expect(() => readCapaFinalReport({ ...raw(), report_approved_at: '잘못된 시각' }, 29)).toThrow()
    const input = raw(); input.sections.plan.capa_no = '다른 문서'
    expect(() => readCapaFinalReport(input, 29)).toThrow()
  })
  it('다음 완료보고서는 조회 전용이며 서버 편집·승인 권한으로 쓰기를 열지 않는다', () => {
    const input = completionData()
    expect(input).toMatchObject({ readOnly: true, can_edit: true, can_approve: true, status: '완료보고서 작성 중' })
    expect(input.report.sections[1].rows[0].v).toContain('실제 기록 없음 / 기록 0%')
    expect(input.report.sections[4].rows[0].v).toBe('기록 없음')
  })
  it('서버 사건 ID와 기존 query·복귀 문맥을 다음 화면에 보존한다', () => {
    const query = { code: '0013', batch: '851', span: '0', search: '검색', opened: '29' }
    const state = { qaReportOrigin: { personId: 8, incidentId: 29, path: '/qa/monitoring/history', query, identity: { code: '0013', batch: '851' } } }
    expect(capaIncidentTarget(29, 'completion', query, state)).toEqual({ path: '/qa/capa/incidents/29/completion', query, state })
    expect(capaIncidentBack(data(false), {}, state, { personId: 8, role: 'quality' }).to).toEqual({ path: '/qa/monitoring/history', query })
    expect(capaIncidentBack(data(false), {}, { qaIncidentOrigin: { incidentId: 99, path: '/qa/monitoring' } }).to.path).toBe('/qa/reports')
    expect(capaIncidentBack(null).to.path).toBe('/qa/reports')
    expect(capaIncidentTarget(29, 'completion', {}, { ...state, current: '/old', position: 8 }).state).toEqual(state)
    expect(() => capaIncidentTarget('851/run', 'completion')).toThrow()
  })
})

describe('최종 CAPA 승인 상태 처리 (실제 네트워크 없음)', () => {
  it('불필요한 PATCH 없이 최종 승인 → CAPA GET → 완료보고서 GET → 기존 다음 화면 순서로 처리한다', async () => {
    const ctx = { query: { batch: '851' }, state: { qaIncidentOrigin: { incidentId: 29, path: '/qa/reports' } } }
    const { state, calls, actions, onCompleted } = setup(data(false), { context: () => ctx })
    expect(await actions.complete()).toBe(true)
    expect(calls.approve).toHaveBeenCalledWith(29, { signal: expect.any(AbortSignal) })
    expect(calls.approve.mock.invocationCallOrder[0]).toBeLessThan(calls.report.mock.invocationCallOrder[0])
    expect(calls.report.mock.invocationCallOrder[0]).toBeLessThan(calls.completion.mock.invocationCallOrder[0])
    expect(onCompleted).toHaveBeenCalledWith({ capa: data(true), completion: completionData(), origin: ctx })
    expect(state.server).toMatchObject({ report_approved_at: stamp, status: '완료보고서 작성 중' })
    expect(state.processing).toBe(false)
    expect(finalApprovalDisabled(state)).toBe(true)
  })
  it.each(['이미 승인', '권한 없음', '종결', '계획 단계'])('%s은 승인 POST를 보내지 않는다', async kind => {
    const input = raw(kind === '이미 승인')
    if (kind === '권한 없음') input.can_approve_report = false
    if (kind === '종결') input.status = '완료'
    if (kind === '계획 단계') { input.status = 'CAPA 보고서 작성 중'; input.can_edit = true }
    const { calls, actions } = setup(readCapaFinalReport(input, 29))
    expect(await actions.complete()).toBe(false)
    expect(calls.approve).not.toHaveBeenCalled()
  })
  it('서버가 저장하지 못하는 로컬 변경은 보존하고 승인을 차단한다', async () => {
    const { state, calls, actions } = setup()
    state.report.sections[0].rows[0].v = '로컬 변경'
    expect(await actions.complete()).toBe(false)
    expect(state.report.sections[0].rows[0].v).toBe('로컬 변경')
    expect(state.error).toContain('저장할 수 없는 본문 변경')
    expect(calls.approve).not.toHaveBeenCalled()
  })
  it('빠른 중복 클릭은 승인 POST 하나만 전송한다', async () => {
    const { calls, actions } = setup(), wait = deferred()
    calls.approve.mockReturnValue(wait.promise)
    const first = actions.complete()
    expect(await actions.complete()).toBe(false)
    wait.resolve(data(true)); expect(await first).toBe(true)
    expect(calls.approve).toHaveBeenCalledTimes(1)
  })
  it.each([401, 403, 404, 422])('승인 HTTP %s는 입력·화면을 유지하고 mock 성공으로 바꾸지 않는다', async status => {
    const { state, calls, actions, onCompleted } = setup(), before = JSON.stringify(state.report)
    calls.approve.mockRejectedValue(Object.assign(new Error('서버 거절'), { status }))
    expect(await actions.complete()).toBe(false)
    expect(state.error).toBe('서버 거절')
    expect(JSON.stringify(state.report)).toBe(before)
    expect(state.server.report_approved_at).toBeNull()
    expect(calls.report).not.toHaveBeenCalled(); expect(onCompleted).not.toHaveBeenCalled()
  })
  it('409 뒤 서버에 실제 승인 기록이 있을 때만 이미 승인된 다음 화면으로 간다', async () => {
    const { calls, actions, onCompleted } = setup()
    calls.approve.mockRejectedValue(Object.assign(new Error('이미 승인됨'), { status: 409 }))
    expect(await actions.complete()).toBe(true)
    expect(calls.report).toHaveBeenCalledTimes(1); expect(calls.approve).toHaveBeenCalledTimes(1)
    expect(onCompleted).toHaveBeenCalledTimes(1)
  })
  it('409라도 승인 시각이 없으면 다른 충돌이며 완료·이동하지 않는다', async () => {
    const { state, calls, actions, onCompleted } = setup()
    calls.approve.mockRejectedValue(Object.assign(new Error('상태 충돌'), { status: 409 }))
    calls.report.mockResolvedValue(data(false))
    expect(await actions.complete()).toBe(false)
    expect(state.error).toContain('최종 승인 기록을 확인하지 못했습니다')
    expect(state.server.report_approved_at).toBeNull()
    expect(calls.completion).not.toHaveBeenCalled(); expect(onCompleted).not.toHaveBeenCalled()
  })
  it.each([0, 408, 500])('승인 전송 오류 %s는 서버를 확인하며 자동 재승인하지 않는다', async status => {
    const { state, calls, actions, onCompleted } = setup()
    calls.approve.mockRejectedValue(Object.assign(new Error('통신 실패'), { status }))
    calls.report.mockResolvedValue(data(false))
    expect(await actions.complete()).toBe(false)
    expect(calls.approve).toHaveBeenCalledTimes(1)
    expect(calls.report).toHaveBeenCalledTimes(1)
    expect(state.server.report_approved_at).toBeNull(); expect(onCompleted).not.toHaveBeenCalled()
  })
  it.each(['승인', '409', '네트워크'])('%s 뒤 재조회 실패는 기존 버튼에서 GET만 재시도한다', async kind => {
    const { state, calls, actions, onCompleted } = setup()
    if (kind !== '승인') calls.approve.mockRejectedValue(Object.assign(new Error(kind), { status: kind === '409' ? 409 : 0 }))
    calls.report.mockRejectedValueOnce(new Error('조회 실패'))
    expect(await actions.complete()).toBe(false)
    expect(state.needsCheck).toBe(true)
    expect(state.error).toContain('조회만 재시도')
    expect(onCompleted).not.toHaveBeenCalled()
    expect(await actions.complete()).toBe(true)
    expect(calls.approve).toHaveBeenCalledTimes(1); expect(calls.report).toHaveBeenCalledTimes(2)
  })
  it('완료보고서 재조회 실패와 이동 실패도 재승인하지 않고 회복한다', async () => {
    const { state, calls, actions, onCompleted } = setup()
    calls.completion.mockRejectedValueOnce(new Error('완료보고서 조회 실패'))
    expect(await actions.complete()).toBe(false)
    expect(state.server.report_approved_at).toBe(stamp)
    onCompleted.mockRejectedValueOnce(new Error('이동 실패'))
    expect(await actions.complete()).toBe(false)
    expect(state.needsCheck).toBe(true)
    expect(await actions.complete()).toBe(true)
    expect(calls.approve).toHaveBeenCalledTimes(1)
  })
  it.each(['resolve', 'reject'])('계정·사건 변경 후 늦은 승인 %s는 상태·이동을 덮지 않는다', async method => {
    let current = true
    const { state, calls, actions, onCompleted } = setup(data(false), { isCurrent: () => current }), wait = deferred()
    calls.approve.mockReturnValue(wait.promise)
    const task = actions.complete(), signal = calls.approve.mock.calls[0][1].signal
    current = false; actions.dispose()
    wait[method](method === 'resolve' ? data(true) : new Error('이전 계정'))
    expect(await task).toBe(false); expect(signal.aborted).toBe(true)
    expect(state.server.report_approved_at).toBeNull()
    expect(calls.report).not.toHaveBeenCalled(); expect(onCompleted).not.toHaveBeenCalled()
  })
  it('재조회 중 사건 변경은 이전 승인 상태·완료보고서·이동을 반영하지 않는다', async () => {
    let current = true
    const { state, calls, actions, onCompleted } = setup(data(false), { isCurrent: () => current }), wait = deferred()
    calls.report.mockReturnValue(wait.promise)
    const task = actions.complete(); await Promise.resolve(); await Promise.resolve()
    current = false; actions.dispose(); wait.resolve(data(true))
    expect(await task).toBe(false)
    expect(state.server.report_approved_at).toBeNull()
    expect(calls.completion).not.toHaveBeenCalled(); expect(onCompleted).not.toHaveBeenCalled()
  })
  it('승인 200만으로 완료를 만들지 않고 미승인 재조회·다른 사건 응답을 거부한다', async () => {
    const { state, calls, actions, onCompleted } = setup()
    calls.report.mockResolvedValueOnce(data(false)).mockResolvedValueOnce({ ...data(true), incident_id: 99 })
    expect(await actions.complete()).toBe(false)
    expect(state.server.report_approved_at).toBeNull()
    expect(await actions.complete()).toBe(false)
    expect(calls.approve).toHaveBeenCalledTimes(1)
    expect(state.error).toContain('재조회')
    expect(onCompleted).not.toHaveBeenCalled()
  })
})

describe('선택적 실제 API와 정확한 HTTP 계약 (fetch 전부 대역)', () => {
  async function apiFor(mode) {
    vi.stubEnv('VITE_AUTH_MODE', 'real')
    vi.stubEnv('VITE_API_REAL', mode)
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() })
    const api = (await import('./api')).api
    ;(await import('./role')).role.login('quality')
    return api
  }
  it('실제 사건 경로·GET/POST·본문 없음과 취소 신호를 지키며 다른 승인/PATCH를 호출하지 않는다', async () => {
    const fetch = vi.fn().mockImplementation(async (url, request) => new Response(JSON.stringify(url.includes('/completion/') ? rawCompletion() : raw(request.method === 'POST')), { status: 200 }))
    vi.stubGlobal('fetch', fetch)
    const api = await apiFor('capaReport,approveCapaReport,completionReport'), options = { signal: new AbortController().signal }
    await api.capaReport(29, options); await api.approveCapaReport(29, options); await api.completionReport(29, options)
    expect(fetch.mock.calls.map(([url, req]) => [url, req.method, req.body])).toEqual([
      ['/api/v1/capa/29', 'GET', undefined], ['/api/v1/capa/29/report/approve', 'POST', undefined], ['/api/v1/completion/29', 'GET', undefined],
    ])
    for (const [, request] of fetch.mock.calls) {
      expect(request.credentials).toBe('include'); expect(request.signal).toBeInstanceOf(AbortSignal)
      expect(request.headers).not.toHaveProperty('Content-Type')
    }
    expect(sessionStorage.setItem).not.toHaveBeenCalled()
  })
  it.each(['', 'all', 'capaEffectiveness,capaActions,capaAction'])('%s는 신규 real API를 임의 활성화하거나 mock으로 대체하지 않는다', async mode => {
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch)
    const api = await apiFor(mode)
    await expect(api.capaReport(29)).rejects.toThrow('실제 서버 연결')
    await expect(api.approveCapaReport(29)).rejects.toThrow('실제 서버 연결')
    await expect(api.completionReport(29)).rejects.toThrow('실제 서버 연결')
    expect(fetch).not.toHaveBeenCalled()
  })
  it.each([401, 403, 404, 409, 422, 500])('real 승인 HTTP %s는 mock 완료로 바꾸지 않고 전달한다', async status => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: '서버 오류', code: 'conflict', missing_fields: ['qa_review_comment'] }), { status })))
    const api = await apiFor('approveCapaReport')
    await expect(api.approveCapaReport(29)).rejects.toMatchObject({ status, code: 'conflict', missingFields: ['qa_review_comment'] })
  })
})

describe('실제 composable의 계정·사건 요청 경계 (브라우저 없음)', () => {
  it('반응형 계정·사건 변경은 조회와 승인 요청을 취소하고 이전 화면 상태를 즉시 숨긴다', async () => {
    const original = await vi.importActual('vue'), disposals = [], scope = original.effectScope()
    vi.doMock('vue', () => ({ ...original, onBeforeUnmount: fn => disposals.push(fn) }))
    let version = 1
    const auth = original.reactive({ user: { personId: 8, role: 'quality' }, pending: false, reloading: false, status: 'ready', version: () => version })
    vi.doMock('./auth', () => ({ auth }))
    vi.stubEnv('VITE_AUTH_MODE', 'real'); vi.stubEnv('VITE_API_REAL', 'capaReport,approveCapaReport,completionReport')
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() })
    vi.stubGlobal('window', { history: { state: {} } })
    const reads = [], fetch = vi.fn().mockImplementation((url, request) => {
      const pending = deferred(); reads.push({ ...pending, url, request }); return pending.promise
    })
    vi.stubGlobal('fetch', fetch)
    const { useCapaFinalReport } = await import('./useCapaFinalReport')
    ;(await import('./role')).role.login('quality')
    const route = original.reactive({ path: '/qa/capa/incidents/29/report', meta: { capaFinalReport: true, qa: true }, params: { incidentId: '29' }, query: { batch: '851' } }), router = { push: vi.fn() }
    const page = scope.run(() => useCapaFinalReport(route, router))
    const flush = async () => { for (let i = 0; i < 30; i++) await Promise.resolve() }
    const respond = (pending, input) => pending.resolve(new Response(JSON.stringify(input), { status: 200 }))
    try {
      respond(reads[0], raw(false)); await flush()
      expect(page.state.server.incident_id).toBe(29)
      expect(page.disabled.value).toBe(false)
      const posted = page.complete()
      expect(reads[1].request.method).toBe('POST')
      version++; auth.pending = true; auth.user = null
      expect(reads[1].request.signal.aborted).toBe(true)
      expect(page.state.server).toBeNull()
      respond(reads[1], raw(true)); expect(await posted).toBe(false)
      expect(router.push).not.toHaveBeenCalled()
      auth.user = { personId: 9, role: 'quality' }; auth.pending = false
      const oldRead = reads.at(-1)
      route.params.incidentId = '31'
      expect(oldRead.request.signal.aborted).toBe(true)
      const next = raw(false); next.incident_id = 31
      respond(reads.at(-1), next); await flush()
      respond(oldRead, raw(true)); await flush()
      expect(page.state.server.incident_id).toBe(31)
      expect(page.state.server.report_approved_at).toBeNull()
      expect(page.state.error).toBe('')
    } finally { for (const dispose of disposals) dispose(); scope.stop() }
  })
})
