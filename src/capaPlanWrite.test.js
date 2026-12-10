import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { rawPlan, planData, approvedPlan, PLAN_DATE } from '../tools/fixtures/capaPlanWrite'
import { planKey, PLAN_ACTION_FIELDS, requirePlanPatch } from './capaPlanFields'
import { planWriteState, planSnapshot, planDirty, planPatch, acceptPlan, planCanEdit, planApproved, planApprovalReason, planInputRecord, restorePlanInput } from './capaPlanWriteData'
import { createPlanWriteActions } from './capaPlanWriteActions'
import { planDraftReport } from './capaPlanPresentation'
import { capaReportLayout, capaReportRaw } from './capaReportLayout'
import { reportFieldPolicy, canEditReportField, policyRowReview } from './reportFieldPolicy'
import { ROLE } from './role'
const first = 'CA-R4-01', other = 'CA-R7-01', field = (id = first, f = 'action_desc') => planKey(id, f)
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { promise, resolve, reject } }
const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve() }
function setup(input = planData(), options = {}) {
  let server = input
  const state = planWriteState(), hooks = { notify: vi.fn(), onCompleted: vi.fn(), ...options }
  acceptPlan(state, server, planSnapshot(state))
  const transport = { get: vi.fn(async () => server), save: vi.fn(async (_, patch) => {
    const raw = structuredClone(server), p = raw.sections.plan
    if (Object.hasOwn(patch, 'plan_version')) p.plan_version = patch.plan_version
    for (const update of patch.actions ?? []) { const target = p.actions.find(a => a.action_id === update.action_id); for (const [k, v] of Object.entries(update)) if (k === 'assignee_id') target.assignee = { person_id: v, person_name: '서버 새 담당자' }; else if (k !== 'action_id') target[k] = v }
    raw.missing_fields = []; server = planData(raw); return server
  }), approve: vi.fn(async () => {
    const raw = structuredClone(server), approved = approvedPlan()
    Object.assign(raw, { status: approved.status, status_label: approved.status_label, can_edit: false, can_approve: false })
    Object.assign(raw.sections.plan, { approved_date: PLAN_DATE, approver: approved.sections.plan.approver })
    server = planData(raw); return server
  }) }
  return { state, transport, hooks, setServer: data => { server = data }, actions: createPlanWriteActions(state, 29, transport, hooks) }
}
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules() })

describe('CAPA 계획 필드·조치·표시 경계', () => {
  it('실제 여러 원인·조치 중 변경한 action_id/필드만 저장하고 나머지 자료·버전은 유지한다', async () => {
    const { state, actions, transport } = setup(), before = structuredClone(state.server.sections)
    actions.edit(field(), '새 조치'); actions.edit(field(other, 'department'), '제조팀')
    expect(planPatch(state)).toEqual({ actions: [{ action_id: first, action_desc: '새 조치' }, { action_id: other, department: '제조팀' }] })
    expect(await actions.save()).toBe(true)
    expect(transport.save.mock.calls[0][0]).toBe(29)
    expect(transport.save.mock.calls[0][1]).not.toHaveProperty('plan_version')
    expect(state.server.sections.plan.plan_version).toBe('revA')
    expect(state.server.sections.plan.actions[1]).toEqual(before.plan.actions[1])
    expect(state.server.sections.tracking).toEqual(before.tracking); expect(state.server.sections.effectiveness).toEqual(before.effectiveness)
  })
  it('계획 버전은 명시한 문자열만 저장하고 자동 생성·증가시키지 않는다', async () => {
    const { state, actions, transport } = setup(); actions.edit('plan_version', '사용자판')
    expect(await actions.save()).toBe(true); expect(transport.save.mock.calls[0][1]).toEqual({ plan_version: '사용자판' })
    expect(state.anchorVersion).toBe('사용자판')
  })
  it('담당자 ID·완료기한은 실제 조치별로 저장하고 서버 이름을 다시 표시한다', async () => {
    const { state, actions, transport } = setup()
    actions.edit(field(other, 'assignee_id'), '12'); actions.edit(field(other, 'due_date'), '2026-12-31')
    expect(await actions.save()).toBe(true)
    expect(transport.save.mock.calls[0][1]).toEqual({ actions: [{ action_id: other, due_date: '2026-12-31', assignee_id: 12 }] })
    expect(state.server.sections.plan.actions[2].assignee).toEqual({ person_id: 12, person_name: '서버 새 담당자' })
  })
  it('서버 null·빈 조치 목록을 임의 채우거나 mock R1을 추가하지 않는다', async () => {
    const raw = rawPlan(); raw.sections.plan.actions = []; raw.sections.plan.plan_version = null
    const { state, actions, transport } = setup(planData(raw)), report = planDraftReport(state)
    expect(state.values).toEqual({ plan_version: null }); expect(planDirty(state)).toEqual([])
    expect(report.sections[0].rows.filter(r => r.planKey)).toHaveLength(1)
    expect(JSON.stringify(report)).not.toContain('R1')
    expect(await actions.complete()).toBe(false); expect(transport.approve).not.toHaveBeenCalled()
  })
  it('편집기는 허용된 계획 필드만 열고 실행 추적·평가 요약·계산·승인 기록·원인은 잠근다', () => {
    const { state } = setup(), report = planDraftReport(state), policy = reportFieldPolicy(report, ROLE.QUALITY, 'capa')
    const editable = report.sections.flatMap(s => s.rows.filter(r => canEditReportField(ROLE.QUALITY, 'capa', false, policyRowReview(r, s.no, policy))).map(r => r.planKey))
    expect(editable).toHaveLength(1 + 3 * PLAN_ACTION_FIELDS.length)
    expect(new Set(editable)).toEqual(new Set(Object.keys(state.values)))
    expect(policy.cells.size).toBe(0)
    const layout = capaReportLayout(report)
    expect(layout.flatMap(s => s.items)).toHaveLength(27)
    expect(layout[2].items.find(i => i.label === '평가 지표 / 방법').entries).toHaveLength(3)
    expect(capaReportRaw(report).join('\n')).toContain(other)
    expect(report.sections[1]).toEqual(state.server.report.sections[1])
    expect(reportFieldPolicy(report, ROLE.PROCESS, 'capa').rows.size).toBe(0)
  })
  it('Raw는 기존 줄 표시이며 입력·전체 문서 바인딩을 제공하지 않는다', () => {
    const editor = readFileSync(new URL('./components/ReportEditor.vue', import.meta.url), 'utf8')
    const raw = editor.split('<div v-else-if="mode === \'raw\'"')[1].split('<div v-else class="redit-doc">')[0]
    expect(raw).not.toMatch(/textarea|contenteditable|v-model|@input/); expect(raw).toContain('{{ line }}')
  })
  it.each([
    { plan_version: null }, { plan_version: '' }, { plan_version: '  ' }, { plan_version: '12345678901' },
    { actions: [{ action_id: first, action_desc: null }] }, { actions: [{ action_id: first, risk_desc: ' ' }] },
    { actions: [{ action_id: first, assignee_id: 0 }] }, { actions: [{ action_id: first, assignee_id: '8' }] },
    { actions: [{ action_id: first, due_date: '2026-02-30' }] }, { actions: [{ action_id: first, department: '팀'.repeat(51) }] },
    { status: 'CAPA 진행 중' }, { actions: [{ action_id: first, actual_done_date: '2026-12-10' }] },
    { actions: [{ action_id: first, overall_judgment: '효과적' }] }, { actions: [{ action_id: first, action_type: '예방조치' }] },
    { actions: [{ action_id: first }, { action_id: first }] }, { actions: null }, { actions: Array(41).fill({ action_id: first }) },
  ])('허용되지 않는 값·필드 %j는 전송 전에 거부한다', body => { expect(() => requirePlanPatch(body)).toThrow() })
  it('생략된 action 필드는 지우지 않으며 식별자만 있는 조치도 계약상 허용한다', () => {
    expect(requirePlanPatch({ actions: [{ action_id: other, scope: '범위' }] })).toEqual({ actions: [{ action_id: other, scope: '범위' }] })
    expect(requirePlanPatch({ actions: [{ action_id: other }] })).toEqual({ actions: [{ action_id: other }] })
  })
})

describe('쓰기 직전 대조·저장·승인·입력 경합', () => {
  it('미변경 저장은 요청이 없고 승인에는 GET 대조·본문 없는 계획 승인·GET만 실행한다', async () => {
    const { state, actions, transport, hooks } = setup()
    expect(await actions.save()).toBe(true); expect(transport.get).not.toHaveBeenCalled()
    expect(await actions.complete()).toBe(true); expect(transport.save).not.toHaveBeenCalled(); expect(transport.get).toHaveBeenCalledTimes(2)
    expect(planApproved(state.server)).toBe(true); expect(planCanEdit(state)).toBe(false)
    expect(state.server.sections.tracking.done_count).toBe(0)
    expect(state.server.sections.tracking.actions.every(a => a.status === '미착수' && a.actual_done_date === null)).toBe(true)
    expect(hooks.onCompleted).toHaveBeenCalledWith(expect.objectContaining({ newlyApproved: true }))
  })
  it('필요한 GET 대조·PATCH 성공·현재 입력 일치 후에만 계획 승인하고 최종 승인을 보내지 않는다', async () => {
    const { actions, transport } = setup(); actions.edit(field(), '변경 의견')
    expect(await actions.complete()).toBe(true)
    expect(transport.get.mock.invocationCallOrder[0]).toBeLessThan(transport.save.mock.invocationCallOrder[0])
    expect(transport.save.mock.invocationCallOrder[0]).toBeLessThan(transport.approve.mock.invocationCallOrder[0])
    expect(transport.approve.mock.calls).toHaveLength(1)
  })
  it.each(['GET 중', 'PATCH 중'])('%s 추가 입력은 스냅샷으로 저장하고 새 입력·다른 조치 입력을 보존한다', async step => {
    const { state, actions, transport, hooks } = setup(), wait = deferred()
    actions.edit(field(), '요청 값')
    if (step === 'GET 중') transport.get.mockReturnValueOnce(wait.promise); else transport.save.mockReturnValueOnce(wait.promise)
    const task = actions.save(); await flush()
    actions.edit(field(), '나중 값'); actions.edit(field(other), '다른 조치 나중 값')
    const raw = rawPlan(); if (step === 'PATCH 중') raw.sections.plan.actions[0].action_desc = '요청 값'
    wait.resolve(planData(raw)); expect(await task).toBe(true)
    expect(state.values[field()]).toBe('나중 값'); expect(state.values[field(other)]).toBe('다른 조치 나중 값')
    expect(planDirty(state)).toHaveLength(2); expect(hooks.notify).not.toHaveBeenCalled()
    expect(transport.save.mock.calls[0][1]).toEqual({ actions: [{ action_id: first, action_desc: '요청 값' }] })
  })
  it.each(['GET 중', 'PATCH 중', '되돌림'])('승인 선행 %s 편집 세대가 바뀌면 승인을 보내지 않는다', async step => {
    const { state, actions, transport } = setup(), wait = deferred()
    actions.edit(field(), 'A')
    if (step === 'GET 중') transport.get.mockReturnValueOnce(wait.promise); else transport.save.mockReturnValueOnce(wait.promise)
    const task = actions.complete(); await flush()
    actions.edit(field(), 'B'); if (step === '되돌림') actions.edit(field(), 'A')
    const raw = rawPlan(); if (step !== 'GET 중') raw.sections.plan.actions[0].action_desc = 'A'
    wait.resolve(planData(raw)); expect(await task).toBe(false)
    expect(state.error).toContain('입력이 변경'); expect(transport.approve).not.toHaveBeenCalled()
  })
  it('저장 실패는 입력을 유지하고 계획 승인하지 않는다', async () => {
    const { state, actions, transport } = setup(); actions.edit(field(), '보존 값'); transport.save.mockRejectedValue(new Error('저장 실패'))
    expect(await actions.complete()).toBe(false); expect(state.values[field()]).toBe('보존 값'); expect(transport.approve).not.toHaveBeenCalled()
  })
  it('PATCH 응답이 요청값과 다르면 원래 입력을 버리거나 저장 완료·승인으로 처리하지 않는다', async () => {
    const { state, actions, transport, hooks } = setup(); actions.edit(field(), '반드시 보존할 입력')
    transport.save.mockResolvedValue(planData())
    expect(await actions.save()).toBe(false); expect(state.values[field()]).toBe('반드시 보존할 입력')
    expect(state.needsReview).toBe(true); expect(planDirty(state)).toContain(field())
    expect(hooks.notify).not.toHaveBeenCalled(); expect(await actions.complete()).toBe(false); expect(transport.approve).not.toHaveBeenCalled()
  })
  it.each(['버전', '필드'])('서버 %s 충돌은 전송하지 않고 보존·직접 재조회·검토 후 수동 저장을 기다린다', async kind => {
    const { state, actions, transport, setServer } = setup(); actions.edit(field(), '내 입력')
    const raw = rawPlan(); if (kind === '버전') raw.sections.plan.plan_version = 'server2'; else raw.sections.plan.actions[0].action_desc = '다른 서버 입력'
    setServer(planData(raw))
    expect(await actions.save()).toBe(false); expect(state.needsReview).toBe(true); expect(state.values[field()]).toBe('내 입력')
    expect(transport.save).not.toHaveBeenCalled(); expect(transport.approve).not.toHaveBeenCalled()
    expect(await actions.complete()).toBe(false)
    expect(await actions.save()).toBe(true) // 기존 저장 버튼의 명시적 재조회 동작이다.
    expect(transport.save).not.toHaveBeenCalled(); expect(state.needsReview).toBe(false)
    if (kind === '필드') expect(state.error).toContain('다른 서버 입력')
    expect(state.anchorVersion).toBe(raw.sections.plan.plan_version)
    expect(await actions.save()).toBe(true)
    expect(transport.save.mock.calls[0][1]).not.toHaveProperty('plan_version')
  })
  it('변경 없는 승인이라도 화면 이후 버전이 바뀌면 자동 승인하지 않는다', async () => {
    const { state, actions, transport } = setup(), raw = rawPlan(); raw.sections.plan.plan_version = 'server2'; transport.get.mockResolvedValue(planData(raw))
    expect(await actions.complete()).toBe(false); expect(state.needsReview).toBe(true); expect(transport.approve).not.toHaveBeenCalled()
  })
  it('GET은 dirty 조치 입력을 유지하며 다른 조치·추적 서버 자료를 갱신한다', async () => {
    const { state, actions, transport } = setup(), raw = rawPlan(); actions.edit(field(), '내 입력')
    raw.sections.plan.actions[2].scope = '서버 새 범위'; raw.sections.tracking.actions[0].remark = '서버 기록'; transport.get.mockResolvedValue(planData(raw))
    await actions.read(); expect(state.values[field()]).toBe('내 입력'); expect(state.values[field(other, 'scope')]).toBe('서버 새 범위')
    expect(planDraftReport(state).sections[1]).toEqual(state.server.report.sections[1])
  })
  it('재조회 중 없어진 조치의 새 입력도 버리지 않고 알 수 없는 조치를 PATCH하지 않는다', async () => {
    const { state, actions, transport } = setup(), wait = deferred(); transport.get.mockReturnValueOnce(wait.promise)
    const task = actions.read(); actions.edit(field(other), '사라지는 조치 입력')
    const raw = rawPlan(); raw.sections.plan.actions = raw.sections.plan.actions.filter(a => a.action_id !== other)
    wait.resolve(planData(raw)); await task
    expect(state.values[field(other)]).toBe('사라지는 조치 입력'); expect(() => planPatch(state)).toThrow('없어진 조치')
  })
  it('앞 GET이 늦게 도착해도 새로운 요청·저장 baseline을 되돌리지 않는다', async () => {
    const { state, actions, transport } = setup(), wait = deferred(); transport.get.mockReturnValueOnce(wait.promise)
    const old = actions.read().catch(e => e); actions.edit(field(), '저장 값'); await actions.save()
    wait.resolve(planData()); expect((await old).name).toBe('AbortError'); expect(state.baseline[field()]).toBe('저장 값')
  })
  it.each(['save', 'complete'])('%s 중 중복 저장·승인을 막고 POST 전송 이후에는 입력을 잠근다', async method => {
    const { actions, transport } = setup(), wait = deferred()
    if (method === 'save') { actions.edit(field(), '입력'); transport.save.mockReturnValueOnce(wait.promise) } else transport.approve.mockReturnValueOnce(wait.promise)
    const task = actions[method](); await flush()
    expect(await actions.save()).toBe(false); expect(await actions.complete()).toBe(false)
    if (method === 'complete') expect(actions.edit(field(), '잠김')).toBe(false)
    wait.resolve(method === 'save' ? planData() : approvedPlan()); await task
  })
})

describe('권한·실패·불명확한 승인·이탈', () => {
  it.each([
    ['공정/다른 QA', { can_edit: false, can_approve: false }], ['완료 사건', { status: '완료', can_edit: false, can_approve: false }],
    ['조치 수행 중', { status: 'CAPA 진행 중', can_edit: false, can_approve: false }],
  ])('%s의 화면 역할로 계획 권한을 열지 않는다', async (_, overrides) => {
    const { actions, transport } = setup(planData(rawPlan(overrides)))
    expect(actions.edit(field(), '불가')).toBe(false); expect(await actions.complete()).toBe(false); expect(transport.approve).not.toHaveBeenCalled()
  })
  it('can_edit와 can_approve는 분리하고 dirty 없는 승인에는 PATCH하지 않는다', async () => {
    const { actions, transport } = setup(planData(rawPlan({ can_edit: false, can_approve: true })))
    expect(await actions.complete()).toBe(true); expect(transport.save).not.toHaveBeenCalled()
  })
  it('저장 권한 상실은 남은 입력을 보존하고 승인하지 않는다', async () => {
    const { state, actions, transport } = setup(); actions.edit(field(), '보존')
    transport.get.mockResolvedValue(planData(rawPlan({ can_edit: false })))
    expect(await actions.complete()).toBe(false); expect(state.values[field()]).toBe('보존'); expect(transport.approve).not.toHaveBeenCalled()
  })
  it('필수값 누락·서버 missing_fields를 구분해 승인하지 않는다', async () => {
    const { state, actions, transport } = setup(planData(rawPlan({ missing_fields: [`${other}.scope`] })))
    expect(await actions.complete()).toBe(false); expect(state.error).toContain(other + ' 적용 범위'); expect(transport.approve).not.toHaveBeenCalled()
    state.values[field(other, 'scope')] = ''; expect(planApprovalReason(state)).toContain('필수 입력')
  })
  it('409 저장 충돌 뒤 GET만 하고 직접 검토 전에는 덮어쓰지 않는다', async () => {
    const { state, actions, transport } = setup(); actions.edit(field(), '보존'); transport.save.mockRejectedValue(Object.assign(new Error('상태 변경'), { status: 409, code: null }))
    expect(await actions.save()).toBe(false); expect(state.needsReview).toBe(true); expect(state.values[field()]).toBe('보존')
    expect(transport.save).toHaveBeenCalledTimes(1); expect(transport.get).toHaveBeenCalledTimes(2); expect(transport.approve).not.toHaveBeenCalled()
  })
  it.each([401, 403, 404, 422])('승인 HTTP %s를 mock 성공으로 바꾸지 않는다', async status => {
    const { state, actions, transport } = setup(); transport.approve.mockRejectedValue(Object.assign(new Error('서버 거절'), { status, missingFields: status === 422 ? [`${other}.department`] : null }))
    expect(await actions.complete()).toBe(false); expect(state.error).toContain('서버 거절'); expect(state.server.sections.plan.approved_date).toBeNull()
    if (status === 422) expect(state.error).toContain(other + ' 담당 부서')
  })
  it.each([0, 408, 409, 500])('불명확/충돌 %s 뒤 GET 기존 승인 기록을 새 성공으로 단정하지 않는다', async status => {
    const { actions, transport, hooks } = setup(); transport.approve.mockRejectedValue(Object.assign(new Error('불명확'), { status }))
    transport.get.mockResolvedValueOnce(planData()).mockResolvedValue(approvedPlan())
    expect(await actions.complete()).toBe(true); expect(hooks.onCompleted).toHaveBeenCalledWith(expect.objectContaining({ newlyApproved: false }))
    expect(transport.approve).toHaveBeenCalledTimes(1)
  })
  it.each(['응답 성공', '전송 불명확'])('%s 후 재조회 실패는 다음 완료 클릭에서 GET만 한다', async kind => {
    const { state, actions, transport } = setup()
    if (kind === '전송 불명확') transport.approve.mockRejectedValue(Object.assign(new Error('끊김'), { status: 0 }))
    transport.get.mockResolvedValueOnce(planData()).mockRejectedValueOnce(new Error('GET 실패')).mockResolvedValue(approvedPlan())
    expect(await actions.complete()).toBe(false); expect(state.needsApprovalCheck).toBe(true); expect(state.error).toContain('조회만')
    expect(await actions.complete()).toBe(true); expect(transport.approve).toHaveBeenCalledTimes(1)
  })
  it('승인 응답 뒤 GET 기록이 없거나 후속 처리가 실패해도 자동 재승인하지 않는다', async () => {
    const { state, actions, transport, hooks } = setup()
    transport.get.mockResolvedValue(planData()); expect(await actions.complete()).toBe(false); expect(state.receipt).toBe(PLAN_DATE)
    expect(await actions.complete()).toBe(false); expect(transport.approve).toHaveBeenCalledTimes(1)
    transport.get.mockResolvedValue(approvedPlan()); hooks.onCompleted.mockRejectedValueOnce(new Error('이동 실패'))
    expect(await actions.complete()).toBe(false); expect(state.error).toContain('계획 승인 응답은 받았습니다')
    expect(await actions.complete()).toBe(true); expect(transport.approve).toHaveBeenCalledTimes(1)
  })
  it('이미 승인된 계획 단순 재열람은 승인·후속 처리·알림을 실행하지 않는다', async () => {
    const { actions, transport, hooks } = setup(approvedPlan()); await actions.read()
    expect(await actions.complete()).toBe(false); expect(transport.approve).not.toHaveBeenCalled(); expect(hooks.onCompleted).not.toHaveBeenCalled(); expect(hooks.notify).not.toHaveBeenCalled()
  })
  it.each(['save', 'approve'])('계정·사건·이탈 뒤 늦은 %s 응답을 상태·입력·알림에 반영하지 않는다', async method => {
    let current = true
    const { state, actions, transport, hooks } = setup(planData(), { isCurrent: () => current }), wait = deferred()
    if (method === 'save') actions.edit(field(), '보존')
    transport[method].mockReturnValueOnce(wait.promise); const task = method === 'save' ? actions.save() : actions.complete(); await flush()
    const signal = transport[method].mock.calls[0].at(-1).signal
    current = false; actions.dispose(); wait.resolve(approvedPlan()); expect(await task).toBe(false)
    expect(signal.aborted).toBe(true); expect(state.server.sections.plan.approved_date).toBeNull(); expect(hooks.onCompleted).not.toHaveBeenCalled(); expect(hooks.notify).not.toHaveBeenCalled()
  })
  it('다른 사건·CAPA의 응답을 섞지 않는다', async () => {
    const { actions, transport, hooks } = setup(), wrong = approvedPlan(); wrong.capa_id = 99
    transport.get.mockResolvedValueOnce(planData()).mockResolvedValue(wrong)
    expect(await actions.complete()).toBe(false); expect(hooks.onCompleted).not.toHaveBeenCalled()
  })
  it('사용자별 보존 레코드는 사건·조치 키와 버전·승인 확인 필요를 유지한다', () => {
    const { state, actions } = setup(); actions.edit(field(), '보존'); state.needsApprovalCheck = true
    const restored = planWriteState(); restorePlanInput(restored, planInputRecord(state))
    expect(restored.values[field()]).toBe('보존'); expect(restored.anchorVersion).toBe('revA'); expect(restored.needsApprovalCheck).toBe(true)
  })
})

describe('실제 API 함수 계약 — 모든 fetch는 테스트 대역', () => {
  async function apiFor(mode = 'saveCapaPlan,approveCapaPlan,approveCapaReport') {
    vi.stubEnv('VITE_API_REAL', mode); vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() })
    const api = (await import('./api')).api
    ;(await import('./role')).role.login('quality')
    return api
  }
  it('계획 PATCH·본문 없는 계획 승인과 QA 9 최종 승인 URL을 구분한다', async () => {
    const fetch = vi.fn(async () => new Response(JSON.stringify(rawPlan()), { status: 200 })); vi.stubGlobal('fetch', fetch)
    const api = await apiFor(), signal = new AbortController().signal
    await api.saveCapaPlan(29, { actions: [{ action_id: other, scope: '변경 범위' }] }, { signal }); await api.approveCapaPlan(29, { signal }); await api.approveCapaReport(29, { signal })
    expect(fetch.mock.calls.map(([url, r]) => [url, r.method, r.body])).toEqual([
      ['/api/v1/capa/29', 'PATCH', JSON.stringify({ actions: [{ action_id: other, scope: '변경 범위' }] })],
      ['/api/v1/capa/29/approve', 'POST', undefined], ['/api/v1/capa/29/report/approve', 'POST', undefined],
    ])
    expect(fetch.mock.calls[1][1].headers).not.toHaveProperty('Content-Type')
    expect(fetch.mock.calls.every(([, r]) => r.credentials === 'include' && r.signal instanceof AbortSignal)).toBe(true)
  })
  it.each(['', 'all', 'capaReport,approveCapaReport,saveCapaEffectiveness,approveCapaEffectiveness,saveCompletionReport,approveCompletionReport'])('모드 %s는 계획 쓰기를 임의 활성화하거나 mock 성공으로 바꾸지 않는다', async mode => {
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch); const api = await apiFor(mode)
    await expect(api.saveCapaPlan(29, { plan_version: '명시' })).rejects.toThrow('실제 서버 연결')
    await expect(api.approveCapaPlan(29)).rejects.toThrow('실제 서버 연결'); expect(fetch).not.toHaveBeenCalled()
  })
  it('계산·완료·권한 필드는 HTTP 전송 전에 거부한다', async () => {
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch); const api = await apiFor()
    await expect(api.saveCapaPlan(29, { actions: [{ action_id: first, actual_done_date: '2026-12-10' }] })).rejects.toThrow()
    expect(fetch).not.toHaveBeenCalled()
  })
})
