import { expect, it, vi } from 'vitest'
import { createRcaIncidents, rcaIncidentRow } from './rcaIncidents'

const incident = (id, batch, status, label = '작성 전') => ({ incident_id: id, batch_no: batch, product_code: '13', incident_type_label: '수율 일탈', status,
  updated_at: '2026-12-10T19:38:53+09:00', documents: [{ kind: 'rca', status_label: label }] })

it('RCA 단계에 들어서지 않은 사건은 목록에 넣지 않는다', () => {
  expect(rcaIncidentRow(incident(1, '851', '발생보고서 확인 중'))).toBeNull()
  expect(rcaIncidentRow(incident(1, '851', '발생보고서 작성 중'))).toBeNull()
})

it('사건 상태를 분석 중, 실패, 분석 끝, 종결로 가른다', () => {
  expect(rcaIncidentRow(incident(2, '851', 'RCA 진행 중'))).toMatchObject({ id: 2, batch: '851', code: '13', state: 'running', to: '/rca/incidents/2' })
  expect(rcaIncidentRow(incident(2, '851', 'RCA 진행 중', 'RCA 분석 실패')).state).toBe('failed')
  expect(rcaIncidentRow(incident(3, '852', 'RCA 보고서 작성 중')).state).toBe('done')
  expect(rcaIncidentRow(incident(1, '716', '완료', '승인 완료')).state).toBe('closed')
})

it('결과가 있는 사건만 원인 후보를 읽고, 읽지 못해도 줄은 남긴다', async () => {
  const get = vi.fn(async (path) => {
    if (path === '/incidents') return { items: [incident(2, '851', 'RCA 진행 중'), incident(1, '716', '완료'), incident(3, '852', 'RCA 보고서 작성 중'), incident(4, '853', '발생보고서 확인 중')] }
    if (path === '/rca/1') return { cause_candidates: [{ title: '혼합분말 개방 대기' }] }
    throw new Error('없음')
  })
  const list = createRcaIncidents({ get })
  await list.load({ causes: true })
  expect(list.rows.map((r) => [r.batch, r.cause])).toEqual([['851', ''], ['716', '혼합분말 개방 대기'], ['852', '']])
  expect(get.mock.calls.map((c) => c[0])).toEqual(['/incidents', '/rca/1', '/rca/3'])
  expect(list).toMatchObject({ loading: false, loaded: true, failed: false })
  // 옆 메뉴처럼 원인 없이 다시 읽어도 앞에서 읽은 원인은 남는다
  get.mockClear()
  await list.load()
  expect(get.mock.calls.map((c) => c[0])).toEqual(['/incidents'])
  expect(list.rows[1].cause).toBe('혼합분말 개방 대기')
})

it('목록을 받지 못하면 실패로 두고 앞의 줄은 지우지 않는다', async () => {
  const get = vi.fn().mockResolvedValueOnce({ items: [incident(1, "716", "완료")] }).mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('끊김'))
  const list = createRcaIncidents({ get })
  await list.load({ causes: true })
  await list.load()
  expect(list.failed).toBe(true)
  expect(list.rows).toHaveLength(1)
})

it('원인까지 읽는 요청이 뒤에 온 요청에 밀려도 원인 읽기는 이어받는다', async () => {
  const get = vi.fn(async (path) => path === '/incidents' ? { items: [incident(1, '716', '완료')] } : { cause_candidates: [{ title: '혼합분말 개방 대기' }] })
  const list = createRcaIncidents({ get })
  await Promise.all([list.load({ causes: true }), list.load()])
  expect(list.rows[0].cause).toBe('혼합분말 개방 대기')
})


it('717은 목록과 이력의 공통 공급에서 제외하고 원인 조회도 하지 않는다', async () => {
  expect(rcaIncidentRow(incident(1, '717', '완료'))).toBeNull()
  const get = vi.fn(async () => ({ items: [incident(1, '717', '완료'), incident(9, '851', 'RCA 진행 중')] }))
  const list = createRcaIncidents({ get })
  await list.load({ causes: true })
  expect(list.rows.map(row => row.batch)).toEqual(['851'])
  expect(get).toHaveBeenCalledTimes(1)
})
