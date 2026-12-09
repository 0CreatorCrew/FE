import { expect, it, vi } from 'vitest'
import { createRcaReportState, emptyRcaReportState } from './rcaReportState'
import { readRcaReport, rcaReportFields } from './rcaReportData'
import { rcaReportFixture } from '../tools/fixtures/rcaReport'
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b }); return { promise, resolve, reject } }
const mapped = (id = 2, mutate = () => {}) => { const body = rcaReportFixture(id); mutate(body); return readRcaReport(body, { incidentId: id }) }
const value = state => state.report?.sections[1].rows[0].v
const setValue = text => mapped(2, b => { b.sections.observed_problem.observed_problem.value = text })
const tick = () => new Promise(resolve => setTimeout(resolve, 0))
async function setup() {
  const user = { key: 'pro:1', personId: 7, actor: 'process', ready: true }, state = emptyRcaReportState(), invalidate = vi.fn()
  const api = { serverRcaReport: vi.fn().mockImplementation(identity => Promise.resolve(mapped(identity.incidentId))), saveServerRcaReport: vi.fn().mockResolvedValue(setValue('저장 값')),
    submitServerRcaReport: vi.fn().mockResolvedValue(mapped(2, b => { b.status = 'RCA 보고서 검토 중'; b.can_edit = false; b.can_submit = false })) }
  const actions = createRcaReportState(state, api, () => user, invalidate)
  await actions.open({ incidentId: 2 })
  const edit = value => actions.edit({ section: 2, key: '관찰된 문제', value })
  return { user, state, api, actions, invalidate, edit }
}
it('무변경·잠긴 행·위조 이벤트·QA는 저장을 만들지 않는다', async () => {
  const s = await setup(); await s.actions.save()
  expect(s.actions.edit({ section: 3, key: '특성요인도', value: '침입' })).toBe(false)
  s.user.actor = 'quality'; expect(s.edit('침입')).toBe(false)
  await s.actions.save(); await s.actions.submit()
  expect(s.api.saveServerRcaReport).not.toHaveBeenCalled(); expect(s.api.submitServerRcaReport).not.toHaveBeenCalled()
})
it('저장 중 추가 입력을 보존하고 중복 저장을 합친다', async () => {
  const s = await setup(), request = deferred(); s.api.saveServerRcaReport.mockReturnValue(request.promise)
  s.edit('저장 값'); const first = s.actions.save(), second = s.actions.save()
  expect(first).toBe(second); s.edit('나중 입력'); request.resolve(setValue('저장 값')); await first
  expect(value(s.state)).toBe('나중 입력'); expect(s.state.dirty).toBe(true); expect(s.invalidate).toHaveBeenCalledTimes(1)
  expect(s.api.saveServerRcaReport.mock.calls[0][0].report.sections[1].rows[0].v).toBe('저장 값')
})
it('저장 중 원래 값으로 돌아온 입력도 늦은 응답에 덮이지 않는다', async () => {
  const s = await setup(), request = deferred(); s.api.saveServerRcaReport.mockReturnValue(request.promise)
  s.edit('저장 값'); const saving = s.actions.save(); s.edit('원래 문제'); request.resolve(setValue('저장 값')); await saving
  expect(value(s.state)).toBe('원래 문제'); expect(s.state.dirty).toBe(true)
})
it('저장 응답의 권한·필드 잠금 변경을 반영하고 추가 입력은 보존한다', async () => {
  const s = await setup(), request = deferred(); s.api.saveServerRcaReport.mockReturnValue(request.promise)
  s.edit('저장 값'); const saving = s.actions.save(); s.edit('나중 입력')
  request.resolve(mapped(2, b => { b.can_edit = false; b.sections.observed_problem.observed_problem.state = 'locked' })); await saving
  expect(value(s.state)).toBe('나중 입력'); expect(s.state.report.serverRcaReport.can_edit).toBe(false); expect(s.edit('금지')).toBe(false)
})
it.each([403, 404, 409, 422, 0, 503])('저장 %s 실패는 입력을 보존하고 자동 PATCH를 반복하지 않는다', async status => {
  const s = await setup(); s.api.saveServerRcaReport.mockRejectedValue(Object.assign(new Error('서버 오류'), { status, missingFields: ['department'] }))
  s.edit('입력 유지'); await expect(s.actions.save()).rejects.toBeDefined()
  expect(value(s.state)).toBe('입력 유지'); expect(s.state.dirty).toBe(true); expect(s.api.saveServerRcaReport).toHaveBeenCalledTimes(1)
  expect(s.invalidate).not.toHaveBeenCalled(); expect(s.state.error).toBeTruthy()
  if (status === 0 || status >= 500) { await s.actions.reload(); await s.actions.save(); expect(s.api.saveServerRcaReport).toHaveBeenCalledTimes(1); expect(s.state.uncertain).toBe('save') }
  if (status === 422) expect(s.state.missing[0].label).toBe('조사 부서')
})
it('로컬 필드 검증 실패는 통신 미확정으로 처리하지 않는다', async () => {
  const s = await setup(); s.actions.edit({ section: 1, key: '조사 부서', value: '부'.repeat(51) })
  await expect(s.actions.save()).rejects.toThrow('50자'); expect(s.api.saveServerRcaReport).not.toHaveBeenCalled(); expect(s.state.uncertain).toBeNull(); expect(s.state.error).toContain('50자')
})
it('저장 완료 후 최신 GET을 거쳐 본문 없는 제출 API를 한 번 호출한다', async () => {
  const s = await setup(), order = []
  s.api.saveServerRcaReport.mockImplementation(async () => { order.push('PATCH'); return setValue('저장 값') })
  s.api.serverRcaReport.mockImplementation(async () => { order.push('GET'); return setValue('저장 값') })
  s.api.submitServerRcaReport.mockImplementation(async () => { order.push('SUBMIT'); return mapped(2, b => { b.status = 'RCA 보고서 검토 중'; b.can_edit = false; b.can_submit = false }) })
  s.edit('저장 값'); const first = s.actions.submit(); expect(s.actions.submit()).toBe(first); await first
  expect(order).toEqual(['PATCH', 'GET', 'SUBMIT']); expect(s.state.report.serverRcaReport.status).toBe('RCA 보고서 검토 중')
  expect(s.edit('침입')).toBe(false); expect(s.invalidate).toHaveBeenCalledTimes(2)
})
it('진행 중인 저장을 기다린 뒤 추가 입력이 있으면 제출하지 않는다', async () => {
  const s = await setup(), request = deferred(); s.api.saveServerRcaReport.mockReturnValue(request.promise)
  s.edit('저장 값'); const saving = s.actions.save(), submission = s.actions.submit(); s.edit('추가 입력'); request.resolve(setValue('저장 값'))
  await saving; await submission
  expect(s.api.submitServerRcaReport).not.toHaveBeenCalled(); expect(value(s.state)).toBe('추가 입력')
})
it('최신 GET 중 추가 입력이 생겨도 제출로 건너뛰지 않는다', async () => {
  const s = await setup(), request = deferred(); s.api.serverRcaReport.mockReturnValue(request.promise)
  const submission = s.actions.submit(); s.edit('조회 중 입력'); request.resolve(mapped()); await submission
  expect(s.api.submitServerRcaReport).not.toHaveBeenCalled(); expect(s.state.dirty).toBe(true)
})
it('최신 GET의 can_submit·상태·필수값 변경을 반영한다', async () => {
  for (const mutate of [b => { b.can_submit = false }, b => { b.status = '완료' }, b => { b.missing_fields = ['department', 'root_causes'] }]) {
    const s = await setup(); s.api.serverRcaReport.mockResolvedValue(mapped(2, mutate)); await s.actions.submit()
    expect(s.api.submitServerRcaReport).not.toHaveBeenCalled()
  }
})
it.each([403, 404, 409, 422])('제출 %s 오류와 필수값·권한을 구분하고 반복하지 않는다', async status => {
  const s = await setup(); s.api.submitServerRcaReport.mockRejectedValue(Object.assign(new Error('서버 오류'), { status, missingFields: ['department', 'qa_id', 'root_causes'] }))
  await s.actions.submit(); expect(s.state.error).toBeTruthy(); expect(s.api.submitServerRcaReport).toHaveBeenCalledTimes(1)
  if (status === 422) expect(s.state.missing.map(x => x.section)).toEqual([1, undefined, undefined])
})
it.each([0, 503])('제출 %s 미확정은 GET만 확인하며 POST 성공으로 단정하거나 반복하지 않는다', async status => {
  const s = await setup(); s.api.submitServerRcaReport.mockRejectedValue(Object.assign(new Error('끊김'), { status }))
  await s.actions.submit(); expect(s.state.uncertain).toBe('submit'); expect(s.state.notice).not.toContain('제출 요청을 처리')
  expect(s.api.serverRcaReport).toHaveBeenCalledTimes(3)
  await s.actions.reload(); await s.actions.submit(); expect(s.api.submitServerRcaReport).toHaveBeenCalledTimes(1)
})
it('사건 전환 뒤 이전 저장 응답·목록 갱신을 버리고 이전 문서를 숨긴다', async () => {
  const s = await setup(), request = deferred(), read = deferred(); s.api.saveServerRcaReport.mockReturnValue(request.promise)
  s.edit('저장 값'); const saving = s.actions.save(); s.api.serverRcaReport.mockReturnValue(read.promise)
  const opening = s.actions.open({ incidentId: 3 }); expect(s.state.report).toBeNull(); request.resolve(setValue('저장 값')); await saving
  expect(s.state.report).toBeNull(); expect(s.invalidate).not.toHaveBeenCalled(); read.resolve(mapped(3)); await opening
  expect(s.state.report.incidentId).toBe(3)
})
it('계정 전환 뒤 이전 GET·제출 응답을 반영하지 않는다', async () => {
  const s = await setup(), request = deferred(); s.api.submitServerRcaReport.mockReturnValue(request.promise)
  const submission = s.actions.submit(); await tick(); s.user.key = 'qa:2'; s.user.personId = 8; s.user.actor = 'quality'
  await s.actions.open({ incidentId: 2 }); request.resolve(mapped()); await submission
  expect(s.invalidate).not.toHaveBeenCalled(); expect(s.state.submitting).toBe(false)
})
it('동일 사용자 인증 중단·복구는 입력을 복원하되 쓰기를 재시작하지 않는다', async () => {
  const s = await setup(); s.edit('보존할 입력'); s.user.ready = false; s.user.key = 'recovering'; s.user.recoveryPersonId = 7
  await s.actions.open({ incidentId: 2 }); expect(s.state.report).toBeNull()
  s.user.ready = true; s.user.key = 'pro:2'; delete s.user.recoveryPersonId
  await s.actions.open({ incidentId: 2 }); expect(value(s.state)).toBe('보존할 입력'); expect(s.state.dirty).toBe(true)
  expect(s.api.saveServerRcaReport).not.toHaveBeenCalled(); expect(s.api.submitServerRcaReport).not.toHaveBeenCalled()
})
it('다른 사용자 복구에는 이전 사용자의 입력을 섞지 않는다', async () => {
  const s = await setup(); s.edit('이전 사용자'); s.user.ready = false; s.user.key = 'recovering'; s.user.recoveryPersonId = 7
  await s.actions.open({ incidentId: 2 }); s.user.ready = true; s.user.key = 'new-user'; s.user.personId = 8
  await s.actions.open({ incidentId: 2 }); expect(value(s.state)).toBe('원래 문제'); expect(s.state.dirty).toBe(false)
})
it('늦은 초기 GET·정리 뒤 응답은 문서를 다시 표시하지 않는다', async () => {
  const s = await setup(), request = deferred(); s.api.serverRcaReport.mockReturnValue(request.promise)
  const pending = s.actions.open({ incidentId: 3 }); s.actions.dispose(); request.resolve(mapped(3)); await pending
  expect(s.state.report).toBeNull(); expect(s.state.loading).toBe(false)
})
it('미저장 입력 이동은 업무 저장을 자동 호출하지 않고 막는다', async () => {
  const s = await setup(); expect(s.actions.leave()).toBe(true); s.edit('입력')
  expect(s.actions.leave()).toBe(false); expect(s.api.saveServerRcaReport).not.toHaveBeenCalled()
  expect(rcaReportFields(s.state.report).some(row => row.serverField.key === 'observed_problem' && row.v === '입력')).toBe(true)
})
it('저장 중 인증 중단은 서버 처리 여부 미확정으로 복구하고 PATCH를 재전송하지 않는다', async () => {
  const s = await setup(), request = deferred(); s.api.saveServerRcaReport.mockReturnValue(request.promise)
  s.edit('입력'); const saving = s.actions.save(); s.user.ready = false; s.user.key = 'recovering'; s.user.recoveryPersonId = 7
  await s.actions.open({ incidentId: 2 }); request.resolve(setValue('입력')); await saving
  s.user.ready = true; s.user.key = 'pro:2'; delete s.user.recoveryPersonId; await s.actions.open({ incidentId: 2 })
  expect(s.state.uncertain).toBe('save'); expect(s.state.blocked).toBe(true); expect(value(s.state)).toBe('입력')
  await s.actions.save(); expect(s.api.saveServerRcaReport).toHaveBeenCalledTimes(1)
  s.actions.discard(); expect(s.state.dirty).toBe(false); expect(s.actions.leave()).toBe(true)
})
it('403 뒤 다시 읽기에서 권한을 갱신하지만 자동 쓰기는 하지 않는다', async () => {
  const s = await setup(); s.api.saveServerRcaReport.mockRejectedValueOnce(Object.assign(new Error('권한'), { status: 403 }))
  s.edit('입력'); await s.actions.save().catch(() => {}); expect(s.state.blocked).toBe(true)
  await s.actions.reload(); expect(s.state.blocked).toBe(false); expect(s.state.dirty).toBe(true)
  expect(s.api.saveServerRcaReport).toHaveBeenCalledTimes(1)
})
it.each([403, 404, 409, 0])('제출 직전 최신 GET %s 오류를 구분하고 제출하지 않는다', async status => {
  const s = await setup(); s.api.serverRcaReport.mockRejectedValue(Object.assign(new Error('조회 오류'), { status }))
  await s.actions.submit(); expect(s.api.submitServerRcaReport).not.toHaveBeenCalled(); expect(s.state.error).toBeTruthy()
  expect(s.state.uncertain).toBeNull(); if (status) expect(s.state.blocked).toBe(true)
})
it('PATCH 뒤 추가 필드의 입력을 독립적으로 보존하고 다음 요청에는 남은 변경만 보낸다', async () => {
  const s = await setup(), request = deferred(); s.api.saveServerRcaReport.mockReturnValueOnce(request.promise)
  s.edit('저장 값'); const saving = s.actions.save(); s.actions.edit({ section: 1, key: '조사 부서', value: '새 부서' })
  request.resolve(setValue('저장 값')); await saving; expect(s.state.dirty).toBe(true)
  s.api.saveServerRcaReport.mockImplementationOnce(async ({ report }) => report)
  await s.actions.save()
  const { rcaReportPatch } = await import('./rcaReportData'), call = s.api.saveServerRcaReport.mock.calls[1][0]
  expect(rcaReportPatch(call.base, call.report, s.user)).toEqual({ fields: { department: '새 부서' } })
})
it.each([200, 204, 408])('계약 밖 %s·읽지 못한 정상 응답은 쓰기 미확정으로 처리한다', async status => {
  const s = await setup(); s.api.submitServerRcaReport.mockRejectedValue(Object.assign(new Error('본문 없음 또는 해석 실패'), { status }))
  await s.actions.submit(); expect(s.state.uncertain).toBe('submit'); expect(s.state.blocked).toBe(true)
  expect(s.api.serverRcaReport).toHaveBeenCalledTimes(3); await s.actions.submit(); expect(s.api.submitServerRcaReport).toHaveBeenCalledTimes(1)
})
