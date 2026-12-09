import { expect, it, vi } from 'vitest'
import { approvalResponse, incidentResponse, incidentTarget } from '../tools/fixtures/incidentReport'
import { incidentAssessment, readIncidentReport } from './incidentReportData'
import { readIncidentApproval } from './incidentApproval'
import { createServerIncidentState, emptyIncidentState, incidentEditLocation } from './incidentReportState'
import { reportListChanges } from './reportListChanges'
import { ROLE } from './role'

function report(value = '', changes = {}) {
  const raw = incidentResponse(changes); raw.sections.quality_impact.initial_assessment = value
  return readIncidentReport(raw, { incidentId: raw.incident_id })
}
async function setup(changes) {
  const state = emptyIncidentState(), session = { key: 'user7-epoch1', actor: ROLE.PROCESS, ready: true }
  let stored = report('', changes)
  const api = {
    incidentReport: vi.fn(async () => structuredClone(stored)),
    saveIncidentReport: vi.fn(async ({ report: input }) => (stored = structuredClone(input))),
    approveIncidentReport: vi.fn(async () => {
      const raw = approvalResponse()
      stored = report(incidentAssessment(stored).v, { ...raw, status_label: raw.status, can_edit: false, can_approve: false })
      return readIncidentApproval(raw, 27)
    }),
  }
  const actions = createServerIncidentState(state, api, () => session)
  await actions.open(incidentTarget)
  return { state, session, api, actions, edit: value => actions.edit({ ...incidentEditLocation, value }) }
}
const untilCalled = async fn => { for (let i = 0; i < 12 && !fn.mock.calls.length; i++) await Promise.resolve(); expect(fn).toHaveBeenCalled() }
it('dirty 저장·재조회·승인 직전 GET·POST·GET 순서와 단일 실행을 보장한다', async () => {
  const { state, api, actions, edit } = await setup(), post = Promise.withResolvers()
  edit('latest'); api.approveIncidentReport.mockImplementationOnce(() => post.promise)
  const task = actions.approve(), duplicate = actions.approve()
  expect(task).toBe(duplicate)
  await untilCalled(api.approveIncidentReport)
  expect(api.saveIncidentReport).toHaveBeenCalledTimes(1)
  expect(api.incidentReport).toHaveBeenCalledTimes(3)
  const postOrder = api.approveIncidentReport.mock.invocationCallOrder[0]
  expect(api.saveIncidentReport.mock.invocationCallOrder[0]).toBeLessThan(postOrder)
  expect(api.incidentReport.mock.invocationCallOrder[2]).toBeLessThan(postOrder)
  expect(incidentAssessment(api.approveIncidentReport.mock.calls[0][0]).v).toBe('latest')
  expect(await actions.leave()).toBe(false)
  edit('blocked during POST'); expect(incidentAssessment(state.report).v).toBe('latest')
  api.incidentReport.mockResolvedValueOnce(report('latest', { approved_at: approvalResponse().approved_at, can_edit: false, can_approve: false }))
  post.resolve(readIncidentApproval(approvalResponse(), 27)); await task
  await actions.approve(); await actions.reload(); await actions.leave()
  expect(api.approveIncidentReport).toHaveBeenCalledTimes(1)
  expect(state).toMatchObject({ dirty: false, approving: false, approvalBlocked: true, report: { incidentApproved: true } })
})
it.each([0, 403, 409, 422])('저장 %s 실패는 입력을 유지하고 승인하지 않는다', async status => {
  const { state, api, actions, edit } = await setup(); edit('unsaved')
  api.saveIncidentReport.mockRejectedValueOnce(Object.assign(new Error('save failed'), { status }))
  await actions.approve()
  expect(api.approveIncidentReport).not.toHaveBeenCalled()
  expect(state.dirty).toBe(true); expect(incidentAssessment(state.report).v).toBe('unsaved')
  expect(state.error).toContain('저장하지 못했습니다')
})
it.each(['second', ''])('이미 진행 중인 저장을 합치고 추가 입력 %j(기존 값 복귀 포함)을 보존하며 승인을 멈춘다', async latest => {
  const { state, api, actions, edit } = await setup(), pending = Promise.withResolvers()
  edit('first'); api.saveIncidentReport.mockImplementationOnce(() => pending.promise)
  const saving = actions.save(), approval = actions.approve()
  edit(latest); api.incidentReport.mockResolvedValueOnce(report('first')); pending.resolve(report('first'))
  await saving; await approval
  expect(api.saveIncidentReport).toHaveBeenCalledTimes(1)
  expect(api.approveIncidentReport).not.toHaveBeenCalled()
  expect(incidentAssessment(state.report).v).toBe(latest); expect(state.dirty).toBe(true)
  expect(state.error).toContain('추가 입력')
  await actions.approve()
  expect(api.approveIncidentReport).toHaveBeenCalledTimes(1)
  expect(incidentAssessment(api.approveIncidentReport.mock.calls[0][0]).v).toBe(latest)
})
it('승인 직전 GET 중 추가 입력은 보존하고 저장·승인과 경합하지 않는다', async () => {
  const { state, api, actions, edit } = await setup(), pending = Promise.withResolvers()
  api.incidentReport.mockImplementationOnce(() => pending.promise)
  const approval = actions.approve()
  await Promise.resolve(); edit('during GET'); const blurSave = actions.save()
  pending.resolve(report('fresh server')); await approval; await blurSave
  expect(state.dirty).toBe(true); expect(incidentAssessment(state.report).v).toBe('during GET')
  expect(api.saveIncidentReport).not.toHaveBeenCalled(); expect(api.approveIncidentReport).not.toHaveBeenCalled()
})
it.each([{ can_approve: false }, { approved_at: approvalResponse().approved_at, can_approve: true }])('직전 GET에서 권한이나 최초 승인 조건이 달라지면 POST하지 않는다: %j', async changes => {
  const { state, api, actions } = await setup()
  api.incidentReport.mockResolvedValueOnce(report('', changes)); await actions.approve()
  expect(api.approveIncidentReport).not.toHaveBeenCalled(); expect(state.error).toContain('최초 승인 권한')
})
it('can_edit=false라도 공정 can_approve=true면 무저장 최초 승인이 가능하다', async () => {
  const { api, actions } = await setup({ can_edit: false }); await actions.approve()
  expect(api.saveIncidentReport).not.toHaveBeenCalled(); expect(api.approveIncidentReport).toHaveBeenCalledTimes(1)
})
it('미편집 상태의 승인 직전 GET은 오래된 사본 대신 최신 서버 본문을 사용한다', async () => {
  const { api, actions } = await setup()
  api.incidentReport.mockResolvedValueOnce(report('server latest'))
  await actions.approve()
  expect(incidentAssessment(api.approveIncidentReport.mock.calls[0][0]).v).toBe('server latest')
  expect(api.saveIncidentReport).not.toHaveBeenCalled()
})
it.each(['account', 'offline', 'incident'])('저장 대기 중 %s 전환은 늦은 저장 뒤 승인 전송을 막는다', async kind => {
  const { api, actions, session, edit } = await setup(), pending = Promise.withResolvers()
  edit('before transition'); api.saveIncidentReport.mockImplementationOnce(() => pending.promise)
  const task = actions.approve()
  if (kind === 'account') session.key = 'user8-epoch2'
  if (kind === 'offline') session.ready = false
  if (kind === 'incident') { api.incidentReport.mockResolvedValueOnce(report('next', { incident_id: 28 })); await actions.open({ incidentId: 28 }) }
  pending.resolve(report('late')); await task
  expect(api.approveIncidentReport).not.toHaveBeenCalled()
})
it.each(['qa', 'unready', 'logout', 'owner'])('%s 경계에서 보호 승인 요청을 보내지 않는다', async kind => {
  const { api, actions, session } = await setup()
  if (kind === 'qa') session.actor = ROLE.QUALITY
  if (kind === 'unready' || kind === 'logout') session.ready = false
  if (kind === 'owner') session.key = 'user8-epoch2'
  await actions.approve(); expect(api.approveIncidentReport).not.toHaveBeenCalled()
  expect(api.incidentReport).toHaveBeenCalledTimes(1)
})
it('RCA 자동 시작 실패 응답에서도 승인을 보존하고 재시작 POST는 보내지 않는다', async () => {
  const { state, api, actions } = await setup(), raw = approvalResponse({ rca: null, rca_error: 'start failed' })
  api.approveIncidentReport.mockResolvedValueOnce(readIncidentApproval(raw, 27))
  api.incidentReport.mockResolvedValueOnce(report()).mockRejectedValueOnce(new Error('GET fail'))
  await actions.approve(); await actions.approve()
  expect(state).toMatchObject({ approval: { rca: null, rcaError: 'start failed' }, report: { incidentApproved: true }, needsRefresh: true })
  expect(state.error).toContain('승인은 반영됐지만'); expect(api.approveIncidentReport).toHaveBeenCalledTimes(1)
})
it('202 뒤 모순된 GET으로 확정 승인을 되돌리거나 성공 응답을 다시 보내지 않는다', async () => {
  const { state, api, actions } = await setup()
  api.approveIncidentReport.mockResolvedValueOnce(readIncidentApproval(approvalResponse(), 27))
  await actions.approve(); await actions.reload(); await actions.approve()
  expect(state.report.incidentApproved).toBe(true); expect(state.approval.rca.run.status).toBe('running')
  expect(state.error).toContain('승인 사본'); expect(api.approveIncidentReport).toHaveBeenCalledTimes(1)
})
it.each([0, 202, 500, 'abort'])('POST %s 결과 불명확 후 GET·수동 reload만 수행하고 승인 자동/수동 반복을 잠근다', async status => {
  const { state, api, actions } = await setup()
  const error = status === 'abort' ? new DOMException('cancelled', 'AbortError') : Object.assign(new Error('unknown'), { status })
  api.approveIncidentReport.mockRejectedValueOnce(error)
  await actions.approve(); await actions.reload(); await actions.save(); await actions.approve()
  expect(state).toMatchObject({ approvalUncertain: true, approvalBlocked: true, approval: null })
  expect(api.approveIncidentReport).toHaveBeenCalledTimes(1)
  expect(state.report.incidentApproved).toBe(false)
  expect(api.incidentReport).toHaveBeenCalledTimes(4)
})
it.each(['approved', 'unapproved', 'failed'])('불확실한 POST 뒤 %s GET이 RCA 실행 성공을 만들지 않는다', async result => {
  const { state, api, actions } = await setup()
  api.approveIncidentReport.mockRejectedValueOnce(new Error('network'))
  api.incidentReport.mockResolvedValueOnce(report())
  if (result === 'failed') api.incidentReport.mockRejectedValueOnce(new Error('GET failed'))
  else api.incidentReport.mockResolvedValueOnce(report('', { approved_at: result === 'approved' ? approvalResponse().approved_at : null }))
  await actions.approve()
  expect(state.approval).toBeNull(); expect(state.approvalUncertain).toBe(true)
  expect(state.report.incidentApproved).toBe(result === 'approved')
  expect(api.approveIncidentReport).toHaveBeenCalledTimes(1)
})
it.each([401, 403, 404, 409, 422])('POST %s 오류를 기존 UI 사유로 구분하고 자동 POST는 반복하지 않는다', async status => {
  const { state, api, actions } = await setup()
  api.approveIncidentReport.mockRejectedValueOnce(Object.assign(new Error('failure'), { status, code: 'rca_running', missingFields: ['reported_at', 'department'] }))
  await actions.approve()
  const labels = { 401: '로그인이 만료', 403: '권한', 404: '찾지 못', 409: '이 승인 요청의 결과로 단정하지', 422: '보고 일시, 관할 부서' }
  expect(state.error).toContain(labels[status])
  await actions.reload()
  expect(state.approval).toBeNull(); expect(api.approveIncidentReport).toHaveBeenCalledTimes(1)
  expect(state.approvalUncertain).toBe(false)
  await actions.approve() // 재조회는 POST를 유발하지 않으며 422만 명시적 재시도를 허용한다.
  expect(api.approveIncidentReport).toHaveBeenCalledTimes(status === 422 ? 2 : 1)
})
it.each(['account', 'incident', 'logout', 'dispose', 'offline'])('%s 전환 후 늦은 승인 응답·목록 무효화·후속 GET을 폐기한다', async kind => {
  const { state, api, actions, session } = await setup(), pending = Promise.withResolvers()
  api.approveIncidentReport.mockImplementationOnce(() => pending.promise)
  const task = actions.approve(); await untilCalled(api.approveIncidentReport)
  const version = reportListChanges.version.value, beforeGets = api.incidentReport.mock.calls.length
  if (kind === 'account') session.key = 'user8-epoch2'
  if (kind === 'logout' || kind === 'offline') session.ready = false
  if (kind === 'dispose') actions.dispose()
  if (kind === 'incident') { api.incidentReport.mockResolvedValueOnce(report('next', { incident_id: 28 })); await actions.open({ incidentId: 28 }) }
  pending.resolve(readIncidentApproval(approvalResponse(), 27)); await task
  expect(reportListChanges.version.value).toBe(version)
  expect(api.incidentReport).toHaveBeenCalledTimes(beforeGets + (kind === 'incident' ? 1 : 0))
  expect(state.approval).toBeNull()
  if (kind === 'incident') expect(state.report.incidentId).toBe(28)
})
it('직전 GET 중 세션이 바뀌면 승인 전송 자체를 중단하고 재마운트는 GET만 한다', async () => {
  const { api, actions, session } = await setup(), pending = Promise.withResolvers()
  api.incidentReport.mockImplementationOnce(() => pending.promise)
  const task = actions.approve(); await Promise.resolve(); session.ready = false
  pending.resolve(report()); await task
  expect(api.approveIncidentReport).not.toHaveBeenCalled()
  actions.dispose(); session.ready = true; await actions.open(incidentTarget)
  expect(api.approveIncidentReport).not.toHaveBeenCalled()
})
