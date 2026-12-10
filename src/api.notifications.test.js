import { afterEach, expect, it, vi } from 'vitest'

const raw = { notification_id: 41, recipient_id: 7, notification_type: 'RCA 보고서', type_label: '서버 표시',
  title: '서버 제목', popup_title: '전면 제목', summary: '본문', created_at: '2026-12-08T09:00:00+09:00', read: true, read_at: null,
  target: { order_id: 3, batch_no: '0007', step_no: 2, incident_id: null, process_name: '타정', report: 'rca' }, yield_detail: null }
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'X-Request-ID': 'notice-test' } })
async function apiFor(mode = 'real', legacy = '') {
  vi.stubEnv('VITE_NOTIFICATION_API', mode)
  vi.stubEnv('VITE_API_REAL', legacy)
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: vi.fn(), removeItem: vi.fn() })
  return (await import('./api')).api
}
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules() })

it('목록·전체 건수·읽음의 실제 경로와 쿠키·취소 신호를 공통 http에 전달한다', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(reply({ items: [raw], unread_count: 13, next_before_id: 41 }))
    .mockResolvedValueOnce(reply({ unread_count: 12 }))
    .mockResolvedValueOnce(reply({ notification: { ...raw, target: { ...raw.target, incident_id: 91 } }, unread_count: 11 }))
  vi.stubGlobal('fetch', fetch)
  const api = await apiFor(), control = new AbortController(), options = { signal: control.signal }
  expect(await api.notificationPage({ limit: 1, beforeId: 42 }, options)).toMatchObject({ unreadCount: 13, nextBeforeId: 41 })
  expect(await api.notificationUnreadCount(options)).toBe(12)
  expect(await api.readNotification(41, options)).toMatchObject({ notification: { id: 41, target: { incidentId: 91 } }, unreadCount: 11 })
  expect(fetch.mock.calls.map(([url]) => url)).toEqual(['/api/v1/notifications?limit=1&before_id=42', '/api/v1/notifications/unread-count', '/api/v1/notifications/41/read'])
  const requests = fetch.mock.calls.map(([, request]) => request)
  expect(requests.map((request) => request.method)).toEqual(['GET', 'GET', 'POST'])
  for (const request of requests) {
    expect(request.credentials).toBe('include')
    expect(request.body).toBeUndefined()
    expect(request.headers['X-Request-ID']).toBeTruthy()
    expect(request.signal.aborted).toBe(false)
  }
  control.abort()
  expect(requests.every((request) => request.signal.aborted)).toBe(true)
})

it.each(['', 'mock', 'typo'])('새 알림은 명시적 real 외에는 all로도 활성화되지 않는다: %s', async (mode) => {
  const fetch = vi.fn(); vi.stubGlobal('fetch', fetch)
  const api = await apiFor(mode, 'all')
  await expect(api.notificationPage()).rejects.toThrow('준비되지')
  await expect(api.notificationUnreadCount()).rejects.toThrow('준비되지')
  await expect(api.readNotification(41)).rejects.toThrow('준비되지')
  await expect(api.notificationEvents({ onEvent: vi.fn() })).rejects.toThrow('준비되지')
  await expect(api.notificationBatch('LOT-007')).rejects.toThrow('준비되지')
  expect(fetch).not.toHaveBeenCalled()
})

it('GET 알림 구독 경계에서 프레임을 기존 DTO로 변환하고 잘못된 다음 ID는 받지 않는다', async () => {
  const body = value => `id: ${value.notification_id}\nevent: notification\ndata: ${JSON.stringify({ type: 'notification', content: value, unread_count: 2 })}\n\n`
  const fetch = vi.fn(async () => new Response(body(raw) + body({ ...raw, notification_id: 42 }).replace('id: 42', 'id: 99'), { headers: { 'Content-Type': 'text/event-stream' } }))
  vi.stubGlobal('fetch', fetch)
  const api = await apiFor(), onEvent = vi.fn()
  await expect(api.notificationEvents({ onEvent }, { afterId: 0 })).rejects.toMatchObject({ name: 'NotificationStreamError' })
  expect(onEvent).toHaveBeenCalledTimes(1)
  expect(onEvent.mock.calls[0][0]).toMatchObject({ unreadCount: 2, notification: { id: 41, target: { batchNo: '0007', incidentId: null } } })
  await expect(api.notificationEvents({ onEvent }, { afterId: -1 })).rejects.toThrow('응답')
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('null 사건 진입의 배치는 실제 card 경로에서 문자열·order·제품 코드만 읽는다', async () => {
  const fetch = vi.fn(async () => reply({ order_id: 99, batch_no: 'LOT/0007', product_code: '0013', incident: { incident_id: 12 } }))
  vi.stubGlobal('fetch', fetch)
  const api = await apiFor()
  expect(await api.notificationBatch('LOT/0007')).toEqual({ orderId: 99, batchNo: 'LOT/0007', productCode: '0013' })
  expect(fetch.mock.calls[0][0]).toBe('/api/v1/batches/LOT%2F0007/card')
})

it('알림 API를 켜도 기존 notifications 배열·화면의 mock 계약은 그대로다', async () => {
  vi.useFakeTimers()
  const fetch = vi.fn(); vi.stubGlobal('fetch', fetch)
  const api = await apiFor(), pending = api.notifications()
  await vi.dynamicImportSettled()
  await vi.runAllTimersAsync()
  const rows = await pending
  expect(Array.isArray(rows)).toBe(true)
  expect(rows[0]).toMatchObject({ id: 'n-851', kind: 'deviation', more: [], to: '/monitoring?batch=851' })
  expect(fetch).not.toHaveBeenCalled()
})

it.each([401, 403, 404, 422, 503])('실제 API %s 오류를 mock 성공으로 대체하지 않는다', async (status) => {
  vi.stubGlobal('fetch', vi.fn(async () => reply({ detail: '서버 실패' }, status)))
  const api = await apiFor()
  await expect(api.notificationPage()).rejects.toMatchObject({ name: 'ApiError', status, message: '서버 실패', requestId: 'notice-test' })
})

it('읽음 ID를 검증하고 통신 실패·잘못된 응답도 실패로 남긴다', async () => {
  const fetch = vi.fn().mockRejectedValueOnce(new TypeError('network')).mockResolvedValueOnce(reply({ items: [], unread_count: '0', next_before_id: null }))
  vi.stubGlobal('fetch', fetch)
  const api = await apiFor()
  await expect(api.readNotification('../approve')).rejects.toThrow('응답')
  expect(fetch).not.toHaveBeenCalled()
  await expect(api.notificationUnreadCount()).rejects.toMatchObject({ status: 0 })
  await expect(api.notificationPage()).rejects.toThrow('응답')
})

it('공통 HTTP에서 외부 취소를 실제 API 실패와 구분한다', async () => {
  const fetch = vi.fn((_url, options) => new Promise((_resolve, reject) => options.signal.addEventListener('abort', () => reject(options.signal.reason))))
  vi.stubGlobal('fetch', fetch)
  const api = await apiFor(), controller = new AbortController()
  const request = api.notificationPage({}, { signal: controller.signal })
  controller.abort()
  await expect(request).rejects.toMatchObject({ name: 'AbortError' })
})
