import { expect, it } from 'vitest'
import { withYieldRca, yieldRcaIncident } from './yieldRcaCard'
const card = () => ({ real: true, code: '13', no: '851', glance: { y: 94.002, limit: 95 }, actions: { approve: false }, incident: { incident_id: 3, status: 'RCA 진행 중' }, workflow: { stages: [{ id: 'rca', state: 'current' }] } })
const result = () => ({ real: true, incident_id: 3, rca_id: 9, batch: '851', focus: { product_code: '13' }, run: null, six: ['real6M'], steps: [], cards: [] })
const reader = data => ({ data: data && { result: data }, loading: false, error: null, progress: { snapshot: null, error: null } })
it('서버 제품·배치·사건 결과만 결합하고 하한 미달 값과 권한을 보존한다', () => {
  const c = card(), r = result(), joined = withYieldRca(c, reader(r), true)
  expect(joined.result).toBe(r); expect(joined.six).toEqual(['real6M'])
  expect(joined.glance).toBe(c.glance); expect(joined.actions).toBe(c.actions)
})
it.each([{ incident_id: 851 }, { batch: '717' }, { focus: { product_code: '17' } }])('다른 식별자 결과 %j를 현재 카드에 섞지 않는다', wrong => {
  const joined = withYieldRca(card(), reader({ ...result(), ...wrong }), true)
  expect(joined.result).toBeNull(); expect(joined.rca.error.message).toContain('일치하지')
})
it('사건 연결이 없거나 승인 전이면 RCA를 요청하지 않는다', () => {
  expect(yieldRcaIncident({ ...card(), incident: null })).toBeNull()
  expect(yieldRcaIncident({ ...card(), incident: { incident_id: 3, status: '발생보고서 확인 중' }, workflow: null })).toBeNull()
})
it.each(['running', 'failed', 'cancelled'])('%s 실행을 완료 결과로 표시하지 않는다', status => {
  const r = reader(result()); r.progress.snapshot = { incident_id: 3, run: { status }, six_m: [], steps: [] }
  const joined = withYieldRca(card(), r, true)
  expect(joined.result).toBeNull(); expect(joined.rca.running).toBe(status === 'running')
  if (status !== 'running') expect(joined.rca.notice).toBeTruthy()
})

it('현재 BE RCA DTO에 제품 코드가 없어도 검증된 카드의 사건·배치 연결을 사용한다', () => {
  const r = result(); r.focus = { batch_no: '851' }
  expect(withYieldRca(card(), reader(r), true).result).toBe(r)
})
