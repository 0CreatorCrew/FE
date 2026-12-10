import { expect, it } from 'vitest'
import { rcaDashboardIdentity, rcaDashboardResult } from './rcaDashboard'
const card = status => ({ current: true, data: { real: true, code: '013', no: '00851', incident: { incident_id: 2, status } } })
it.each(['RCA 진행 중', 'RCA 보고서 작성 중', 'RCA 보고서 검토 중', 'CAPA 보고서 작성 중', '완료'])('%s의 실제 선택 사건만 기존 실행 구독 대상으로 사용한다', status => {
  expect(rcaDashboardIdentity(card(status), { code: '013', batch: '00851' })).toEqual({ incidentId: 2, code: '013', batch: '00851' })
})
it('승인 전·없는 사건·다른 배치·로딩/오류에는 events와 결과 요청 대상을 만들지 않는다', () => {
  for (const value of [card('발생보고서 확인 중'), null, { ...card('RCA 진행 중'), current: false }, { ...card('RCA 진행 중'), loading: true }, { ...card('RCA 진행 중'), error: new Error('실패') }])
    expect(rcaDashboardIdentity(value)).toBeNull()
  expect(rcaDashboardIdentity(card('RCA 진행 중'), { batch: '717' })).toBeNull()
  expect(rcaDashboardIdentity(card('RCA 진행 중'), { code: '13' })).toBeNull()
})
it('결과의 사건·제품·배치 불일치를 숨기고 원본과 실행 식별자를 보존한다', () => {
  const identity = rcaDashboardIdentity(card('완료')), result = { incident_id: 2, batch: '00851', focus: { product_code: '013' }, run: { run_id: 'server-run', run_no: 1, status: 'done' } }
  const before = structuredClone(result)
  expect(rcaDashboardResult(result, identity)).toBe(result)
  for (const patch of [{ incident_id: 1 }, { batch: '851' }, { focus: { product_code: '17' } }]) expect(rcaDashboardResult({ ...result, ...patch }, identity)).toBeNull()
  expect(result).toEqual(before)
})
