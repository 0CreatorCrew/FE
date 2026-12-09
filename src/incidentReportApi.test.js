import { expect, it, vi } from 'vitest'
import { createIncidentReportApi } from './incidentReportApi'
import { incidentAssessment } from './incidentReportData'
import { incidentResponse, incidentTarget } from '../tools/fixtures/incidentReport'
import { ROLE } from './role'

it('실제 사건 ID 경로와 취소 신호를 사용하며 무변경 저장은 PATCH하지 않는다', async () => {
  const transport = { get: vi.fn(async () => incidentResponse()), patch: vi.fn(async () => incidentResponse()) }
  const api = createIncidentReportApi(transport, () => ROLE.PROCESS), options = { signal: new AbortController().signal }
  const base = await api.read(incidentTarget, options), report = structuredClone(base)
  expect(await api.save({ base, report }, options)).toBeNull()
  expect(transport.patch).not.toHaveBeenCalled()
  incidentAssessment(report).v = '변경'
  await api.save({ base, report }, options)
  expect(transport.get).toHaveBeenCalledWith('/incidents/27/report', undefined, options)
  expect(transport.patch).toHaveBeenCalledExactlyOnceWith('/incidents/27/report', { initial_assessment: '변경' }, options)
})
it('배치 직접 진입도 실제 card의 사건을 확인하고 배치 번호를 사건 ID로 사용하지 않는다', async () => {
  const get = vi.fn().mockResolvedValueOnce({ product_code: '0017', batch_no: 'LOT-0007', incident: { incident_id: 27, incident_no: 'INC-SERVER-27' } }).mockResolvedValueOnce(incidentResponse())
  const api = createIncidentReportApi({ get }, () => ROLE.PROCESS)
  expect((await api.read({ batch: 'LOT-0007', code: '0017' })).incidentId).toBe(27)
  expect(get.mock.calls.map(c => c[0])).toEqual(['/batches/LOT-0007/card', '/incidents/27/report'])
})
it('없는 사건과 다른 제품 응답은 다른 문서를 요청하지 않는다', async () => {
  const get = vi.fn(async () => ({ product_code: '0017', batch_no: 'LOT-0007', incident: null }))
  const api = createIncidentReportApi({ get }, () => ROLE.PROCESS)
  await expect(api.read({ batch: 'LOT-0007' })).rejects.toMatchObject({ status: 404 })
  await expect(api.read({ batch: 'LOT-0007', code: '0013' })).rejects.toThrow('일치')
  expect(get).toHaveBeenCalledTimes(2)
  await expect(api.read({})).rejects.toMatchObject({ status: 404 })
})

it('취소를 무시한 PATCH 응답은 저장 성공으로 전달하지 않는다', async () => {
  const pending = Promise.withResolvers(), control = new AbortController()
  const transport = { get: vi.fn(async () => incidentResponse()), patch: vi.fn(() => pending.promise) }
  const api = createIncidentReportApi(transport, () => ROLE.PROCESS), base = await api.read(incidentTarget), report = structuredClone(base)
  incidentAssessment(report).v = '입력'
  const saving = api.save({ base, report }, { signal: control.signal })
  control.abort(); pending.resolve(incidentResponse())
  await expect(saving).rejects.toMatchObject({ name: 'AbortError' })
})
