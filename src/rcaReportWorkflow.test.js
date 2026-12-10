import { expect, it, vi } from 'vitest'
import { createRcaReportWorkflow } from './rcaReportWorkflow'
import { readRcaReport } from './rcaReportData'
import { rcaApprovalFixture, rcaApprovalCapaFixture } from '../tools/fixtures/rcaApproval'
const mapped = status => readRcaReport(rcaApprovalFixture(2, status), { incidentId: 2 })
function page(operation = 'submit') {
  let key = 'account8:incident2'
  const state = { report: mapped(operation === 'approve' ? 'CAPA 보고서 작성 중' : 'RCA 보고서 검토 중'), error: '', uncertain: null, dirty: false, capaStatus: 'ready', capa: rcaApprovalCapaFixture(), approvalReceipt: operation === 'approve' ? {} : null }
  const session = () => ({ ready: true, actor: operation === 'approve' ? 'quality' : 'process', personId: operation === 'approve' ? 8 : 7 })
  const actions = { save: vi.fn(async () => state.report), submit: vi.fn(async () => state.report), approve: vi.fn(async () => state.report), reload: vi.fn(async () => state.report), leave: vi.fn(() => !state.dirty) }
  const navigate = vi.fn(), workflow = createRcaReportWorkflow({ state, actions, session, route: { meta: { qa: operation === 'approve' }, params: { incidentId: '2' } }, history: () => ({}), context: () => key, navigate })
  return { state, actions, navigate, workflow, change: () => { key = 'account9:incident1' } }
}
it('저장은 최신 GET만 반영하고 제출은 최신 조회 뒤 해당 배치 대시보드 RCA 영역으로 복귀한다', async () => {
  const p = page(); await p.workflow.save(); expect(p.actions.reload).toHaveBeenCalledTimes(1); expect(p.navigate).not.toHaveBeenCalled()
  await p.workflow.submit(); expect(p.actions.reload).toHaveBeenCalledTimes(2); expect(p.navigate).toHaveBeenCalledWith({ path: '/monitoring', query: { code: p.state.report.code, batch: p.state.report.batch }, state: { processRcaFocus: { code: p.state.report.code, batch: p.state.report.batch, docNo: p.state.report.docNo } } })
})
it('QA 승인 뒤 확인한 같은 사건 CAPA만 기존 목적지로 연결하며 추가 시작 API는 없다', async () => {
  const p = page('approve'); await p.workflow.approve()
  expect(p.navigate).toHaveBeenCalledWith(expect.objectContaining({ path: '/qa/monitoring', query: { code: '013', batch: '00851' } }))
  expect(p.actions.reload).not.toHaveBeenCalled(); expect(p.actions.approve).toHaveBeenCalledTimes(1)
})
it.each(['waiting', 'error', 'idle'])('확인된 승인 뒤 CAPA %s도 완료/실패 판정 없이 대시보드로 이동한다', async capaStatus => {
  const p = page('approve'); p.state.capaStatus = capaStatus; await p.workflow.approve(); expect(p.navigate).toHaveBeenCalledWith(expect.objectContaining({ path: '/qa/monitoring', state: { qaServerWorkflowFocus: { personId: 8, role: 'quality', incidentId: 2, code: '013', batch: '00851', stage: 'capa' } } }))
})
it.each(['uncertain', 'dirty', 'error'])('%s 상태는 확인된 문서와 입력을 유지하며 이동하지 않는다', async key => {
  const p = page(); p.state[key] = key === 'dirty' ? true : '확인 필요'; await p.workflow.submit(); expect(p.navigate).not.toHaveBeenCalled()
})
it('처리 중 계정/사건 변경 뒤 늦은 성공은 GET·이동을 만들지 않는다', async () => {
  const p = page(); let resolve; p.actions.submit.mockReturnValue(new Promise(done => { resolve = done }))
  const first = p.workflow.submit(); expect(p.workflow.submit()).toBe(first); p.change(); resolve(p.state.report); await first
  expect(p.actions.submit).toHaveBeenCalledTimes(1); expect(p.actions.reload).not.toHaveBeenCalled(); expect(p.navigate).not.toHaveBeenCalled()
})
it('저장 중 추가 입력과 최신 GET 오류는 자동 제출·이동으로 넘어가지 않는다', async () => {
  const p = page(); p.actions.reload.mockImplementation(async () => { p.state.dirty = true })
  await p.workflow.save(); expect(p.state.dirty).toBe(true); expect(p.navigate).not.toHaveBeenCalled()
  p.state.dirty = false; p.actions.reload.mockImplementation(async () => { p.state.error = '최신 조회 실패' }); await p.workflow.submit(); expect(p.navigate).not.toHaveBeenCalled()
})

it('이동 실패는 짧은 오류를 유지하며 승인/제출을 자동 반복하지 않는다', async () => {
  const p = page(); p.navigate.mockRejectedValue(new Error('route failure')); await p.workflow.submit()
  expect(p.state.error).toBe('화면을 이동하지 못했습니다.'); expect(p.actions.submit).toHaveBeenCalledTimes(1)
})

it('저장 진행 중 제출도 자신의 기존 handler를 호출하며 서로 다른 작업 Promise를 바꾸지 않는다', async () => {
  const p = page(); let resolve; p.actions.save.mockReturnValue(new Promise(done => { resolve = done }))
  const save = p.workflow.save(), submit = p.workflow.submit(); expect(submit).not.toBe(save)
  expect(p.actions.save).toHaveBeenCalledTimes(1); expect(p.actions.submit).toHaveBeenCalledTimes(1)
  resolve(p.state.report); await Promise.all([save, submit])
})

it('QA 승인 후 이동 실패도 승인 POST를 반복하지 않는다', async () => {
  const p = page('approve'); p.navigate.mockRejectedValue(new Error('navigation'))
  await p.workflow.approve()
  expect(p.actions.approve).toHaveBeenCalledTimes(1)
  expect(p.state.error).toBe('화면을 이동하지 못했습니다.')
})
