import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules() })
it.each([['', false], ['monitoring,yieldHistory', false], ['incidentReport', true], ['saveIncidentReport', true], ['all', true]])('%s 모드는 발생보고서 GET·PATCH·최초 승인을 함께 전환한다', async (mode, expected) => {
  vi.stubEnv('VITE_API_REAL', mode)
  expect((await import('./incidentReportConfig')).REAL_INCIDENT_REPORT).toBe(expected)
})
it('실제 수율 카드의 사건·제품·배치·문서로 공정·QA 경로를 만들고 잘못된 사건은 연결하지 않는다', async () => {
  vi.stubEnv('VITE_API_REAL', 'incidentReport')
  const { serverIncidentTarget } = await import('./incidentReportNavigation')
  const card = { real: true, code: '0017', no: 'LOT-007', incident: { incident_id: 27, incident_no: 'INC-27' } }
  const route = { path: '/monitoring/history', query: { code: '0017', from: '2020-01-01', to: '2020-12-31' } }
  for (const quality of [false, true]) {
    const target = serverIncidentTarget(card, route, quality)
    expect(target).toMatchObject({ path: `${quality ? '/qa' : ''}/reports/incidents/27/incident`, query: { code: '0017', batch: 'LOT-007', docNo: 'INC-27' } })
    expect(target.state.incidentReportOrigin.query).toEqual(route.query)
  }
  expect(serverIncidentTarget({ ...card, incident: null }, route)).toBeNull()
  expect(serverIncidentTarget({ ...card, incident: { incident_id: 'bad' } }, route)).toBeNull()
})
