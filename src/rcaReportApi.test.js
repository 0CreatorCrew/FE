import { expect, it, vi } from 'vitest'
import { createRcaReportApi } from './rcaReportApi'
import { readRcaReport } from './rcaReportData'
import { rcaReportFixture } from '../tools/fixtures/rcaReport'
const session = () => ({ ready: true, actor: 'process', personId: 7 })
const mapped = () => readRcaReport(rcaReportFixture(), { incidentId: 2 })
it('GET·차이 PATCH·본문 없는 submit POST만 계약 경로로 호출한다', async () => {
  const body = rcaReportFixture(), transport = { get: vi.fn().mockResolvedValue(body), patch: vi.fn().mockResolvedValue(body), post: vi.fn().mockResolvedValue({ ...body, status: 'RCA 보고서 검토 중', can_edit: false, can_submit: false }) }
  const api = createRcaReportApi(transport, session), signal = new AbortController().signal
  const base = await api.read({ incidentId: 2 }, { signal }), report = mapped(); report.sections[1].rows[0].v = '새 문제'
  await api.save({ base, report }, { signal }); await api.submit(base, { signal })
  expect(transport.get).toHaveBeenCalledWith('/rca/2/report', undefined, { signal })
  expect(transport.patch).toHaveBeenCalledWith('/rca/2/report', { fields: { observed_problem: '새 문제' } }, { signal, expectedStatus: 200 })
  expect(transport.post).toHaveBeenCalledWith('/rca/2/report/submit', undefined, { signal, expectedStatus: 200 })
  expect(typeof api.approve).toBe('function')
})
it('무변경 저장은 네트워크 요청을 만들지 않는다', async () => {
  const transport = { patch: vi.fn() }, api = createRcaReportApi(transport, session), base = mapped()
  expect(await api.save({ base, report: structuredClone(base) })).toBeNull(); expect(transport.patch).not.toHaveBeenCalled()
})
it.each([403, 404, 409, 422, 0])('실제 %s 오류를 mock 보고서로 바꾸거나 쓰기를 반복하지 않는다', async status => {
  const error = Object.assign(new Error('오류'), { status }), transport = { get: vi.fn().mockRejectedValue(error) }
  await expect(createRcaReportApi(transport, session).read({ incidentId: 2 })).rejects.toBe(error)
  expect(transport.get).toHaveBeenCalledTimes(1)
})
it('다른 문서의 저장·제출 응답은 미확정으로 남기며 성공으로 바꾸지 않는다', async () => {
  const body = rcaReportFixture(3), transport = { patch: vi.fn().mockResolvedValue(body), post: vi.fn().mockResolvedValue(body) }, api = createRcaReportApi(transport, session)
  const base = mapped(), report = mapped(); report.sections[1].rows[0].v = '변경'
  await expect(api.save({ base, report })).rejects.toMatchObject({ writeUncertain: true })
  await expect(api.submit(base)).rejects.toMatchObject({ writeUncertain: true })
})
it('취소·QA·필수값 부족은 제출을 전송하지 않는다', async () => {
  const transport = { post: vi.fn(), get: vi.fn() }, controller = new AbortController(); controller.abort()
  await expect(createRcaReportApi(transport, session).read({ incidentId: 2 }, { signal: controller.signal })).rejects.toBeDefined()
  await expect(createRcaReportApi(transport, () => ({ ...session(), actor: 'quality' })).submit(mapped())).rejects.toThrow('권한')
  const base = mapped(); base.serverRcaReport.missing_fields = ['qa_id']
  await expect(createRcaReportApi(transport, session).submit(base)).rejects.toThrow('필수')
  expect(transport.post).not.toHaveBeenCalled(); expect(transport.get).not.toHaveBeenCalled()
})
it('200이어도 작성 중·편집 허용 상태라면 제출 성공으로 판정하지 않는다', async () => {
  const transport = { post: vi.fn().mockResolvedValue(rcaReportFixture()) }
  await expect(createRcaReportApi(transport, session).submit(mapped())).rejects.toMatchObject({ writeUncertain: true })
})
