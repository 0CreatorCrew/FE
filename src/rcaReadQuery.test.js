import { expect, it, vi } from 'vitest'
import { loadRcaRead } from './rcaReadQuery'
import { rcaResultNotice } from './rcaReadContract'
const result = (status = 'done', run_id = '12345678-1234-1234-1234-123456789abc') => ({ incident_id: 1, rca_id: 7, rcaNo: 'RCA', batch: '717', run: { run_id, run_no: 1, status } })
const options = () => ({ signal: new AbortController().signal })
it('결과 화면은 결과 GET만 읽고 근거·보고서·분석 시작을 호출하지 않는다', async () => {
  const api = { rcaResult: vi.fn().mockResolvedValue(result()), rcaEvidence: vi.fn(), start: vi.fn(), report: vi.fn() }
  await expect(loadRcaRead(api, { id: 1 }, options())).resolves.toMatchObject({ result: result(), evidence: null })
  expect(api.rcaResult).toHaveBeenCalledTimes(1)
  expect(api.rcaEvidence).not.toHaveBeenCalled(); expect(api.start).not.toHaveBeenCalled(); expect(api.report).not.toHaveBeenCalled()
})
it.each(['running', 'failed', 'cancelled'])('%s 결과를 완료로 간주하거나 근거 조회로 우회하지 않는다', async status => {
  const api = { rcaResult: vi.fn().mockResolvedValue(result(status)), rcaEvidence: vi.fn() }
  const read = await loadRcaRead(api, { id: 1, category: 'method' }, options())
  expect(rcaResultNotice(read.result)).not.toBe(''); expect(read.evidence).toBeNull(); expect(api.rcaEvidence).not.toHaveBeenCalled()
})
it('실행 기록 없는 기존 저장 결과는 기록을 만들지 않고 읽는다', async () => {
  const api = { rcaResult: vi.fn().mockResolvedValue({ ...result(), run: null }), rcaEvidence: vi.fn().mockResolvedValue({ rows: [] }) }
  const read = await loadRcaRead(api, { id: 1, category: 'material' }, options())
  expect(read.result.run).toBeNull(); expect(read.evidence).toEqual({ rows: [] }); expect(rcaResultNotice(read.result)).toBe('')
})
it('근거 앞뒤의 실행이 바뀌면 다른 실행과 섞지 않고 재시도를 요구한다', async () => {
  const api = { rcaResult: vi.fn().mockResolvedValueOnce(result()).mockResolvedValueOnce(result('running', 'new-run')), rcaEvidence: vi.fn().mockResolvedValue({}) }
  await expect(loadRcaRead(api, { id: 1, category: 'method' }, options())).rejects.toThrow('실행이 변경')
})
it('근거를 받는 동안 취소됐으면 추가 결과 조회를 보내지 않는다', async () => {
  const controller = new AbortController()
  const api = { rcaResult: vi.fn().mockResolvedValue(result()), rcaEvidence: vi.fn(async () => { controller.abort(); return {} }) }
  await expect(loadRcaRead(api, { id: 1, category: 'method' }, { signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' })
  expect(api.rcaResult).toHaveBeenCalledTimes(1)
})
it('잘못된 범주는 서버 요청 전에 실패한다', async () => {
  const api = { rcaResult: vi.fn() }
  await expect(loadRcaRead(api, { id: 1, category: 'wrong' }, options())).rejects.toThrow('6M 범주')
  expect(api.rcaResult).not.toHaveBeenCalled()
})
it.each([null, { run_id: 'old', run_no: 1, status: 'done' }])('done 후 결과의 실행 정보가 부족하거나 다르면 근거와 결합하지 않는다', async run => {
  const expectedRun = result().run
  const api = { rcaResult: vi.fn().mockResolvedValue({ ...result(), run }), rcaEvidence: vi.fn() }
  await expect(loadRcaRead(api, { id: 1, category: 'method', expectedRun }, options())).rejects.toThrow('일치하지')
  expect(api.rcaEvidence).not.toHaveBeenCalled()
})
