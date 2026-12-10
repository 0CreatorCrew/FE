import { expect, it, vi } from 'vitest'
import { qaTimelineRca } from './qaTimelineRca'
const state = (status = 'running') => {
  const run = { run_id: 'fixture-run', run_no: 4, status }
  return { loading: false, reload: vi.fn(), data: { real: true, code: '13', no: '851', incident: { incident_id: 3, status: 'RCA 진행 중' },
    rca: { snapshot: { incident_id: 3, run, steps: [{ stage: 1, text: '서버의 실제 단계' }], six_m: [] } },
    result: status === 'done' ? { incident_id: 3, batch: '851', focus: { product_code: '13' }, run, real: true } : null } }
}
it('단일 A 구독의 진행 snapshot과 완료 결과를 C 표현 계약으로 그대로 소비한다', () => {
  const running = state(), view = qaTimelineRca(running, { code: '13', batch: '851' })
  expect(view.remote.progress.snapshot).toBe(running.data.rca.snapshot); expect(view.remote.data).toBeNull()
  expect(view.remote.progress.snapshot.steps[0].text).toBe('서버의 실제 단계')
  view.remote.progress.reconnect(); expect(running.reload).toHaveBeenCalledOnce()
  const done = state('done'), completed = qaTimelineRca(done, { code: '13', batch: '851' })
  expect(completed.remote.data.result).toBe(done.data.result)
})
it('다른 선택·사건·실행의 늦은 결과를 보여주지 않는다', () => {
  const record = state('done')
  expect(qaTimelineRca(record, { batch: '717' })).toBeNull()
  record.data.result = { ...record.data.result, run: { ...record.data.result.run, run_no: 2 } }
  expect(qaTimelineRca(record, {}).remote.data).toBeNull()
  record.data.rca.snapshot.incident_id = 1
  expect(qaTimelineRca(record, {}).remote.error).toBeInstanceOf(Error)
})
