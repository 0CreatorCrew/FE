import { createReportEventsSubscription } from './reportEventsSubscription'
import { createReportQueryRefresh } from './reportQueryRefresh'
import { expect, it, vi } from 'vitest'
import { ROLE } from './role'
import { createServerIncidentState, emptyIncidentState, incidentEditLocation } from './incidentReportState'
import { incidentAssessment, readIncidentReport } from './incidentReportData'
import { incidentResponse } from '../tools/fixtures/incidentReport'

function report(value = '', id = 27, changes = {}) {
  const raw = incidentResponse({ incident_id: id, ...changes })
  raw.sections.quality_impact.initial_assessment = value
  return readIncidentReport(raw, { incidentId: id })
}
function setup() {
  const session = { key: 'person-1-generation-1', actor: ROLE.PROCESS, ready: true }
  const state = emptyIncidentState()
  let stored = report()
  const api = { incidentReport: vi.fn(async () => structuredClone(stored)), saveIncidentReport: vi.fn(async ({ report: input }) => (stored = structuredClone(input))) }
  const actions = createServerIncidentState(state, api, () => session)
  const edit = value => actions.edit({ ...incidentEditLocation, value })
  return { actions, state, api, session, edit }
}
it('중복 저장은 합치고 저장 중 추가 입력과 dirty를 다음 저장까지 보존한다', async () => {
  const { actions, state, api, edit } = setup(), patch = Promise.withResolvers()
  await actions.open({ incidentId: 27 }); edit('first')
  api.saveIncidentReport.mockImplementationOnce(() => patch.promise)
  const first = actions.save(), duplicate = actions.save()
  expect(first).toBe(duplicate)
  edit('second'); patch.resolve(report('first'))
  api.incidentReport.mockResolvedValueOnce(report('first'))
  await first
  expect(incidentAssessment(state.report).v).toBe('second')
  expect(state.dirty).toBe(true)
  expect(api.saveIncidentReport).toHaveBeenCalledTimes(1)
  await actions.save()
  expect(state.dirty).toBe(false)
  expect(incidentAssessment(state.report).v).toBe('second')
})
it('PATCH와 후속 GET의 값·상태·권한을 받고 저장만으로 승인하지 않는다', async () => {
  const { actions, state, api, edit } = setup()
  await actions.open({ incidentId: 27 }); edit('input')
  api.saveIncidentReport.mockResolvedValueOnce(report('input'))
  api.incidentReport.mockResolvedValueOnce(report('server', 27, { can_edit: false, status: 'RCA 진행 중' }))
  await actions.save()
  expect(incidentAssessment(state.report).v).toBe('server')
  expect(state).toMatchObject({ dirty: false, processing: false, needsRefresh: false })
  expect(state.report).toMatchObject({ incidentApproved: false, serverIncident: { can_edit: false } })
  edit('blocked'); expect(incidentAssessment(state.report).v).toBe('server')
})
it.each([401, 403, 404, 409, 422, 0])('PATCH %s 실패에서 입력을 보존하고 자동 반복하지 않는다', async status => {
  const { actions, state, api, edit } = setup()
  await actions.open({ incidentId: 27 }); edit('unsaved')
  api.saveIncidentReport.mockRejectedValueOnce(Object.assign(new Error(`failure-${status}`), { status }))
  await expect(actions.save()).rejects.toThrow(`failure-${status}`)
  expect(incidentAssessment(state.report).v).toBe('unsaved')
  expect(state).toMatchObject({ dirty: true, needsRefresh: false, processing: false })
  expect(state.error).toContain('저장하지 못했습니다')
  expect(api.incidentReport).toHaveBeenCalledTimes(1)
  expect(api.saveIncidentReport).toHaveBeenCalledTimes(1)
  // 권한 재확인을 위한 GET도 실패한 PATCH의 입력을 덮지 않는다.
  await actions.reload()
  expect(incidentAssessment(state.report).v).toBe('unsaved')
  expect(state.dirty).toBe(true)
})
it('PATCH 성공과 재GET 실패를 구분하고 재시도는 GET만 보낸다', async () => {
  const { actions, state, api, edit } = setup()
  await actions.open({ incidentId: 27 }); edit('saved')
  api.incidentReport.mockRejectedValueOnce(new Error('GET failed'))
  await expect(actions.save()).rejects.toThrow('GET failed')
  expect(state.needsRefresh).toBe(true)
  expect(state.error).toContain('서버 저장은 완료')
  expect(state.dirty).toBe(true)
  edit('new input')
  api.incidentReport.mockResolvedValueOnce(report('saved'))
  await actions.save()
  expect(api.saveIncidentReport).toHaveBeenCalledTimes(1)
  expect(incidentAssessment(state.report).v).toBe('new input')
  expect(state).toMatchObject({ needsRefresh: false, dirty: true })
})
it('A→B→A에서 취소를 무시한 첫 A 응답을 폐기한다', async () => {
  const { actions, state, api } = setup(), first = Promise.withResolvers()
  api.incidentReport.mockImplementationOnce(() => first.promise)
  const a = actions.open({ incidentId: 27 })
  const signal = api.incidentReport.mock.calls[0][1].signal
  api.incidentReport.mockResolvedValueOnce(report('B', 28)); await actions.open({ incidentId: 28 })
  api.incidentReport.mockResolvedValueOnce(report('new A')); await actions.open({ incidentId: 27 })
  first.resolve(report('old A')); await a
  expect(signal.aborted).toBe(true)
  expect(incidentAssessment(state.report).v).toBe('new A')
})
it.each(['account', 'incident', 'dispose'])('%s 전환 후 이전 PATCH를 다음 화면에 반영하지 않는다', async kind => {
  const { actions, state, api, session, edit } = setup(), pending = Promise.withResolvers()
  await actions.open({ incidentId: 27 }); edit('old input')
  api.saveIncidentReport.mockImplementationOnce(() => pending.promise)
  const saving = actions.save(), signal = api.saveIncidentReport.mock.calls[0][1].signal
  if (kind === 'account') session.key = 'person-2-generation-2'
  if (kind === 'dispose') actions.dispose()
  else { api.incidentReport.mockResolvedValueOnce(report('new', 28)); await actions.open({ incidentId: 28 }) }
  pending.resolve(report('late')); await saving
  expect(signal.aborted).toBe(true)
  expect(state.report ? incidentAssessment(state.report).v : null).toBe(kind === 'dispose' ? null : 'new')
  expect(api.incidentReport).toHaveBeenCalledTimes(kind === 'dispose' ? 1 : 2)
})
it('미확정 세션·QA·다른 행의 입력과 저장을 차단한다', async () => {
  const { actions, state, api, session, edit } = setup()
  session.ready = false; await actions.open({ incidentId: 27 }); expect(api.incidentReport).not.toHaveBeenCalled()
  session.ready = true; session.actor = ROLE.QUALITY; await actions.open({ incidentId: 27 }); edit('QA')
  await actions.save(); expect(api.saveIncidentReport).not.toHaveBeenCalled()
  session.actor = ROLE.PROCESS; actions.edit({ section: 1, key: '보고자', value: 'no' })
  expect(state.dirty).toBe(false)
  session.ready = false; edit('logout'); await actions.save()
  expect(api.saveIncidentReport).not.toHaveBeenCalled()
})
it('화면 이탈은 행 저장을 기다리고 저장 중 추가 입력도 한 번만 보낸다', async () => {
  const { actions, state, api, edit } = setup(), pending = Promise.withResolvers()
  await actions.open({ incidentId: 27 }); edit('first')
  api.saveIncidentReport.mockImplementationOnce(() => pending.promise)
  const rowSave = actions.save(), leaving = actions.leave()
  edit('second'); api.incidentReport.mockResolvedValueOnce(report('first')); pending.resolve(report('first'))
  await rowSave; expect(await leaving).toBe(true)
  expect(state.dirty).toBe(false)
  expect(api.saveIncidentReport).toHaveBeenCalledTimes(2)
})
it('재조회 중 중복 저장과 늦은 GET의 응답 역전을 막는다', async () => {
  const { actions, state, api, edit } = setup(), pending = Promise.withResolvers()
  await actions.open({ incidentId: 27 }); edit('local')
  api.incidentReport.mockImplementationOnce(() => pending.promise)
  const refreshing = actions.reload(), duplicate = actions.save()
  pending.resolve(report('server')); await refreshing; await duplicate
  expect(incidentAssessment(state.report).v).toBe('local')
  expect(api.saveIncidentReport).not.toHaveBeenCalled()
  expect(state.dirty).toBe(true)
})

it('PATCH 뒤 늦은 GET은 새 사건과 재진입한 같은 사건에도 적용하지 않는다', async () => {
  const { actions, state, api, edit } = setup(), pending = Promise.withResolvers()
  await actions.open({ incidentId: 27 }); edit('saved')
  api.incidentReport.mockImplementationOnce(() => pending.promise)
  const saving = actions.save()
  await Promise.resolve(); await Promise.resolve()
  const signal = api.incidentReport.mock.calls[1][1].signal
  api.incidentReport.mockResolvedValueOnce(report('B', 28)); await actions.open({ incidentId: 28 })
  api.incidentReport.mockResolvedValueOnce(report('new A')); await actions.open({ incidentId: 27 })
  pending.resolve(report('stale saved')); await saving
  expect(signal.aborted).toBe(true)
  expect(incidentAssessment(state.report).v).toBe('new A')
  expect(state).toMatchObject({ processing: false, dirty: false })
})

it('조용한 사건 갱신은 QA의 승인 정보·권한을 최신 GET으로 바꾸고 업무 요청을 보내지 않는다', async () => {
  const { actions, state, api, session } = setup(); session.actor = ROLE.QUALITY
  await actions.open({ incidentId: 27 })
  api.incidentReport.mockResolvedValueOnce(report('최신 본문', 27, { approved_at: '2026-12-10T12:00:00+09:00', can_edit: false, can_approve: false, status: 'RCA 진행 중' }))
  await actions.reload({ quiet: true })
  expect(state.report.incidentApproved).toBe(true)
  expect(state.report.serverIncident).toMatchObject({ can_edit: false, can_approve: false })
  expect(state.processing).toBe(false); expect(api.saveIncidentReport).not.toHaveBeenCalled()
})
it('실시간 GET의 권한 상실과 공정의 미저장 입력을 구분해 보존한다', async () => {
  const { actions, state, api, edit } = setup(); await actions.open({ incidentId: 27 }); edit('로컬 입력')
  const pending = Promise.withResolvers(); api.incidentReport.mockReturnValueOnce(pending.promise)
  const task = actions.reload({ quiet: true }); expect(state.processing).toBe(false)
  edit('조회 중 추가 입력')
  pending.resolve(report('서버 최신', 27, { can_edit: false, can_approve: false })); await task
  expect(incidentAssessment(state.report).v).toBe('조회 중 추가 입력')
  expect(state.dirty).toBe(true); expect(state.report.serverIncident.can_edit).toBe(false)
  expect(api.saveIncidentReport).not.toHaveBeenCalled()
})
it('저장 중 받은 변경 신호는 쓰기를 반복하지 않고 저장 뒤 최신 GET을 수행한다', async () => {
  const { actions, state, api, edit } = setup(); await actions.open({ incidentId: 27 }); edit('저장 값')
  const pending = Promise.withResolvers(); api.saveIncidentReport.mockReturnValueOnce(pending.promise)
  const save = actions.save(), refresh = actions.reload({ quiet: true })
  api.incidentReport.mockResolvedValueOnce(report('저장 값')).mockResolvedValueOnce(report('외부 변경'))
  pending.resolve(report('저장 값')); await save; await refresh
  expect(api.saveIncidentReport).toHaveBeenCalledTimes(1)
  expect(api.incidentReport).toHaveBeenCalledTimes(3)
  expect(incidentAssessment(state.report).v).toBe('외부 변경')
})
it('조용한 GET의 다른 사건 응답·계정 변경 후 늦은 응답은 반영하지 않는다', async () => {
  const { actions, state, api, session } = setup(); await actions.open({ incidentId: 27 })
  api.incidentReport.mockResolvedValueOnce(report('다른 사건', 28)); await actions.reload({ quiet: true })
  expect(state.report.incidentId).toBe(27); expect(state.error).toContain('다른 사건')
  const pending = Promise.withResolvers(); api.incidentReport.mockReturnValueOnce(pending.promise)
  const task = actions.reload({ quiet: true }); session.key = '새 계정'
  api.incidentReport.mockResolvedValueOnce(report('새 사건', 28)); await actions.open({ incidentId: 28 }); pending.resolve(report('늦은 이전 응답')); await task
  expect(state.report.incidentId).toBe(28)
  expect(incidentAssessment(state.report).v).not.toBe('늦은 이전 응답')
})

it('실제 사건 신호 구독·재조회 병합을 결합해 QA의 연속 신호와 조회 중 추가 신호를 반영한다 (transport fixture)', async () => {
  vi.useFakeTimers()
  const { actions, state, api, session } = setup(); session.actor = ROLE.QUALITY
  await actions.open({ incidentId: 27 })
  const handlers = [], signals = []
  api.incidentEvents = vi.fn((value, options) => { handlers.push(value); signals.push(options.signal); return new Promise(() => {}) })
  const owner = () => session.ready ? { personId: 7, role: session.actor, version: session.key } : null
  const refresh = createReportQueryRefresh(() => actions.reload({ quiet: true }), owner, () => [state.report?.incidentId])
  const subscription = createReportEventsSubscription(api, owner, refresh.refresh)
  try {
    subscription.sync(); subscription.sync(); expect(api.incidentEvents).toHaveBeenCalledTimes(1)
    const pending = Promise.withResolvers(); api.incidentReport.mockReturnValueOnce(pending.promise)
    handlers[0].onChange(); handlers[0].onChange(); await vi.advanceTimersByTimeAsync(50)
    expect(api.incidentReport).toHaveBeenCalledTimes(2)
    handlers[0].onChange(); handlers[0].onChange()
    api.incidentReport.mockResolvedValueOnce(report('후속 최신', 27, { approved_at: '2026-12-10T12:00:00+09:00', can_edit: false, can_approve: false }))
    pending.resolve(report('먼저 완료')); await vi.advanceTimersByTimeAsync(50)
    expect(api.incidentReport).toHaveBeenCalledTimes(3)
    expect(state.report.incidentApproved).toBe(true)
    expect(incidentAssessment(state.report).v).toBe('후속 최신')
    expect(api.saveIncidentReport).not.toHaveBeenCalled()
    session.ready = false; subscription.sync(); refresh.reset()
    expect(signals[0].aborted).toBe(true)
    handlers[0].onChange(); await vi.advanceTimersByTimeAsync(100)
    expect(api.incidentReport).toHaveBeenCalledTimes(3)
  } finally { subscription.dispose(); refresh.dispose(); actions.dispose(); vi.useRealTimers() }
})
