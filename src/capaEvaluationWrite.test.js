import { afterEach, describe, expect, it, vi } from 'vitest'
import { rawEffectiveness, effectiveness, approvedEffectiveness, nextCapaReport, APPROVED_AT } from '../tools/fixtures/capaEffectivenessWrite'
import { evaluationWriteState, evaluationSnapshot, evaluationPatch, evaluationDirty, acceptEvaluation, evaluationCanEdit,
  evaluationApprovalReason, evaluationWriteForm, restoreEvaluationInput, evaluationInputRecord } from './capaEvaluationWriteData'
import { createEvaluationWriteActions } from './capaEvaluationWriteActions'
import { createEvaluationInputStore } from './capaEvaluationInput'
import { createBusinessStorage } from './businessStorage'

const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { promise, resolve, reject } }
const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve() }
function setup(data = effectiveness(), hooks = {}) {
  const state = evaluationWriteState(), callbacks = { notify: vi.fn(), onCompleted: vi.fn(), ...hooks }
  let server = data
  const transport = {
    get: vi.fn(async () => server),
    save: vi.fn(async (_, patch) => {
      server = { ...server, review: { ...server.review, ...patch }, missing_fields: [] }
      return server
    }),
    approve: vi.fn(async () => { server = { ...approvedEffectiveness(), review: { ...server.review, approved_at: APPROVED_AT } }; return server }),
    report: vi.fn(async () => nextCapaReport()),
  }
  const actions = createEvaluationWriteActions(state, 29, transport, callbacks)
  acceptEvaluation(state, data, evaluationSnapshot(state))
  return { state, actions, transport, callbacks }
}
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules() })

describe('평가 필드별 저장·승인 순서와 경합', () => {
  it('변경한 세 필드만 PATCH하고 변경 없는 임시저장·승인에는 불필요한 PATCH가 없다', async () => {
    const { state, actions, transport } = setup()
    expect(await actions.save()).toBe(true); expect(transport.save).not.toHaveBeenCalled()
    actions.edit('review_opinion', '새 의견')
    expect(evaluationPatch(state)).toEqual({ review_opinion: '새 의견' })
    expect(await actions.save()).toBe(true)
    expect(transport.save.mock.calls[0][1]).toEqual({ review_opinion: '새 의견' })
    expect(evaluationDirty(state)).toEqual([])
    expect(await actions.complete()).toBe(true)
    expect(transport.save).toHaveBeenCalledTimes(1)
    expect(transport.approve).toHaveBeenCalledWith(29, { signal: expect.any(AbortSignal) })
  })
  it('요약·판정·의견 변경을 저장한 뒤 승인·평가 GET·CAPA 보고서 GET·기존 이동 순서로 처리한다', async () => {
    const origin = { query: { batch: '851', span: '0' }, state: { qaIncidentOrigin: { incidentId: 29, path: '/qa/reports' } } }
    const { state, actions, transport, callbacks } = setup(effectiveness(), { context: () => origin })
    actions.edit('evidence_summary', '새 요약'); actions.edit('overall_judgment', '미흡'); actions.edit('review_opinion', '새 의견')
    expect(await actions.complete()).toBe(true)
    expect(transport.save.mock.calls[0][1]).toEqual({ evidence_summary: '새 요약', review_opinion: '새 의견', overall_judgment: '미흡' })
    expect(transport.save.mock.invocationCallOrder[0]).toBeLessThan(transport.approve.mock.invocationCallOrder[0])
    expect(transport.approve.mock.invocationCallOrder[0]).toBeLessThan(transport.get.mock.invocationCallOrder[0])
    expect(transport.get.mock.invocationCallOrder[0]).toBeLessThan(transport.report.mock.invocationCallOrder[0])
    expect(callbacks.onCompleted).toHaveBeenCalledWith(expect.objectContaining({ origin, newlyApproved: true }))
    expect(state.server.status).toBe('완료보고서 작성 중')
    expect(state.server.review.approved_at).toBe(APPROVED_AT)
    expect(transport.report).toHaveBeenCalledTimes(1)
  })
  it('null은 그대로 유지하고 사용자가 비운 문자열만 저장하며 판정 null은 임시저장할 수 있다', async () => {
    const input = effectiveness(); Object.assign(input.review, { evidence_summary: null, review_opinion: null, overall_judgment: null })
    const { state, actions, transport } = setup(input)
    expect(evaluationPatch(state)).toEqual({})
    actions.edit('review_opinion', '')
    expect(await actions.save()).toBe(true)
    expect(transport.save.mock.calls[0][1]).toEqual({ review_opinion: '' })
    expect(state.values.evidence_summary).toBeNull()
    expect(await actions.complete()).toBe(false); expect(transport.approve).not.toHaveBeenCalled()
    expect(state.error).toContain('의견과 종합 판정')
  })
  it('저장 중 추가 입력은 늦은 응답으로 덮거나 저장 완료로 표시하지 않는다', async () => {
    const { state, actions, transport, callbacks } = setup(), wait = deferred()
    actions.edit('review_opinion', '요청한 의견')
    transport.save.mockReturnValue(wait.promise)
    const saving = actions.save()
    expect(actions.edit('review_opinion', '나중 의견')).toBe(true)
    actions.edit('evidence_summary', '나중 요약')
    const response = effectiveness(); response.review.review_opinion = '요청한 의견'
    wait.resolve(response); expect(await saving).toBe(true)
    expect(state.values.review_opinion).toBe('나중 의견')
    expect(state.values.evidence_summary).toBe('나중 요약')
    expect(evaluationDirty(state)).toEqual(['evidence_summary', 'review_opinion'])
    expect(state.error).toContain('아직 저장되지')
    expect(callbacks.notify).not.toHaveBeenCalled()
  })
  it.each(['새 값', '원래 값으로 되돌림'])('승인 선행 저장 중 %s도 편집 세대로 감지해 승인을 보내지 않는다', async kind => {
    const { state, actions, transport } = setup(), wait = deferred()
    actions.edit('review_opinion', 'A'); transport.save.mockReturnValue(wait.promise)
    const task = actions.complete()
    actions.edit('review_opinion', 'B')
    if (kind === '원래 값으로 되돌림') actions.edit('review_opinion', 'A')
    const response = effectiveness(); response.review.review_opinion = 'A'
    wait.resolve(response); expect(await task).toBe(false)
    expect(state.values.review_opinion).toBe(kind === '새 값' ? 'B' : 'A')
    expect(transport.approve).not.toHaveBeenCalled()
    expect(state.error).toContain('입력이 변경')
  })
  it('승인 선행 저장 실패는 입력을 보존하고 승인 POST를 호출하지 않는다', async () => {
    const { state, actions, transport } = setup()
    actions.edit('review_opinion', '보존할 의견'); transport.save.mockRejectedValue(new Error('저장 실패'))
    expect(await actions.complete()).toBe(false)
    expect(state.values.review_opinion).toBe('보존할 의견')
    expect(evaluationDirty(state)).toEqual(['review_opinion'])
    expect(transport.approve).not.toHaveBeenCalled()
  })
  it('저장과 승인의 중복 실행을 막고 승인 전송 이후에는 추가 입력을 잠근다', async () => {
    const { actions, transport } = setup(), wait = deferred()
    transport.approve.mockReturnValue(wait.promise)
    const task = actions.complete()
    await flush()
    expect(actions.edit('review_opinion', '승인 중 입력')).toBe(false)
    expect(await actions.save()).toBe(false); expect(await actions.complete()).toBe(false)
    wait.resolve(approvedEffectiveness()); await task
    expect(transport.approve).toHaveBeenCalledTimes(1)
  })
  it('저장 도중 다른 저장·승인은 보내지 않는다', async () => {
    const { actions, transport } = setup(), wait = deferred()
    actions.edit('review_opinion', '의견'); transport.save.mockReturnValue(wait.promise)
    const task = actions.save()
    expect(await actions.save()).toBe(false); expect(await actions.complete()).toBe(false)
    wait.resolve(effectiveness()); await task
    expect(transport.save).toHaveBeenCalledTimes(1); expect(transport.approve).not.toHaveBeenCalled()
  })
  it('늦은 GET은 저장되지 않은 입력을 덮지 않고 PATCH보다 오래된 GET은 전체를 버린다', async () => {
    const { state, actions, transport } = setup(), old = deferred()
    const fresh = effectiveness(); fresh.review.evidence_summary = '서버 새 요약'
    transport.get.mockResolvedValueOnce(fresh)
    actions.edit('review_opinion', '미저장 의견')
    await actions.read()
    expect(state.values.review_opinion).toBe('미저장 의견'); expect(state.values.evidence_summary).toBe('서버 새 요약')
    transport.get.mockReturnValueOnce(old.promise)
    const reading = actions.read()
    await actions.save()
    old.resolve(effectiveness()); await reading
    expect(state.values.review_opinion).toBe('미저장 의견')
    expect(state.baseline.review_opinion).toBe('미저장 의견')
    expect(evaluationDirty(state)).toEqual([])
  })
})

describe('서버 권한·상태·오류와 불확실한 승인', () => {
  it.each([
    ['완료', { status: '완료', can_edit: false, can_approve: false }, '현재 계정'],
    ['미완료 조치', { actions_done: false, pending_actions: ['CA-R4-01'], can_approve: false }, '미완료 조치'],
    ['실행 중', { capa_running: true, can_approve: false }, '작성 중'],
    ['권한 없음', { can_edit: false, can_approve: false }, '현재 계정'],
  ])('%s는 서버 상태에 따라 구분하며 승인하지 않는다', async (_, overrides, message) => {
    const { state, actions, transport } = setup(effectiveness(overrides))
    expect(evaluationApprovalReason(state)).toContain(message)
    expect(await actions.complete()).toBe(false)
    expect(transport.save).not.toHaveBeenCalled(); expect(transport.approve).not.toHaveBeenCalled()
  })
  it('편집·승인 권한은 별개이며 편집 없이 승인 가능한 서버 응답도 PATCH하지 않는다', async () => {
    const { state, actions, transport } = setup(effectiveness({ can_edit: false, can_approve: true }))
    expect(evaluationCanEdit(state)).toBe(false)
    expect(actions.edit('review_opinion', '불가')).toBe(false)
    expect(await actions.complete()).toBe(true); expect(transport.save).not.toHaveBeenCalled()
  })
  it('권한이 없어졌을 때 남은 변경을 보존하고 저장·승인을 차단한다', async () => {
    const { state, actions, transport } = setup()
    actions.edit('review_opinion', '입력 보존')
    transport.get.mockResolvedValueOnce(effectiveness({ can_edit: false, can_approve: true }))
    await actions.read()
    expect(state.values.review_opinion).toBe('입력 보존'); expect(state.error).toContain('보존')
    expect(await actions.save()).toBe(false); expect(await actions.complete()).toBe(false)
    expect(transport.save).not.toHaveBeenCalled(); expect(transport.approve).not.toHaveBeenCalled()
  })
  it('서버 missing_fields가 입력 수정으로 해소되면 저장 응답 확인 후 승인한다', async () => {
    const input = effectiveness({ missing_fields: ['review_opinion', 'overall_judgment'] }); input.review.review_opinion = null; input.review.overall_judgment = null
    const { actions, transport } = setup(input)
    actions.edit('review_opinion', '채운 의견'); actions.edit('overall_judgment', '효과적')
    expect(await actions.complete()).toBe(true)
    expect(transport.save).toHaveBeenCalledTimes(1); expect(transport.approve).toHaveBeenCalledTimes(1)
  })
  it.each([['capa_actions_pending', '미완료 조치'], ['capa_running', '작성 중']])('409 %s는 실제 code로 구분하고 승인 성공으로 바꾸지 않는다', async (code, message) => {
    const { state, actions, transport, callbacks } = setup()
    transport.approve.mockRejectedValue(Object.assign(new Error('서버 충돌'), { status: 409, code }))
    expect(await actions.complete()).toBe(false)
    expect(state.error).toContain(message); expect(transport.get).toHaveBeenCalledTimes(1)
    expect(callbacks.onCompleted).not.toHaveBeenCalled()
  })
  it('422 missing_fields는 기존 피드백에 표시하고 입력·화면을 보존한다', async () => {
    const { state, actions, transport, callbacks } = setup()
    transport.approve.mockRejectedValue(Object.assign(new Error('필수값'), { status: 422, missingFields: ['review_opinion', 'overall_judgment'] }))
    expect(await actions.complete()).toBe(false)
    expect(state.error).toContain('평가 의견, 종합 판정')
    expect(state.values.review_opinion).toBe('서버 의견'); expect(callbacks.onCompleted).not.toHaveBeenCalled()
  })
  it.each([401, 403, 404])('HTTP %s를 mock 완료로 바꾸지 않는다', async status => {
    const { state, actions, transport } = setup()
    transport.approve.mockRejectedValue(Object.assign(new Error('실제 오류'), { status }))
    expect(await actions.complete()).toBe(false)
    expect(state.server.review.approved_at).toBeNull(); expect(state.error).toBe('실제 오류')
  })
  it.each([0, 408, 500, 409])('결과 불명확/충돌 %s는 GET 승인 기록으로 확인하며 새 성공으로 단정하지 않는다', async status => {
    const { state, actions, transport, callbacks } = setup()
    transport.approve.mockRejectedValue(Object.assign(new Error('결과 불명확'), { status }))
    transport.get.mockResolvedValue(approvedEffectiveness())
    expect(await actions.complete()).toBe(true)
    expect(callbacks.onCompleted).toHaveBeenCalledWith(expect.objectContaining({ newlyApproved: false }))
    expect(state.server.review.approved_at).toBe(APPROVED_AT)
    expect(transport.approve).toHaveBeenCalledTimes(1)
  })
  it.each(['승인 후', '전송 실패'])('%s 재조회 실패의 다음 시도는 승인 POST를 재전송하지 않는다', async kind => {
    const { state, actions, transport, callbacks } = setup()
    if (kind === '전송 실패') transport.approve.mockRejectedValue(Object.assign(new Error('끊김'), { status: 0 }))
    transport.get.mockRejectedValueOnce(new Error('GET 실패')).mockResolvedValue(approvedEffectiveness())
    expect(await actions.complete()).toBe(false)
    expect(state.needsApprovalCheck).toBe(true); expect(state.error).toContain('조회만')
    expect(callbacks.onCompleted).not.toHaveBeenCalled()
    expect(await actions.complete()).toBe(true)
    expect(transport.approve).toHaveBeenCalledTimes(1)
  })
  it('승인 응답은 있으나 GET에 아직 승인 기록이 없으면 다음 시도도 조회만 한다', async () => {
    const { state, actions, transport } = setup()
    transport.get.mockResolvedValue(effectiveness())
    expect(await actions.complete()).toBe(false); expect(state.needsApprovalCheck).toBe(true)
    expect(await actions.complete()).toBe(false); expect(transport.approve).toHaveBeenCalledTimes(1)
  })
  it.each(['보고서 GET', '이동'])('%s 실패를 승인 실패와 구분하고 입력·현재 화면을 유지한다', async kind => {
    const { state, actions, transport, callbacks } = setup()
    if (kind === '보고서 GET') transport.report.mockRejectedValueOnce(new Error('다음 GET 실패'))
    else callbacks.onCompleted.mockRejectedValueOnce(new Error('이동 실패'))
    expect(await actions.complete()).toBe(false)
    expect(state.error).toContain('승인 응답은 받았습니다')
    expect(state.server.status).toBe('완료보고서 작성 중')
    expect(await actions.complete()).toBe(true); expect(transport.approve).toHaveBeenCalledTimes(1)
  })
  it('승인된 자료의 단순 재열람은 승인·저장·이동·성공 알림을 실행하지 않는다', async () => {
    const { actions, transport, callbacks } = setup(approvedEffectiveness())
    await actions.read()
    expect(await actions.save()).toBe(false); expect(await actions.complete()).toBe(false)
    expect(transport.approve).not.toHaveBeenCalled(); expect(callbacks.onCompleted).not.toHaveBeenCalled(); expect(callbacks.notify).not.toHaveBeenCalled()
  })
  it.each(['save', 'approve'])('계정·사건·화면 해제 뒤 늦은 %s 응답은 입력·상태·이동을 바꾸지 않는다', async method => {
    let current = true
    const { state, actions, transport, callbacks } = setup(effectiveness(), { isCurrent: () => current }), wait = deferred()
    if (method === 'save') actions.edit('review_opinion', '보존 입력')
    transport[method].mockReturnValue(wait.promise)
    const task = method === 'save' ? actions.save() : actions.complete()
    await flush()
    const signal = transport[method].mock.calls[0].at(-1).signal
    current = false; actions.dispose(); wait.resolve(approvedEffectiveness())
    expect(await task).toBe(false); expect(signal.aborted).toBe(true)
    expect(state.server.review.approved_at).toBeNull()
    expect(callbacks.onCompleted).not.toHaveBeenCalled(); expect(callbacks.notify).not.toHaveBeenCalled()
  })
  it('다른 사건·CAPA의 재조회 응답을 섞지 않는다', async () => {
    const { state, actions, transport, callbacks } = setup()
    transport.get.mockResolvedValue({ ...approvedEffectiveness(), capa_id: 99 })
    expect(await actions.complete()).toBe(false)
    expect(state.server.review.approved_at).toBeNull(); expect(callbacks.onCompleted).not.toHaveBeenCalled()
  })
})

describe('사용자별 미저장 입력 보관', () => {
  it('동일 사용자·사건의 새로고침만 복원하고 다른 사용자·사건·기존 mock 자료는 공유하지 않는다', () => {
    const values = new Map([['yield-qa-capa-evaluations', '기존 mock 보존']])
    const storage = { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v), removeItem: k => values.delete(k) }
    const own = owner => createEvaluationInputStore(createBusinessStorage(storage, true, owner))
    const { state, actions } = setup(); actions.edit('review_opinion', '사용자 8 입력')
    own(8).keep(29, evaluationInputRecord(state))
    expect(own(7).get(29)).toBeNull(); expect(own(8).get(31)).toBeNull()
    const restored = evaluationWriteState(); restoreEvaluationInput(restored, own(8).get(29))
    acceptEvaluation(restored, effectiveness(), evaluationSnapshot(restored))
    expect(restored.values.review_opinion).toBe('사용자 8 입력')
    expect(evaluationDirty(restored)).toEqual(['review_opinion'])
    expect(values.get('yield-qa-capa-evaluations')).toBe('기존 mock 보존')
    expect(evaluationWriteForm(restored).statusLabel).toContain('미저장 입력')
  })
})

describe('실제 평가 API 계약 (모든 fetch는 테스트 대역)', () => {
  async function apiFor(mode) {
    vi.stubEnv('VITE_AUTH_MODE', 'real')
    vi.stubEnv('VITE_API_REAL', mode)
    vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() })
    const api = (await import('./api')).api
    ;(await import('./role')).role.login('quality')
    return api
  }
  it('정확한 incident_id·PATCH 세 필드·승인 POST 본문 없음과 취소 신호를 지킨다', async () => {
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify(rawEffectiveness()), { status: 200 }))
    // 매 요청마다 새 Response 본문을 제공한다.
    fetch.mockImplementation(async () => new Response(JSON.stringify(rawEffectiveness()), { status: 200 }))
    vi.stubGlobal('fetch', fetch)
    const api = await apiFor('saveCapaEffectiveness,approveCapaEffectiveness'), signal = new AbortController().signal
    await api.saveCapaEffectiveness(29, { evidence_summary: '', review_opinion: null, overall_judgment: '효과적' }, { signal })
    await api.approveCapaEffectiveness(29, { signal })
    expect(fetch.mock.calls.map(([url, req]) => [url, req.method, req.body])).toEqual([
      ['/api/v1/capa/29/effectiveness', 'PATCH', JSON.stringify({ evidence_summary: '', review_opinion: null, overall_judgment: '효과적' })],
      ['/api/v1/capa/29/effectiveness/approve', 'POST', undefined],
    ])
    expect(fetch.mock.calls[1][1].headers).not.toHaveProperty('Content-Type')
    expect(fetch.mock.calls.every(([, req]) => req.credentials === 'include' && req.signal instanceof AbortSignal)).toBe(true)
  })
  it.each([{ metrics: [] }, { can_approve: true }, { overall_judgment: '' }, { overall_judgment: '정상' }, { review_opinion: 0 }])('저장 대상 아닌 필드·잘못된 판정 %j는 전송하지 않는다', async patch => {
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch)
    const api = await apiFor('saveCapaEffectiveness')
    await expect(api.saveCapaEffectiveness(29, patch)).rejects.toThrow('필드')
    expect(fetch).not.toHaveBeenCalled()
  })
  it.each(['', 'all', 'capaEffectiveness,capaActions,capaAction,capaReport,approveCapaReport,completionReport'])('모드 %s는 평가 쓰기를 임의 활성화하거나 mock 성공으로 대체하지 않는다', async mode => {
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch)
    const api = await apiFor(mode)
    await expect(api.saveCapaEffectiveness(29, { review_opinion: '의견' })).rejects.toThrow('실제 서버 연결')
    await expect(api.approveCapaEffectiveness(29)).rejects.toThrow('실제 서버 연결')
    expect(fetch).not.toHaveBeenCalled()
  })
  it.each([401, 403, 409, 422, 500])('실제 HTTP %s의 code·missing_fields를 그대로 전달한다', async status => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => new Response(JSON.stringify({ detail: '서버 오류', code: 'capa_running', missing_fields: ['review_opinion'] }), { status })))
    const api = await apiFor('saveCapaEffectiveness,approveCapaEffectiveness')
    await expect(api.saveCapaEffectiveness(29, { review_opinion: '' })).rejects.toMatchObject({ status, code: 'capa_running', missingFields: ['review_opinion'] })
    await expect(api.approveCapaEffectiveness(29)).rejects.toMatchObject({ status, code: 'capa_running', missingFields: ['review_opinion'] })
  })
})
