import { afterEach, expect, it, vi } from 'vitest'
import { incidentResponse } from '../tools/fixtures/incidentReport'
import { rcaReportFixture } from '../tools/fixtures/rcaReport'
import { rcaApprovalFixture } from '../tools/fixtures/rcaApproval'

const legacy = ['batchCase', 'rca', 'rcaSources', 'rcaRuns', 'reportList', 'rcaReport', 'notifications', 'ask']
const dedicated = ['monitoring', 'yieldHistory', 'incidentReport', 'capaEffectiveness', 'capaActions', 'capaAction',
  'capaReport', 'approveCapaReport', 'completionReport', 'saveCapaEffectiveness', 'approveCapaEffectiveness',
  'saveCompletionReport', 'approveCompletionReport']
const argument = name => name === 'ask' ? 'Batch 851 수율' : 851
async function setup(selection, modes = {}) {
  vi.stubEnv('VITE_API_REAL', selection)
  vi.stubEnv('VITE_NOTIFICATION_API', 'mock')
  vi.stubEnv('VITE_RCA_READ_API', 'mock')
  vi.stubEnv('VITE_RCA_REPORT_API', 'mock')
  for (const [name, value] of Object.entries(modes)) vi.stubEnv(name, value)
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() })
  const fetch = vi.fn(() => { throw new Error('예상하지 않은 transport 호출') })
  vi.stubGlobal('fetch', fetch)
  const { api } = await import('./api')
  expect(fetch).not.toHaveBeenCalled() // 선택만으로 import·요청이 실패하지 않는다.
  return { api, fetch }
}
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules() })

it.each(legacy)('%s 개별 real은 import 후 호출 시 거부하며 HTTP·mock 대체가 없다', async name => {
  const { api, fetch } = await setup(name)
  await expect(api[name](argument(name))).rejects.toThrow('이 구형 기능의 실제 서버 연결은 지원하지 않습니다')
  expect(fetch).not.toHaveBeenCalled()
})
it('all도 8개 구형 호출을 모두 거부하고 HTTP·null·빈 응답으로 숨기지 않는다', async () => {
  const { api, fetch } = await setup('all')
  for (const name of legacy) await expect(api[name](argument(name))).rejects.toThrow('이 구형 기능의 실제 서버 연결은 지원하지 않습니다')
  expect(fetch).not.toHaveBeenCalled()
})
it.each(['', 'monitoring'])('미선택 또는 관련 없는 real=%s는 8개 기존 mock 계약을 유지한다', async mode => {
  vi.useFakeTimers()
  const { api, fetch } = await setup(mode)
  const pending = Promise.all(legacy.map(name => api[name](argument(name))))
  await vi.dynamicImportSettled()
  await vi.runAllTimersAsync()
  const [card, rca, sources, runs, list, report, notices, answer] = await pending
  expect(card.glance.press).toBe('타정기 2')
  expect(rca).toMatchObject({ batch: 851, code: 13 })
  expect(sources).toMatchObject({ batch: 851, code: 13 })
  expect(runs[0]).toMatchObject({ batch: 850, id: 'r850-1' })
  expect(Array.isArray(list.rows)).toBe(true)
  expect(report).toMatchObject({ batch: 851, code: 13 })
  expect(notices[0]).toMatchObject({ id: 'n-851', kind: 'deviation' })
  expect(answer).toMatchObject({ text: expect.any(String), sources: expect.any(Array) })
  expect(fetch).not.toHaveBeenCalled()
})

it.each(['', 'all'])('%s는 별도 모드·개별 CAPA 키를 자동 활성화하지 않는다', async mode => {
  const { api, fetch } = await setup(mode)
  for (const name of ['notificationPage', 'notificationUnreadCount', 'readNotification', 'notificationEvents',
    'rcaResult', 'rcaEvidence', 'rcaEvents', 'serverRcaReport', 'saveServerRcaReport', 'submitServerRcaReport', 'approveServerRcaReport',
    ...dedicated.filter(name => !['monitoring', 'yieldHistory', 'incidentReport'].includes(name))]) {
    await expect(api[name](27)).rejects.toThrow('준비되지')
  }
  expect(fetch).not.toHaveBeenCalled()
})

// 경계 선택이 전용 함수의 transport까지 가는 것을 막지 않는지 확인한다.
// 성공 DTO 변환·권한 검증·스트림 프레임 처리는 각 전용 API의 기존 계약 테스트도 함께 실행한다.
it.each([legacy.join(','), 'all'])('구형 %s와 전용 키·모드가 공존해도 전용 메서드·경로·본문을 보존한다', async mode => {
  const { api: real, fetch } = await setup([mode, ...dedicated].join(','), {
    VITE_AUTH_MODE: 'real', VITE_REPORT_QUERY_MODE: 'real', VITE_NOTIFICATION_API: 'real',
    VITE_RCA_READ_API: 'real', VITE_RCA_REPORT_API: 'real',
  })
  const { auth } = await import('./auth'), { role } = await import('./role')
  auth.user = { personId: 7, role: 'process' }; auth.status = 'ready'; role.value = 'process'
  for (const name of legacy) await expect(real[name](argument(name))).rejects.toThrow('구형 기능')
  expect(fetch).not.toHaveBeenCalled()
  fetch.mockImplementation(async () => new Response(JSON.stringify({ detail: 'transport 대역 실패' }), { status: 503 }))
  const { readIncidentReport } = await import('./incidentReportData')
  const { readRcaReport } = await import('./rcaReportData')
  const incident = readIncidentReport(incidentResponse(), { incidentId: 27 }), incidentEdit = structuredClone(incident)
  incidentEdit.sections[3].rows[0].v = '수정 의견'
  const report = readRcaReport(rcaReportFixture(), { incidentId: 2 }), reportEdit = structuredClone(report)
  reportEdit.sections[1].rows[0].v = '수정 문제'
  const cases = [
    ['login', [{ username: 'fixture', password: 'fixture-only' }], 'POST', '/auth/login', { login_id: 'fixture', password: 'fixture-only' }],
    ['authStatus', [], 'GET', '/auth/status'], ['currentUser', [], 'GET', '/users/me'], ['logout', [], 'POST', '/auth/logout'],
    ['yieldProducts', [], 'GET', '/products?limit=100&offset=0'],
    ['monitoring', [{ code: '13' }], 'GET', '/campaigns/active?product_code=13'],
    ['yieldHistory', [{ code: '17', span: 0 }], 'GET', '/campaigns/history?product_code=17&period=all'],
    ['yieldBatchCard', [{ code: '17', batch: '717' }], 'GET', '/batches/717/card'],
    ['incidents', [{}], 'GET', '/incidents?pending_only=false&sort=updated_at&order=desc&limit=20&offset=0'], ['incidentSummary', [], 'GET', '/incidents/summary'],
    ['products', [], 'GET', '/products'],
    ['notificationPage', [], 'GET', '/notifications'], ['notificationUnreadCount', [], 'GET', '/notifications/unread-count'],
    ['readNotification', [41], 'POST', '/notifications/41/read'],
    ['incidentReport', [{ incidentId: 27 }], 'GET', '/incidents/27/report'],
    ['saveIncidentReport', [{ base: incident, report: incidentEdit }], 'PATCH', '/incidents/27/report', { initial_assessment: '수정 의견' }],
    ['approveIncidentReport', [incident], 'POST', '/incidents/27/approve'],
    ['rcaResult', [27], 'GET', '/rca/27'], ['rcaEvidence', [27, 'method', { incident_id: 27 }], 'GET', '/rca/27/evidence?category_6m=%EB%B0%A9%EB%B2%95'],
    ['serverRcaReport', [{ incidentId: 2 }], 'GET', '/rca/2/report'],
    ['saveServerRcaReport', [{ base: report, report: reportEdit }], 'PATCH', '/rca/2/report', { fields: { observed_problem: '수정 문제' } }],
    ['submitServerRcaReport', [report], 'POST', '/rca/2/report/submit'],
    ['capaEffectiveness', [27], 'GET', '/capa/27/effectiveness'], ['capaActions', [27], 'GET', '/capa/27/actions'],
    ['capaAction', [27, 'CA-R4-01'], 'GET', '/capa/27/actions/CA-R4-01'],
    ['saveCapaEffectiveness', [27, { review_opinion: '의견' }], 'PATCH', '/capa/27/effectiveness', { review_opinion: '의견' }],
    ['approveCapaEffectiveness', [27], 'POST', '/capa/27/effectiveness/approve'],
    ['capaReport', [27], 'GET', '/capa/27'], ['approveCapaReport', [27], 'POST', '/capa/27/report/approve'],
    ['completionReport', [27], 'GET', '/completion/27'],
    ['saveCompletionReport', [27, { qa_review_comment: '의견' }], 'PATCH', '/completion/27', { qa_review_comment: '의견' }],
    ['approveCompletionReport', [27], 'POST', '/completion/27/approve'],
    ['notificationEvents', [{ onEvent: vi.fn() }], 'GET', '/notifications/events'],
    ['incidentEvents', [{ onChange: vi.fn() }], 'GET', '/incidents/events'],
    ['rcaEvents', [27, vi.fn()], 'GET', '/rca/27/events'],
  ]
  for (const [name, args, method, path, body] of cases) {
    const qaWrite = ['saveCapaEffectiveness', 'approveCapaEffectiveness', 'approveCapaReport', 'saveCompletionReport', 'approveCompletionReport', 'saveCapaPlan', 'approveCapaPlan'].includes(name)
    auth.user = { personId: qaWrite ? 8 : 7, role: qaWrite ? 'quality' : 'process' }; role.value = auth.user.role
    fetch.mockClear()
    await expect(real[name](...args), name).rejects.toMatchObject({ status: 503 })
    expect(fetch, name).toHaveBeenCalledExactlyOnceWith('/api/v1' + path, expect.objectContaining({ method, credentials: 'include', body: body === undefined ? undefined : JSON.stringify(body) }))
  }
  auth.user = { personId: 8, role: 'quality' }; role.value = 'quality'
  fetch.mockClear()
  await expect(real.approveServerRcaReport(readRcaReport(rcaApprovalFixture(), { incidentId: 2 }))).rejects.toMatchObject({ status: 503 })
  expect(fetch).toHaveBeenCalledExactlyOnceWith('/api/v1/rca/2/report/approve', expect.objectContaining({ method: 'POST', body: undefined }))
})


it('구형 선택을 차단해도 전용 목록·알림·RCA 보고서의 성공 응답 변환은 유지한다', async () => {
  const { api, fetch } = await setup(legacy.join(','), {
    VITE_AUTH_MODE: 'real', VITE_NOTIFICATION_API: 'real', VITE_RCA_REPORT_API: 'real',
  })
  const { auth } = await import('./auth'), { role } = await import('./role')
  auth.user = { personId: 7, role: 'process' }; auth.status = 'ready'; role.value = 'process'
  fetch.mockImplementation(async url => new Response(JSON.stringify(
    url === '/api/v1/notifications' ? { items: [], unread_count: 5, next_before_id: null }
      : url.startsWith('/api/v1/incidents/summary') ? { role: '공정 엔지니어', total: 0, cards: [] }
        : url.startsWith('/api/v1/products') ? { items: [], total: 0, limit: 100, offset: 0 }
          : url === '/api/v1/rca/2/report' ? rcaReportFixture()
            : { items: [], total: 0, limit: 20, offset: 0 },
  )))
  expect(await api.notificationPage()).toEqual({ items: [], unreadCount: 5, nextBeforeId: null })
  expect(await api.reportQuery({})).toMatchObject({ items: [], total: 0, products: [], summary: { total: 0, cards: [] } })
  expect(await api.serverRcaReport({ incidentId: 2 })).toMatchObject({ incidentId: 2, docNo: 'RCA-fixture-2', batch: '00851' })
  expect(fetch).toHaveBeenCalledTimes(5)
})
