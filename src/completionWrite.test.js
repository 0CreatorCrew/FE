import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { rawCompletion, completion, closedCompletion, COMPLETION_STAMP } from '../tools/fixtures/completionWrite'
import { completionWriteState, completionSnapshot, completionPatch, completionDirty, acceptCompletion, completionCanEdit,
  completionClosed, completionApprovalReason, completionDraftReport, completionRowField, completionInputRecord, restoreCompletionInput } from './completionWriteData'
import { createCompletionWriteActions } from './completionWriteActions'
import { completionReportPresentation, completionReportRaw } from './completionReportPresentation'
import { reportFieldPolicy, canEditReportField, policyRowReview, fieldReviewScope } from './reportFieldPolicy'
import { ROLE } from './role'
import { createEvaluationInputStore } from './capaEvaluationInput'
import { createBusinessStorage } from './businessStorage'

const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { promise, resolve, reject } }
const flush = async () => { for (let i = 0; i < 15; i++) await Promise.resolve() }
function setup(input = completion(), hooks = {}) {
  let server = input
  const state = completionWriteState(), callbacks = { notify: vi.fn(), onCompleted: vi.fn(), ...hooks }
  acceptCompletion(state, input, completionSnapshot(state))
  const transport = { get: vi.fn(async () => server), save: vi.fn(async (_, patch) => {
    const raw = structuredClone(server); Object.assign(raw.sections.qa_review, patch)
    raw.sections.qa_review.qa_review_comment ||= null
    raw.missing_fields = Object.entries(raw.sections.qa_review).filter(([key, value]) => ['final_disposition', 'qa_review_comment'].includes(key) && !value?.trim()).map(([key]) => key)
    server = completion(raw); return server
  }), approve: vi.fn(async () => {
    const raw = structuredClone(closedCompletion()); Object.assign(raw.sections.qa_review, state.baseline)
    server = completion(raw); return server
  }) }
  const actions = createCompletionWriteActions(state, 29, transport, callbacks)
  return { state, actions, transport, callbacks }
}
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetModules() })

describe('완료보고서 두 QA 필드·편집기 경계', () => {
  it('서버 누락 처분은 null로 유지하고 표시·저장·승인에 임의 기본값을 만들지 않는다', async () => {
    const raw = rawCompletion(); raw.sections.qa_review.final_disposition = null
    const { state, actions, transport } = setup(completion(raw))
    expect(state.values.final_disposition).toBeNull()
    expect(completionPatch(state)).toEqual({})
    expect(completionDraftReport(state).sections[4].rows[0].v).toBe('')
    expect(await actions.save()).toBe(true); expect(transport.save).not.toHaveBeenCalled()
    expect(await actions.complete()).toBe(false); expect(transport.approve).not.toHaveBeenCalled()
    actions.edit('qa_review_comment', '의견만 변경'); await actions.save()
    expect(transport.save.mock.calls[0][1]).toEqual({ qa_review_comment: '의견만 변경' })
  })
  it.each(['출하 승인', '폐기', '재가공'])('허용 처분 %s과 변경 의견만 PATCH하고 계산값은 포함하지 않는다', async disposition => {
    const { state, actions, transport } = setup()
    actions.edit('final_disposition', disposition); actions.edit('qa_review_comment', '변경 의견')
    expect(await actions.save()).toBe(true)
    expect(transport.save.mock.calls[0][1]).toEqual({ ...(disposition === '재가공' ? {} : { final_disposition: disposition }), qa_review_comment: '변경 의견' })
    expect(completionDirty(state)).toEqual([])
  })
  it('빈 검토 의견은 문자열로 저장하고 서버의 null 표시를 반영하며 승인하지 않는다', async () => {
    const { state, actions, transport } = setup()
    actions.edit('qa_review_comment', '')
    expect(await actions.save()).toBe(true)
    expect(transport.save.mock.calls[0][1]).toEqual({ qa_review_comment: '' })
    expect(state.values.qa_review_comment).toBeNull(); expect(completionDirty(state)).toEqual([])
    expect(await actions.complete()).toBe(false); expect(transport.approve).not.toHaveBeenCalled()
  })
  it('실제 완료보고서의 편집기·미리보기·Raw에는 처분을 5절에 한 번만 표시하고 1~4절은 잠근다', () => {
    const report = completion().report, presentation = completionReportPresentation(report)
    expect(presentation[3].rows.some(r => r.k === '최종 처분 상태')).toBe(false)
    expect(presentation[4].rows.map(r => r.k)).toEqual(['최종 처분 상태', 'QA 검토 의견 및 종결 승인'])
    const policy = reportFieldPolicy(report, ROLE.QUALITY, 'completion'), scope = fieldReviewScope(report, ROLE.QUALITY, 'completion')
    const editable = report.sections.flatMap(s => s.rows.filter(r => canEditReportField(ROLE.QUALITY, 'completion', false, policyRowReview(r, s.no, policy, scope))).map(r => [s.no, r.k]))
    expect(editable).toEqual([[5, '최종 처분 상태'], [5, 'QA 최종 검토 의견']])
    expect([...policy.cells]).toEqual([])
    expect(reportFieldPolicy(report, ROLE.PROCESS, 'completion').rows.size).toBe(0)
    expect(completionReportRaw(presentation, '완료 보고서').filter(line => line.startsWith('| 최종 처분 상태 |'))).toHaveLength(1)
    expect(completionRowField(4, '최종 처분 상태')).toBeUndefined()
    expect(completionRowField(5, 'QA 승인자')).toBeUndefined()
  })
  it('기존 Raw는 읽기 전용 줄 표시이며 미리보기·잠금은 같은 읽기 전용 표를 사용한다', () => {
    const editor = readFileSync(new URL('./components/ReportEditor.vue', import.meta.url), 'utf8')
    const raw = editor.split('<div v-else-if="mode === \'raw\'"')[1].split('<div v-else class="redit-doc">')[0]
    expect(raw).toContain('{{ line }}'); expect(raw).not.toMatch(/textarea|contenteditable|v-model|@input/)
    expect(editor).toContain('<ReportReadOnlyTable v-if="mode === \'preview\' || editingLocked"')
  })
})

describe('저장·승인 순서와 응답 경합', () => {
  it('미변경이면 PATCH 없이 승인하고 승인 뒤 GET 종결·권한을 확인한 후 기존 복귀를 실행한다', async () => {
    const origin = { query: { code: '0013', batch: '851' }, state: { qaIncidentOrigin: { incidentId: 29, path: '/qa/reports' } } }
    const { state, actions, transport, callbacks } = setup(completion(), { context: () => origin })
    expect(await actions.complete()).toBe(true)
    expect(transport.save).not.toHaveBeenCalled()
    expect(transport.approve.mock.invocationCallOrder[0]).toBeLessThan(transport.get.mock.invocationCallOrder[0])
    expect(completionClosed(state.server)).toBe(true); expect(completionCanEdit(state)).toBe(false)
    expect(callbacks.onCompleted).toHaveBeenCalledWith(expect.objectContaining({ origin, newlyApproved: true }))
  })
  it('변경 PATCH 성공과 현재 입력 일치를 확인한 뒤에만 승인한다', async () => {
    const { actions, transport } = setup()
    actions.edit('final_disposition', '폐기'); actions.edit('qa_review_comment', '최종 의견')
    expect(await actions.complete()).toBe(true)
    expect(transport.save.mock.invocationCallOrder[0]).toBeLessThan(transport.approve.mock.invocationCallOrder[0])
    expect(transport.save.mock.calls[0][1]).toEqual({ final_disposition: '폐기', qa_review_comment: '최종 의견' })
  })
  it('저장 중 추가 입력은 PATCH 응답으로 덮거나 저장 완료로 표시하지 않는다', async () => {
    const { state, actions, transport, callbacks } = setup(), wait = deferred()
    actions.edit('qa_review_comment', '요청 의견'); transport.save.mockReturnValueOnce(wait.promise)
    const saving = actions.save()
    expect(actions.edit('qa_review_comment', '새 의견')).toBe(true); actions.edit('final_disposition', '폐기')
    const raw = rawCompletion(); raw.sections.qa_review.qa_review_comment = '요청 의견'
    wait.resolve(completion(raw)); expect(await saving).toBe(true)
    expect(state.values).toEqual({ final_disposition: '폐기', qa_review_comment: '새 의견' })
    expect(completionDirty(state)).toHaveLength(2); expect(state.error).toContain('아직 저장되지')
    expect(callbacks.notify).not.toHaveBeenCalled()
  })
  it.each(['새 값', '되돌린 값'])('승인 선행 PATCH 중 %s 입력도 편집 세대로 감지하여 승인하지 않는다', async kind => {
    const { state, actions, transport } = setup(), wait = deferred()
    actions.edit('qa_review_comment', 'A'); transport.save.mockReturnValueOnce(wait.promise)
    const task = actions.complete()
    actions.edit('qa_review_comment', 'B'); if (kind === '되돌린 값') actions.edit('qa_review_comment', 'A')
    const raw = rawCompletion(); raw.sections.qa_review.qa_review_comment = 'A'
    wait.resolve(completion(raw)); expect(await task).toBe(false)
    expect(state.error).toContain('입력이 변경'); expect(transport.approve).not.toHaveBeenCalled()
  })
  it('저장 실패는 입력·현재 화면을 유지하고 승인하지 않는다', async () => {
    const { state, actions, transport, callbacks } = setup()
    actions.edit('qa_review_comment', '보존 의견'); transport.save.mockRejectedValue(new Error('저장 실패'))
    expect(await actions.complete()).toBe(false); expect(state.values.qa_review_comment).toBe('보존 의견')
    expect(transport.approve).not.toHaveBeenCalled(); expect(callbacks.onCompleted).not.toHaveBeenCalled()
  })
  it('dirty QA 입력은 보존하면서 재조회된 1~4절 서버 자료는 갱신한다', async () => {
    const { state, actions, transport } = setup()
    actions.edit('qa_review_comment', '로컬 의견')
    const raw = rawCompletion(); raw.sections.yield_detail.occurrence_detail = '서버 갱신 내용'
    raw.sections.qa_review.final_disposition = '출하 승인'; transport.get.mockResolvedValue(completion(raw))
    await actions.read()
    const report = completionDraftReport(state)
    expect(report.sections[1].rows.find(r => r.k === '발생 내용 상세').v).toBe('서버 갱신 내용')
    expect(report.sections[4].rows.map(r => r.v)).toEqual(['출하 승인', '로컬 의견'])
  })
  it('PATCH 이전에 시작된 늦은 GET은 전체를 버리고 새 저장 baseline을 되돌리지 않는다', async () => {
    const { state, actions, transport } = setup(), old = deferred()
    transport.get.mockReturnValueOnce(old.promise); const reading = actions.read()
    actions.edit('qa_review_comment', '저장한 의견'); await actions.save()
    old.resolve(completion()); await reading
    expect(state.baseline.qa_review_comment).toBe('저장한 의견'); expect(completionDirty(state)).toEqual([])
  })
  it.each(['save', 'complete'])('%s 중에는 다른 저장·승인을 실행하지 않는다', async method => {
    const { actions, transport } = setup(), wait = deferred()
    if (method === 'save') { actions.edit('qa_review_comment', '의견'); transport.save.mockReturnValueOnce(wait.promise) }
    else transport.approve.mockReturnValueOnce(wait.promise)
    const task = actions[method](); await flush()
    expect(await actions.save()).toBe(false); expect(await actions.complete()).toBe(false)
    if (method === 'complete') expect(actions.edit('qa_review_comment', '잠긴 입력')).toBe(false)
    wait.resolve(method === 'save' ? completion() : closedCompletion()); await task
  })
})

describe('권한·오류·불명확한 승인·종결', () => {
  it.each([
    ['다른 담당자/공정', { can_edit: false, can_approve: false }, '담당 QA'],
    ['선행 CAPA 승인 전', { can_edit: true, can_approve: false }, '선행 최종 CAPA'],
    ['다른 상태', { status: 'CAPA 진행 중', can_edit: false, can_approve: false }, '사건 상태'],
  ])('%s 권한을 열거나 승인하지 않는다', async (_, overrides, message) => {
    const { state, actions, transport } = setup(completion(rawCompletion(overrides)))
    expect(completionApprovalReason(state)).toContain(message)
    expect(await actions.complete()).toBe(false); expect(transport.approve).not.toHaveBeenCalled()
  })
  it('편집과 승인 권한을 분리하고 can_edit=false·dirty 없음이면 PATCH 없이 승인한다', async () => {
    const { actions, transport } = setup(completion(rawCompletion({ can_edit: false, can_approve: true })))
    expect(actions.edit('qa_review_comment', '불가')).toBe(false)
    expect(await actions.complete()).toBe(true); expect(transport.save).not.toHaveBeenCalled()
  })
  it('편집 권한을 잃어도 남은 입력을 버리거나 승인하지 않는다', async () => {
    const { state, actions, transport } = setup()
    actions.edit('qa_review_comment', '보존 입력')
    transport.get.mockResolvedValue(completion(rawCompletion({ can_edit: false }))); await actions.read()
    expect(await actions.save()).toBe(false); expect(await actions.complete()).toBe(false)
    expect(state.values.qa_review_comment).toBe('보존 입력'); expect(transport.approve).not.toHaveBeenCalled()
  })
  it('필수값 수정 후 PATCH 응답의 missing_fields가 해소되면 승인한다', async () => {
    const raw = rawCompletion({ missing_fields: ['final_disposition', 'qa_review_comment'] })
    Object.assign(raw.sections.qa_review, { final_disposition: null, qa_review_comment: null })
    const { actions } = setup(completion(raw)); actions.edit('final_disposition', '폐기'); actions.edit('qa_review_comment', '채운 의견')
    expect(await actions.complete()).toBe(true)
  })
  it('서버 필수값 누락이 남으면 승인 POST를 보내지 않는다', async () => {
    const { state, actions, transport } = setup(completion(rawCompletion({ missing_fields: ['qa_review_comment'] })))
    expect(await actions.complete()).toBe(false); expect(state.error).toContain('QA 최종 검토 의견'); expect(transport.approve).not.toHaveBeenCalled()
  })
  it('409 capa_report_pending은 선행 승인 필요로 표시하며 다른 API를 호출하지 않는다', async () => {
    const { state, actions, transport, callbacks } = setup()
    transport.approve.mockRejectedValue(Object.assign(new Error('서버 거절'), { status: 409, code: 'capa_report_pending' }))
    expect(await actions.complete()).toBe(false); expect(state.error).toContain('선행 최종 CAPA 보고서 승인')
    expect(transport.get).toHaveBeenCalledTimes(1); expect(callbacks.onCompleted).not.toHaveBeenCalled()
  })
  it('422 missing_fields는 필드명으로 표시하고 입력을 보존한다', async () => {
    const { state, actions, transport } = setup()
    transport.approve.mockRejectedValue(Object.assign(new Error('필수값 누락'), { status: 422, missingFields: ['final_disposition', 'qa_review_comment'] }))
    expect(await actions.complete()).toBe(false); expect(state.error).toContain('최종 처분 상태, QA 최종 검토 의견')
    expect(state.values.qa_review_comment).toBe('서버 QA 의견')
  })
  it.each([401, 403, 404])('HTTP %s를 mock 성공으로 바꾸지 않는다', async status => {
    const { state, actions, transport } = setup()
    transport.approve.mockRejectedValue(Object.assign(new Error('서버 오류'), { status }))
    expect(await actions.complete()).toBe(false); expect(state.error).toBe('서버 오류')
    expect(state.server.status).toBe('완료보고서 작성 중')
  })
  it.each([0, 408, 409, 500])('승인 오류 %s 뒤 GET 종결 기록을 확인해도 이번 신규 성공으로 단정하지 않는다', async status => {
    const { state, actions, transport, callbacks } = setup()
    transport.approve.mockRejectedValue(Object.assign(new Error('불명확'), { status })); transport.get.mockResolvedValue(closedCompletion())
    expect(await actions.complete()).toBe(true); expect(completionClosed(state.server)).toBe(true)
    expect(callbacks.onCompleted).toHaveBeenCalledWith(expect.objectContaining({ newlyApproved: false }))
    expect(transport.approve).toHaveBeenCalledTimes(1)
  })
  it.each(['성공 응답', '전송 불명확'])('%s 뒤 GET 실패는 입력을 폐기하지 않고 다음 시도에 GET만 한다', async kind => {
    const { state, actions, transport } = setup()
    if (kind === '전송 불명확') transport.approve.mockRejectedValue(Object.assign(new Error('끊김'), { status: 0 }))
    transport.get.mockRejectedValueOnce(new Error('GET 실패')).mockResolvedValue(closedCompletion())
    expect(await actions.complete()).toBe(false); expect(state.needsApprovalCheck).toBe(true); expect(state.error).toContain('조회만')
    expect(await actions.complete()).toBe(true); expect(transport.approve).toHaveBeenCalledTimes(1)
  })
  it('성공 응답 뒤 GET이 아직 미종결이면 승인 응답을 보존하고 재POST하지 않는다', async () => {
    const { state, actions, transport } = setup(); transport.get.mockResolvedValue(completion())
    expect(await actions.complete()).toBe(false); expect(state.receipt).toBe(COMPLETION_STAMP)
    expect(await actions.complete()).toBe(false); expect(transport.approve).toHaveBeenCalledTimes(1)
  })
  it('종결 후 복귀 실패도 다음 시도에 GET만 하며 서버 읽기 전용 상태를 유지한다', async () => {
    const { state, actions, transport, callbacks } = setup(); callbacks.onCompleted.mockRejectedValueOnce(new Error('복귀 실패'))
    expect(await actions.complete()).toBe(false); expect(state.error).toContain('종결 승인 응답은 받았습니다')
    expect(completionCanEdit(state)).toBe(false); expect(await actions.complete()).toBe(true)
    expect(transport.approve).toHaveBeenCalledTimes(1)
  })
  it('이미 종결한 사건을 단순 열람할 때 저장·승인·복귀·성공 알림을 실행하지 않는다', async () => {
    const { actions, transport, callbacks } = setup(closedCompletion())
    await actions.read(); expect(await actions.save()).toBe(false); expect(await actions.complete()).toBe(false)
    expect(transport.approve).not.toHaveBeenCalled(); expect(callbacks.onCompleted).not.toHaveBeenCalled(); expect(callbacks.notify).not.toHaveBeenCalled()
  })
  it.each(['save', 'approve'])('계정/사건/이탈 후 늦은 %s 응답은 취소하고 상태·입력·복귀·toast에 반영하지 않는다', async method => {
    let current = true
    const { state, actions, transport, callbacks } = setup(completion(), { isCurrent: () => current }), wait = deferred()
    if (method === 'save') actions.edit('qa_review_comment', '보존 입력')
    transport[method].mockReturnValueOnce(wait.promise)
    const task = method === 'save' ? actions.save() : actions.complete(); await flush()
    const signal = transport[method].mock.calls[0].at(-1).signal
    current = false; actions.dispose(); wait.resolve(closedCompletion()); expect(await task).toBe(false)
    expect(signal.aborted).toBe(true); expect(state.server.status).toBe('완료보고서 작성 중')
    expect(callbacks.onCompleted).not.toHaveBeenCalled(); expect(callbacks.notify).not.toHaveBeenCalled()
  })
  it.each(['completion_no', 'product_code', 'batch_no', 'capa_no', 'rca_no'])('다른 사건 문서 식별자 %s를 혼합하지 않는다', async field => {
    const { actions, transport, callbacks } = setup(), wrong = closedCompletion()
    if (field === 'completion_no') wrong.completion_no = 'other'
    else if (field === 'capa_no') wrong.sections.actions.capa_no = 'other'
    else if (field === 'rca_no') wrong.sections.causes.rca_no = 'other'
    else wrong.sections.basic[field] = 'other'
    transport.get.mockResolvedValue(wrong)
    expect(await actions.complete()).toBe(false); expect(callbacks.onCompleted).not.toHaveBeenCalled()
  })
  it('사용자·사건별 입력만 복원하고 기존 평가/mock 자료를 옮기거나 업로드하지 않는다', () => {
    const items = new Map([['yield-user:8:yield-capa-evaluation-input:29', '기존 평가 보존']])
    const storage = { getItem: k => items.get(k) ?? null, setItem: (k, v) => items.set(k, v), removeItem: k => items.delete(k) }
    const forUser = owner => createEvaluationInputStore(createBusinessStorage(storage, true, owner), 'yield-completion-input:')
    const { state, actions } = setup(); actions.edit('qa_review_comment', '사용자 8 입력')
    forUser(8).keep(29, completionInputRecord(state))
    expect(forUser(9).get(29)).toBeNull(); expect(forUser(8).get(31)).toBeNull()
    const restored = completionWriteState(); restoreCompletionInput(restored, forUser(8).get(29))
    acceptCompletion(restored, completion(), completionSnapshot(restored)); expect(restored.values.qa_review_comment).toBe('사용자 8 입력')
    expect(items.get('yield-user:8:yield-capa-evaluation-input:29')).toBe('기존 평가 보존')
  })
})

describe('실제 요청 계층 계약 — fetch는 모두 테스트 대역', () => {
  async function apiFor(mode = 'saveCompletionReport,approveCompletionReport') {
    vi.stubEnv('VITE_API_REAL', mode); vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() })
    const api = (await import('./api')).api
    ;(await import('./role')).role.login('quality')
    return api
  }
  it('incident_id URL과 두 필드 PATCH·본문 없는 승인 POST만 전송한다', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(rawCompletion()), { status: 200 })); vi.stubGlobal('fetch', fetch)
    const api = await apiFor(), signal = new AbortController().signal
    await api.saveCompletionReport(29, { final_disposition: '폐기', qa_review_comment: '' }, { signal }); await api.approveCompletionReport(29, { signal })
    expect(fetch.mock.calls.map(([url, r]) => [url, r.method, r.body])).toEqual([
      ['/api/v1/completion/29', 'PATCH', JSON.stringify({ final_disposition: '폐기', qa_review_comment: '' })], ['/api/v1/completion/29/approve', 'POST', undefined],
    ])
    expect(fetch.mock.calls[1][1].headers).not.toHaveProperty('Content-Type')
    expect(fetch.mock.calls.every(([, r]) => r.credentials === 'include' && r.signal instanceof AbortSignal)).toBe(true)
  })
  it.each([{ final_disposition: null }, { qa_review_comment: null }, { final_disposition: '' }, { final_disposition: '보류' }, { qa_review_comment: 1 }, { sections: {} }, { status: '완료' }, { can_approve: true }])('허용되지 않는 payload %j는 HTTP 전송 전에 막는다', async patch => {
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch); const api = await apiFor()
    await expect(api.saveCompletionReport(29, patch)).rejects.toThrow('완료보고서'); expect(fetch).not.toHaveBeenCalled()
  })
  it.each(['', 'all', 'capaEffectiveness,capaActions,capaAction,capaReport,approveCapaReport,completionReport,saveCapaEffectiveness,approveCapaEffectiveness'])('모드 %s에서는 완료보고서 쓰기를 임의 활성화하지 않는다', async mode => {
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch); const api = await apiFor(mode)
    await expect(api.saveCompletionReport(29, { qa_review_comment: '의견' })).rejects.toThrow('실제 서버 연결')
    await expect(api.approveCompletionReport(29)).rejects.toThrow('실제 서버 연결'); expect(fetch).not.toHaveBeenCalled()
  })
  it.each([401, 403, 409, 422, 500])('실제 HTTP %s의 code와 missing_fields를 보존한다', async status => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ detail: '거절', code: 'capa_report_pending', missing_fields: ['qa_review_comment'] }), { status })))
    const api = await apiFor()
    await expect(api.approveCompletionReport(29)).rejects.toMatchObject({ status, code: 'capa_report_pending', missingFields: ['qa_review_comment'] })
  })
})


it('통합된 KST 표시는 두 QA 입력·baseline·PATCH 원본을 바꾸지 않는다', () => {
  const raw = rawCompletion(), stamp = '2020-08-26T08:12:59.999Z'
  Object.assign(raw.sections.basic, { occurred_from: '2020-08-26T10:08:00+09:00', occurred_to: stamp, reported_at: stamp })
  raw.sections.qa_review.qa_review_comment = '원문 시각 ' + stamp
  const before = structuredClone(raw), { state, actions } = setup(completion(raw))
  const shown = completionReportPresentation(completionDraftReport(state))
  expect(shown[0].rows.find(row => row.k === '발생 일시').v).toBe('2020-08-26 10:08 ~ 2020-08-26 17:12')
  expect(shown[4].rows.map(row => row.k)).toEqual(['최종 처분 상태', 'QA 검토 의견 및 종결 승인'])
  expect(state.baseline.qa_review_comment).toBe('원문 시각 ' + stamp)
  actions.edit('qa_review_comment', '검토 ' + stamp)
  expect(completionPatch(state)).toEqual({ qa_review_comment: '검토 ' + stamp })
  expect(raw).toEqual(before)
})
