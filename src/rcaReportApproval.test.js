import { expect, it, vi } from 'vitest'
import { createRcaReportState, emptyRcaReportState } from './rcaReportState'
import { canApproveRcaReport, canEditRcaReport, readRcaReport } from './rcaReportData'
import { createRcaReportApi } from './rcaReportApi'
import { readCapaFinalReport } from './capaFinalReportData'
import { rcaApprovalNotice, rcaApprovalCapaNotice, rcaApprovalReflected } from './rcaReportApproval'
import { approvedRcaCapaTarget } from './rcaReportNavigation'
import { reportFieldPolicy } from './reportFieldPolicy'
import { rcaApprovalFixture, rcaApprovalCapaFixture } from '../tools/fixtures/rcaApproval'
const mapped = (status = 'RCA 보고서 검토 중', id = 2) => readRcaReport(rcaApprovalFixture(id, status), { incidentId: id })
const capa = (id = 2) => readCapaFinalReport(rcaApprovalCapaFixture(id), id)
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b }); return { promise, resolve, reject } }
const tick = () => new Promise(resolve => setTimeout(resolve, 0))
const error = status => Object.assign(new Error('fixture 오류'), { status })
async function setup() {
  const user = { key: 'qa:1', actor: 'quality', personId: 8, ready: true }, state = emptyRcaReportState(), invalidate = vi.fn()
  const api = { serverRcaReport: vi.fn().mockResolvedValue(mapped()), approveServerRcaReport: vi.fn().mockResolvedValue(mapped('CAPA 보고서 작성 중')),
    capaReport: vi.fn().mockResolvedValue(capa()), saveServerRcaReport: vi.fn(), submitServerRcaReport: vi.fn() }
  const actions = createRcaReportState(state, api, () => user, invalidate)
  await actions.open({ incidentId: 2 })
  api.serverRcaReport.mockReset().mockResolvedValueOnce(mapped()).mockResolvedValue(mapped('CAPA 보고서 작성 중'))
  return { user, state, api, actions, invalidate }
}
it('can_edit=false·can_approve=true QA는 본문이 잠겨도 승인하며 GET→POST→GET→CAPA GET을 한 번씩 수행한다', async () => {
  const s = await setup(), order = []
  expect(canEditRcaReport(s.state.report, s.user)).toBe(false); expect(canApproveRcaReport(s.state.report, s.user)).toBe(true)
  expect(reportFieldPolicy(s.state.report, 'quality', 'rca').rows.size).toBe(0)
  expect(s.actions.edit({ section: 2, key: '관찰된 문제', value: '침입' })).toBe(false)
  s.api.serverRcaReport.mockReset().mockImplementationOnce(async () => { order.push('GET'); return mapped() }).mockImplementationOnce(async () => { order.push('GET'); return mapped('CAPA 보고서 작성 중') })
  s.api.approveServerRcaReport.mockImplementation(async () => { order.push('APPROVE'); return mapped('CAPA 보고서 작성 중') })
  s.api.capaReport.mockImplementation(async () => { order.push('CAPA GET'); return capa() })
  const first = s.actions.approve(); expect(s.actions.approve()).toBe(first); await first
  expect(order).toEqual(['GET', 'APPROVE', 'GET', 'CAPA GET']); expect(s.state.capaStatus).toBe('ready')
  expect(s.api.saveServerRcaReport).not.toHaveBeenCalled(); expect(s.api.submitServerRcaReport).not.toHaveBeenCalled()
  expect(s.state.approvalReceipt).toBeTruthy(); expect(s.invalidate).toHaveBeenCalled()
})
it.each(['process', 'not-assigned', 'already-approved', 'not-ready', 'loading', 'blocked', 'uncertain'])('%s는 승인 호출을 차단한다', async reason => {
  const s = await setup()
  if (reason === 'process') s.user.actor = 'process'
  if (reason === 'not-assigned') s.state.report.serverRcaReport.can_approve = false
  if (reason === 'already-approved') { await s.actions.open({ incidentId: 2 }); await s.actions.open({ incidentId: 2 }) }
  if (reason === 'not-ready') s.user.ready = false
  if (reason === 'loading') s.state.loading = true
  if (reason === 'blocked') s.state.blocked = true
  if (reason === 'uncertain') s.state.uncertain = 'approve'
  // 화면 사본의 권한 변경만으로 기준 문서의 권한을 위조할 수 없다. 비담당자는 실제 응답으로 연다.
  if (reason === 'not-assigned') { const other = mapped(); other.serverRcaReport.can_approve = false; s.api.serverRcaReport.mockReset().mockResolvedValue(other); await s.actions.open({ incidentId: 2 }) }
  await s.actions.approve(); expect(s.api.approveServerRcaReport).not.toHaveBeenCalled()
})
it('최신 GET이 이미 승인·후속 단계이면 POST 없이 최신 상태를 보존한다', async () => {
  const s = await setup(); s.api.serverRcaReport.mockReset().mockResolvedValue(mapped('완료보고서 작성 중'))
  await s.actions.approve(); expect(s.api.approveServerRcaReport).not.toHaveBeenCalled(); expect(s.state.report.serverRcaReport.status).toBe('완료보고서 작성 중')
})
it('승인 후 GET이 더 뒤 단계여도 예상 CAPA 작성 상태로 되돌리지 않는다', async () => {
  const s = await setup(); s.api.serverRcaReport.mockReset().mockResolvedValueOnce(mapped()).mockResolvedValue(mapped('완료'))
  await s.actions.approve(); expect(s.state.report.serverRcaReport.status).toBe('완료'); expect(s.state.approvalReceipt.serverRcaReport.status).toBe('CAPA 보고서 작성 중')
})
it('승인 응답 뒤 오래된 GET은 확인한 문서를 덮지 않는다', async () => {
  const s = await setup(); s.api.serverRcaReport.mockReset().mockResolvedValue(mapped())
  await s.actions.approve(); expect(s.state.report.serverRcaReport.status).toBe('CAPA 보고서 작성 중'); expect(s.state.blocked).toBe(true)
  expect(s.api.capaReport).not.toHaveBeenCalled(); expect(s.state.error).toContain('승인 응답은 확인')
})
it.each([403, 404, 409, 422])('POST %s 뒤 GET으로 현재 상태를 확인하고 자동 재승인하지 않는다', async status => {
  const s = await setup(); s.api.approveServerRcaReport.mockRejectedValue(error(status)); await s.actions.approve()
  expect(s.state.error).toBeTruthy(); expect(rcaApprovalReflected(s.state.report)).toBe(true); expect(s.state.approvalReceipt).toBeNull()
  await s.actions.approve(); expect(s.api.approveServerRcaReport).toHaveBeenCalledTimes(1)
})
it.each([0, 408, 500, 503, 200, 204])('POST %s·콜백 오류 가정은 승인 반영과 요청 미확정·CAPA404를 분리한다', async status => {
  const s = await setup(); s.api.approveServerRcaReport.mockRejectedValue(error(status)); s.api.capaReport.mockRejectedValue(error(404))
  await s.actions.approve(); expect(s.state.uncertain).toBe('approve'); expect(s.state.approvalReceipt).toBeNull()
  expect(rcaApprovalReflected(s.state.report)).toBe(true); expect(s.state.capaStatus).toBe('waiting')
  expect(rcaApprovalNotice(s.state)).toBe('승인 처리 여부가 미확정입니다. 다시 불러와 주세요.')
  expect(rcaApprovalCapaNotice(s.state)).not.toContain('실패'); await s.actions.reload(); await s.actions.approve()
  expect(s.api.approveServerRcaReport).toHaveBeenCalledTimes(1)
})
it('미확정 후 상태가 검토 중 그대로여도 POST를 반복하지 않는다', async () => {
  const s = await setup(); s.api.serverRcaReport.mockReset().mockResolvedValue(mapped()); s.api.approveServerRcaReport.mockRejectedValue(error(0))
  await s.actions.approve(); await s.actions.reload(); await s.actions.approve()
  expect(s.state.report.serverRcaReport.status).toBe('RCA 보고서 검토 중'); expect(s.state.uncertain).toBe('approve'); expect(s.api.approveServerRcaReport).toHaveBeenCalledTimes(1)
})
it('POST와 확인 GET 모두 실패하면 이전 문서·미확정·입력을 보존한다', async () => {
  const s = await setup(); const before = JSON.stringify(s.state.report)
  s.api.serverRcaReport.mockReset().mockResolvedValueOnce(mapped()).mockRejectedValue(error(503)); s.api.approveServerRcaReport.mockRejectedValue(error(500))
  await s.actions.approve(); expect(JSON.stringify(s.state.report)).toBe(before); expect(s.state.uncertain).toBe('approve'); expect(s.api.capaReport).not.toHaveBeenCalled()
})
it.each([403, 404, 409, 0])('사전 GET %s 실패는 승인 POST 미전송으로 구분한다', async status => {
  const s = await setup(); s.api.serverRcaReport.mockReset().mockRejectedValue(error(status)); await s.actions.approve()
  expect(s.api.approveServerRcaReport).not.toHaveBeenCalled(); expect(s.state.uncertain).toBeNull(); expect(s.state.approvalAttempted).toBe(false)
})
it.each([403, 500, 0])('CAPA GET %s 오류를 RCA 승인 실패나 CAPA 분석 실패로 바꾸지 않는다', async status => {
  const s = await setup(); s.api.capaReport.mockRejectedValue(error(status)); await s.actions.approve()
  expect(s.state.approvalReceipt).toBeTruthy(); expect(s.state.capaStatus).toBe('error'); expect(s.state.uncertain).toBeNull()
  expect(rcaApprovalCapaNotice(s.state)).toBe('CAPA 보고서를 불러오지 못했습니다.'); expect(rcaApprovalReflected(s.state.report)).toBe(true)
})
it('CAPA404 후 보고서 재조회가 CAPA 조회나 승인을 자동 반복하지 않는다', async () => {
  const s = await setup(); s.api.capaReport.mockRejectedValueOnce(error(404)); await s.actions.approve()
  expect(s.state.capaStatus).toBe('waiting'); await s.actions.reload(); expect(s.state.capaStatus).toBe('waiting')
  expect(s.api.approveServerRcaReport).toHaveBeenCalledTimes(1); expect(s.api.capaReport).toHaveBeenCalledTimes(1)
  expect(s.state).not.toHaveProperty('capaRunStatus')
})
it.each(['incident', 'rca', 'product', 'batch', 'document'])('CAPA %s 식별자 불일치는 이동 가능한 문서로 표시하지 않는다', async key => {
  const s = await setup(), wrong = capa()
  if (key === 'incident') wrong.incident_id = 3
  if (key === 'rca') wrong.sections.plan.rca_no = 'RCA-other'
  if (key === 'product') wrong.sections.plan.product_code = '17'
  if (key === 'batch') wrong.sections.plan.batch_no = '717'
  if (key === 'document') wrong.sections.plan.capa_no = 'CAPA-other'
  s.api.capaReport.mockResolvedValue(wrong); await s.actions.approve(); expect(s.state.capaStatus).toBe('error'); expect(s.state.capa).toBeNull()
})
it('검증된 CAPA만 기존 사건 helper로 연결하고 목록 복귀 query를 보존한다', async () => {
  const s = await setup(); await s.actions.approve()
  const target = approvedRcaCapaTarget(s.state.report, s.state.capa, s.user, { to: { path: '/qa/reports', query: { offset: '20', opened: '2' } } })
  expect(target).toMatchObject({ path: '/qa/capa/incidents/2/report', query: { code: '013', batch: '00851' }, state: { qaReportOrigin: { incidentId: 2, personId: 8, query: { offset: '20', opened: '2' } } } })
  expect(approvedRcaCapaTarget(s.state.report, s.state.capa, { ...s.user, actor: 'process' }, {})).toBeNull()
})
it('승인 중 사건 전환 뒤 늦은 응답은 문서·CAPA·목록·목적지를 갱신하지 않는다', async () => {
  const s = await setup(), request = deferred(); s.api.approveServerRcaReport.mockReturnValue(request.promise)
  const approval = s.actions.approve(); await tick(); expect(s.actions.leave()).toBe(false)
  s.api.serverRcaReport.mockReset().mockResolvedValue(mapped('RCA 보고서 검토 중', 3)); await s.actions.open({ incidentId: 3 })
  request.resolve(mapped('CAPA 보고서 작성 중')); await approval
  expect(s.state.report.incidentId).toBe(3); expect(s.state.approvalReceipt).toBeNull(); expect(s.api.capaReport).not.toHaveBeenCalled(); expect(s.invalidate).not.toHaveBeenCalled()
})
it('계정 전환·이탈 뒤 CAPA 늦은 응답은 이동 링크를 만들지 않는다', async () => {
  const s = await setup(), request = deferred(); s.api.capaReport.mockReturnValue(request.promise)
  const approval = s.actions.approve(); await tick(); s.user.key = 'pro:2'; s.user.actor = 'process'; s.user.personId = 7
  await s.actions.open({ incidentId: 2 }); request.resolve(capa()); await approval
  expect(s.state.capa).toBeNull(); expect(s.state.capaStatus).toBe('idle')
  s.actions.dispose(); expect(s.state.report).toBeNull()
})
it('승인 POST 중 인증 중단·복구는 approve 미확정으로 보존하고 재전송하지 않는다', async () => {
  const s = await setup(), request = deferred(); s.api.approveServerRcaReport.mockReturnValue(request.promise)
  const approval = s.actions.approve(); await tick(); expect(s.state.postingOperation).toBe('approve')
  s.user.ready = false; s.user.key = 'recovery'; s.user.recoveryPersonId = 8; await s.actions.open({ incidentId: 2 })
  request.resolve(mapped('CAPA 보고서 작성 중')); await approval
  s.user.ready = true; s.user.key = 'qa:2'; delete s.user.recoveryPersonId; s.api.serverRcaReport.mockReset().mockResolvedValue(mapped('CAPA 보고서 작성 중'))
  await s.actions.open({ incidentId: 2 }); expect(s.state.uncertain).toBe('approve'); expect(s.state.approvalReceipt).toBeNull()
  await s.actions.approve(); expect(s.api.approveServerRcaReport).toHaveBeenCalledTimes(1)
})
it('미확정 인증 복구 GET도 실패하면 확인된 문서를 버리지 않는다', async () => {
  const s = await setup(), request = deferred(); s.api.approveServerRcaReport.mockReturnValue(request.promise)
  const approval = s.actions.approve(); await tick(); s.user.ready = false; s.user.key = 'recovery'; s.user.recoveryPersonId = 8
  await s.actions.open({ incidentId: 2 }); request.resolve(mapped('CAPA 보고서 작성 중')); await approval
  s.user.ready = true; s.user.key = 'qa:2'; delete s.user.recoveryPersonId; s.api.serverRcaReport.mockReset().mockRejectedValue(error(503))
  await s.actions.open({ incidentId: 2 }); expect(s.state.report.incidentId).toBe(2); expect(s.state.uncertain).toBe('approve'); expect(s.state.blocked).toBe(true)
})
it('사전 확인 중 인증이 중단되면 approve 미확정이나 POST 전송으로 바꾸지 않는다', async () => {
  const s = await setup(), request = deferred(); s.api.serverRcaReport.mockReset().mockReturnValue(request.promise)
  const approval = s.actions.approve(); s.user.ready = false; s.user.key = 'recovery'; s.user.recoveryPersonId = 8; await s.actions.open({ incidentId: 2 })
  request.resolve(mapped()); await approval; s.user.ready = true; s.user.key = 'qa:2'; delete s.user.recoveryPersonId
  s.api.serverRcaReport.mockReset().mockResolvedValue(mapped()); await s.actions.open({ incidentId: 2 })
  expect(s.state.uncertain).toBeNull(); expect(s.api.approveServerRcaReport).not.toHaveBeenCalled()
})
it('API는 쿠키 HTTP 계층에 본문 없는 승인만 위임하고 응답 식별자를 검증한다', async () => {
  const user = { ready: true, actor: 'quality', personId: 8 }, post = vi.fn().mockResolvedValue(rcaApprovalFixture(2, 'CAPA 보고서 작성 중'))
  const api = createRcaReportApi({ post }, () => user), signal = new AbortController().signal
  await api.approve(mapped(), { signal }); expect(post).toHaveBeenCalledWith('/rca/2/report/approve', undefined, { signal, expectedStatus: 200 })
  post.mockResolvedValueOnce(rcaApprovalFixture(3, 'CAPA 보고서 작성 중')); await expect(api.approve(mapped(), { signal })).rejects.toMatchObject({ writeUncertain: true })
  user.actor = 'process'; await expect(api.approve(mapped())).rejects.toThrow('권한'); expect(post).toHaveBeenCalledTimes(2)
})
it.each(['RCA 보고서 검토 중', 'RCA 보고서 작성 중'])('승인 응답이 %s이면 성공으로 바꾸지 않는다', async status => {
  const api = createRcaReportApi({ post: vi.fn().mockResolvedValue(rcaApprovalFixture(2, status)) }, () => ({ ready: true, actor: 'quality', personId: 8 }))
  await expect(api.approve(mapped())).rejects.toMatchObject({ writeUncertain: true })
})
it('미확정 후 GET으로 확인한 후속 상태도 오래된 재조회로 되돌리지 않는다', async () => {
  const s = await setup(); s.api.approveServerRcaReport.mockRejectedValue(error(500)); await s.actions.approve()
  expect(s.state.report.serverRcaReport.status).toBe('CAPA 보고서 작성 중')
  s.api.serverRcaReport.mockReset().mockResolvedValue(mapped()); await s.actions.reload()
  expect(s.state.report.serverRcaReport.status).toBe('CAPA 보고서 작성 중'); expect(s.state.uncertain).toBe('approve'); expect(s.state.error).toBeTruthy()
})
it('승인 후 CAPA 확인 GET 중 이탈은 연결만 정리하고 취소·재시작을 만들지 않는다', async () => {
  const s = await setup(), request = deferred(); s.api.capaReport.mockReturnValue(request.promise)
  const approval = s.actions.approve(); await tick(); s.actions.dispose(); request.resolve(capa()); await approval
  expect(s.state.report).toBeNull(); expect(s.state.capa).toBeNull(); expect(s.api.approveServerRcaReport).toHaveBeenCalledTimes(1)
})
it('완료 보고서를 처음 조회해도 승인 안내나 CAPA 조회 동작을 만들지 않는다', async () => {
  const s = await setup(); s.api.serverRcaReport.mockReset().mockResolvedValue(mapped('완료'))
  await s.actions.open({ incidentId: 2 })
  expect(rcaApprovalNotice(s.state)).toBe(''); expect(s.state.capaStatus).toBe('idle')
  expect(s.api.capaReport).not.toHaveBeenCalled(); expect(s.api.approveServerRcaReport).not.toHaveBeenCalled()
})

it('정상 승인/생성 대기의 내부 상태를 유지하되 메타 안내를 표시하지 않는다', () => {
  expect(rcaApprovalNotice({ approvalReceipt: {}, uncertain: null })).toBe('')
  expect(rcaApprovalCapaNotice({ capaStatus: 'waiting' })).toBe('')
  expect(rcaApprovalCapaNotice({ capaStatus: 'ready' })).toBe('')
})
