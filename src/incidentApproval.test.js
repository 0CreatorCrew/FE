import { afterEach, expect, it, vi } from 'vitest'
import { approvalResponse, incidentResponse, incidentTarget } from '../tools/fixtures/incidentReport'
import { createIncidentReportApi } from './incidentReportApi'
import { canApproveServerIncident, canEditServerIncident, readIncidentReport } from './incidentReportData'
import { incidentApprovalDestination, incidentApprovalNotice, readIncidentApproval, approvedIncidentSnapshot } from './incidentApproval'
import { ROLE } from './role'

const report = changes => readIncidentReport(incidentResponse(changes), incidentTarget)
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })
it('최초 승인은 can_edit·표시 상태와 독립된 공정 can_approve 권한을 사용한다', () => {
  const value = report({ can_edit: false, status_label: '임의 표시' })
  expect(canEditServerIncident(value, ROLE.PROCESS)).toBe(false)
  expect(canApproveServerIncident(value, ROLE.PROCESS)).toBe(true)
  expect(canApproveServerIncident(value, ROLE.QUALITY)).toBe(false)
  expect(canApproveServerIncident(report({ can_approve: false }), ROLE.PROCESS)).toBe(false)
  expect(canApproveServerIncident(report({ approved_at: approvalResponse().approved_at, can_approve: true }), ROLE.PROCESS)).toBe(false)
})
it('실제 사건 ID·본문 없음·202 계약으로 승인하고 별도 RCA 요청을 보내지 않는다', async () => {
  const fetch = vi.fn(async () => new Response(JSON.stringify(approvalResponse()), { status: 202 }))
  vi.stubGlobal('fetch', fetch)
  const api = createIncidentReportApi(undefined, () => ROLE.PROCESS), signal = new AbortController().signal
  expect(await api.approve(report(), { signal })).toMatchObject({ incidentId: 27, status: 'RCA 진행 중', rca: { run: { status: 'running' } } })
  expect(fetch).toHaveBeenCalledExactlyOnceWith('/api/v1/incidents/27/approve', expect.objectContaining({ method: 'POST', credentials: 'include', body: undefined }))
  const options = fetch.mock.calls[0][1]
  expect(options.headers['Content-Type']).toBeUndefined()
  expect(options.headers['X-Request-ID']).toBeTruthy()
})
it.each([ROLE.QUALITY, null])('%s는 서버 권한이 있어도 승인 transport에 도달하지 않는다', async actor => {
  const post = vi.fn(), api = createIncidentReportApi({ post }, () => actor)
  await expect(api.approve(report())).rejects.toThrow('권한')
  expect(post).not.toHaveBeenCalled()
})
it('승인된 RCA 실패 사건·잘못된 식별자·미리 취소된 요청은 전송하지 않는다', async () => {
  const post = vi.fn(), api = createIncidentReportApi({ post }, () => ROLE.PROCESS), signal = AbortSignal.abort()
  await expect(api.approve(report({ approved_at: approvalResponse().approved_at, status: 'RCA 진행 중', can_approve: true }))).rejects.toThrow('이미 승인')
  await expect(api.approve({ ...report(), incidentId: 717 })).rejects.toThrow()
  await expect(api.approve(report(), { signal })).rejects.toMatchObject({ name: 'AbortError' })
  expect(post).not.toHaveBeenCalled()
})
it.each([200, 204])('계약과 다른 %s 성공을 승인 성공으로 받지 않는다', async status => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(status === 204 ? null : JSON.stringify(approvalResponse()), { status })))
  await expect(createIncidentReportApi(undefined, () => ROLE.PROCESS).approve(report())).rejects.toMatchObject({ status })
})
it.each([
  { incident_id: 717 }, { approved_at: null }, { updated_at: 'invalid' }, { approver: null }, { rca: {} }, { rca_error: undefined },
  { rca: { incident_id: 28, run: approvalResponse().rca.run } },
  { rca: { incident_id: 27, run: { ...approvalResponse().rca.run, status: 'unknown' } } },
  { rca: { incident_id: 27, run: { ...approvalResponse().rca.run, run_id: 'not-a-uuid' } } },
])('불완전하거나 다른 사건의 202 응답을 거부한다: %j', changes => {
  expect(() => readIncidentApproval(approvalResponse(changes), 27)).toThrow('확인하지 못했습니다')
})
it('rca_error와 승인 유지·202의 실행 상태를 분리해 표시한다', () => {
  const failed = readIncidentApproval(approvalResponse({ rca: null, rca_error: '시작 실패' }), 27)
  expect(incidentApprovalNotice({ approval: failed })).toContain('승인은 반영됐지만 RCA를 시작하지 못했습니다')
  expect(incidentApprovalNotice({ approval: readIncidentApproval(approvalResponse(), 27) })).toBe('')
  expect(incidentApprovalNotice({ approvalUncertain: true })).toContain('다시 승인하지 말고')
})
it.each([401, 403, 404, 409, 422])('%s 오류 코드와 missing_fields를 공통 HTTP에서 보존한다', async status => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ detail: 'failure', code: 'rca_running', missing_fields: ['reported_at'] }), { status })))
  await expect(createIncidentReportApi(undefined, () => ROLE.PROCESS).approve(report())).rejects.toMatchObject({ status, code: 'rca_running', missingFields: ['reported_at'] })
})
it('취소를 무시하고 돌아온 승인 응답은 전달하지 않는다', async () => {
  const pending = Promise.withResolvers(), controller = new AbortController()
  const post = vi.fn(() => pending.promise), api = createIncidentReportApi({ post }, () => ROLE.PROCESS)
  const task = api.approve(report(), { signal: controller.signal })
  controller.abort(); pending.resolve(approvalResponse())
  await expect(task).rejects.toMatchObject({ name: 'AbortError' })
})
it('timeout은 반영 여부를 모르는 status=0으로 처리하고 transport에서 재시도하지 않는다', async () => {
  vi.useFakeTimers()
  const fetch = vi.fn((url, options) => new Promise((resolve, reject) => options.signal.addEventListener('abort', () => reject(options.signal.reason))))
  vi.stubGlobal('fetch', fetch)
  const task = createIncidentReportApi(undefined, () => ROLE.PROCESS).approve(report())
  const check = expect(task).rejects.toMatchObject({ status: 0 })
  await vi.advanceTimersByTimeAsync(15000); await check
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('확인된 정상 승인만 기존 제품·배치 대시보드 helper로 이동하고 별도 RCA 시작은 하지 않는다', () => {
  const approval = readIncidentApproval(approvalResponse(), 27)
  const state = { approval, report: approvedIncidentSnapshot(report(), approval), error: '', needsRefresh: false }
  expect(incidentApprovalDestination(state, ROLE.PROCESS)).toEqual({ path: '/monitoring', query: { code: '0017', batch: 'LOT-0007' }, state: { processApprovalRcaFocus: { incidentId: 27, code: '0017', batch: 'LOT-0007' } } })
  expect(incidentApprovalNotice(state)).toBe('')
  for (const change of [{ approvalUncertain: true }, { needsRefresh: true }, { error: 'GET 실패' }, { report: { ...state.report, incidentId: 999 } },
    { approval: { ...approval, rcaError: '실패' } }, { approval: { ...approval, rca: null } }, { approval: { ...approval, rca: { run: { status: 'failed' } } } }]) {
    expect(incidentApprovalDestination({ ...state, ...change }, ROLE.PROCESS)).toBeNull()
  }
  expect(incidentApprovalDestination(state, ROLE.QUALITY)).toBeNull()
})
