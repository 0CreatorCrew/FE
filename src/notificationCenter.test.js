import { reportListChanges } from './reportListChanges'
import { visibleNotificationTransport } from './notificationVisibility'
import { expect, it, vi } from 'vitest'
import { createNotificationCenter } from './notificationCenter'
import { notificationBadge } from './notificationPresentation'

const notice = (id = 91, person = 42, read = true, incidentId = 18, report = 'rca') => ({ id, recipientId: person, read, unread: !read,
  createdAt: '2020-08-26T17:12:00+09:00', title: '서버 제목', text: '서버 본문', target: { orderId: 12, batchNo: 'LOT-007', stepNo: 3, incidentId, report } })
const page = (items = [notice()], unreadCount = 0, nextBeforeId = null) => ({ items, unreadCount, nextBeforeId })
function setup() {
  const api = { notificationPage: vi.fn(async () => page()), notificationUnreadCount: vi.fn(async () => 0),
    readNotification: vi.fn(async (id) => ({ notification: notice(id), unreadCount: 0 })),
    notificationBatch: vi.fn(async () => ({ orderId: 12, batchNo: 'LOT-007', productCode: '0013' })) }
  const center = createNotificationCenter(api)
  return { api, center }
}
async function login(center, person = 42, version = 1) { center.setUser(person, version); await center.load() }

it('확정 사용자의 첫 조회와 센터 열기 재조회를 합치고 읽은 항목을 유지한다', async () => {
  const { api, center } = setup()
  await login(center)
  expect(center.items).toHaveLength(1)
  expect(notificationBadge(center.unread).visible).toBe(false)
  expect(center.items[0].read).toBe(true)
  center.toggle(); await center.load()
  expect(center.open).toBe(true)
  expect(api.notificationPage).toHaveBeenCalledTimes(2)
  center.close()
  expect(center.open).toBe(false)
  expect(api.readNotification).not.toHaveBeenCalled()
})

it('한 페이지 수와 무관한 전체 배지 및 cursor 수동 조회를 사용한다', async () => {
  const { api, center } = setup()
  api.notificationPage.mockResolvedValueOnce(page([notice()], 37, 91)).mockResolvedValueOnce(page([notice(), notice(92)], 36))
  await login(center)
  expect(notificationBadge(center.unread).text).toBe('37')
  expect(center.hasMore).toBe(true)
  await center.loadMore()
  expect(center.items.map((n) => n.id)).toEqual([91, 92])
  expect(api.notificationPage.mock.calls[1][0].beforeId).toBe(91)
  expect(center.hasMore).toBe(false)
})

it('미조회·실패는 0건이나 mock 성공이 아니고 재시도 후 빈 목록을 구분한다', async () => {
  const { api, center } = setup(), error = new Error('실제 서버 오류')
  expect(center.unread).toBeNull()
  api.notificationPage.mockRejectedValueOnce(error).mockResolvedValueOnce(page([], 0))
  await login(center)
  expect(center.failed).toBe(true)
  expect(center.error).toBe(error)
  expect(center.unread).toBeNull()
  expect(center.items).toEqual([])
  await center.load()
  expect(center.failed).toBe(false)
  expect(center.unread).toBe(0)
})

it('읽음 실패 후 재시도와 중복 클릭에서 최신 notification·target·건수를 사용한다', async () => {
  const { api, center } = setup(), pending = Promise.withResolvers()
  api.notificationPage.mockResolvedValue(page([notice(91, 42, false)], 19))
  await login(center)
  api.readNotification.mockRejectedValueOnce(Object.assign(new Error('읽음 실패'), { status: 403 })).mockReturnValueOnce(pending.promise)
  const item = center.items[0]
  expect(await center.visit(item)).toBeNull()
  expect(center.message(91)).toBe('읽음 실패')
  expect(center.unread).toBe(19)
  const a = center.visit(item), b = center.visit(item)
  expect(a).toBe(b)
  expect(center.processing).toBe(true)
  pending.resolve({ notification: notice(91, 42, true, 811), unreadCount: 12 })
  expect(await a).toMatchObject({ target: { incidentId: 811 } })
  expect(center.items).toHaveLength(1)
  expect(center.items[0].read).toBe(true)
  expect(center.unread).toBe(12)
  expect(center.processing).toBe(false)
  expect(center.message(91)).toContain('실제 RCA 보고서 화면은 아직 연결되지')
  expect(api.notificationBatch).not.toHaveBeenCalled()
})

it('null 사건과 문자열 배치에서는 실제 배치만 조회하고 다른 mock 경로를 생성하지 않는다', async () => {
  const { api, center } = setup()
  api.notificationPage.mockResolvedValue(page([notice(91, 42, false)]))
  api.readNotification.mockResolvedValue({ notification: notice(91, 42, true, null), unreadCount: 0 })
  await login(center)
  const latest = await center.visit(center.items[0])
  expect(latest.target.incidentId).toBeNull()
  expect(api.notificationBatch.mock.calls[0][0]).toBe('LOT-007')
  expect(center.message(91)).toContain('Code 0013, Batch LOT-007')
  expect(center.items[0]).not.toHaveProperty('to')
})

it('미지원 대상은 배치 조회·외부 주소·mock 문서 이동을 하지 않는다', async () => {
  const { api, center } = setup()
  api.notificationPage.mockResolvedValue(page([notice(91, 42, false)]))
  api.readNotification.mockResolvedValue({ notification: notice(91, 42, true, null, 'unknown'), unreadCount: 0 })
  await login(center)
  await center.visit(center.items[0])
  expect(center.message(91)).toContain('지원하지 않습니다')
  expect(api.notificationBatch).not.toHaveBeenCalled()
})

it('닫기만 해서는 읽지 않으며 진행 중 배치 조회의 이전 계정 메시지도 버린다', async () => {
  const { api, center } = setup(), pending = Promise.withResolvers()
  api.notificationPage.mockResolvedValue(page([notice(91, 42, false)]))
  api.readNotification.mockResolvedValue({ notification: notice(91, 42, true, null), unreadCount: 0 })
  api.notificationBatch.mockReturnValueOnce(pending.promise)
  await login(center)
  center.toggle(); center.close()
  expect(api.readNotification).not.toHaveBeenCalled()
  const opened = center.visit(center.items[0])
  await vi.waitFor(() => expect(api.notificationBatch).toHaveBeenCalledTimes(1))
  const signal = api.notificationBatch.mock.calls[0][1].signal
  center.setUser(null, 2)
  expect(center.open).toBe(false)
  expect(center.items).toEqual([])
  expect(center.unread).toBeNull()
  expect(signal.aborted).toBe(true)
  expect(center.processing).toBe(false)
  pending.resolve({ orderId: 12, batchNo: 'LOT-007', productCode: '0013' })
  expect(await opened).toBeNull()
  expect(center.message(91)).toBeUndefined()
})

it('A→B→A와 먼저 시작한 목록의 역전 응답은 현재 배지·읽음을 바꾸지 못한다', async () => {
  const { api, center } = setup(), old = Promise.withResolvers()
  await login(center)
  api.notificationPage.mockReturnValueOnce(old.promise)
  const loading = center.load(); await Promise.resolve()
  center.setUser(77, 2)
  center.setUser(42, 3)
  await center.load()
  await center.visit(center.items[0])
  old.resolve(page([notice(91, 42, false)], 99)); await loading
  expect(center.items[0].read).toBe(true)
  expect(center.unread).toBe(0)
  center.dispose()
  expect(center.items).toEqual([])
})

it('공정 숨김은 전체 페이지 미읽음·센터·팝업에 적용하고 QA는 보존한다', async () => {
  let handlers
  const n = (id, type) => ({ id, type, recipientId: 7, read: false, target: { report: 'capa', incidentId: 27, batchNo: '851' } })
  const api = { notificationPage: vi.fn(async q => q?.beforeId ? { items: [n(98, '유효성 평가'), n(97, 'RCA 승인')], unreadCount: 4, nextBeforeId: null } : { items: [n(100, 'CAPA 완료'), n(99, '수율 일탈')], unreadCount: 4, nextBeforeId: 99 }),
    notificationUnreadCount: vi.fn(async () => 4), notificationEvents: vi.fn(h => { handlers = h; return new Promise(() => {}) }) }
  const center = createNotificationCenter(api, { live: true }); center.setUser(7, 1, 'process')
  try {
    await center.load(); await Promise.resolve(); expect(center.unread).toBe(2); expect(center.items.map(x => x.id)).toEqual([99])
    await center.loadMore(); expect(center.items.map(x => x.id)).toEqual([99,97])
    const beforeRefresh = reportListChanges.version.value
    handlers.onEvent({ notification: n(200, 'CAPA 완료'), unreadCount: 999 }); expect(center.alarm.item).toBeNull()
    expect(reportListChanges.version.value).toBe(beforeRefresh + 1)
    handlers.onEvent({ notification: n(200, 'CAPA 완료'), unreadCount: 999 })
    expect(reportListChanges.version.value).toBe(beforeRefresh + 1)
    handlers.onEvent({ notification: n(201, 'RCA 승인'), unreadCount: 999 }); expect(center.alarm.item).toBeNull()
    handlers.onEvent({ notification: n(202, 'CAPA 승인'), unreadCount: 999 }); expect(center.alarm.item).toBeNull()
    expect(center.items.some(item => item.id === 202)).toBe(true)
    handlers.onEvent({ notification: n(203, 'CAPA 보고서 승인'), unreadCount: 999 }); expect(center.alarm.item).toBeNull()
    expect(center.items.some(item => item.id === 203)).toBe(true)
    handlers.onEvent({ notification: n(204, '완료보고서 승인'), unreadCount: 999 }); expect(center.alarm.item).toBeNull()
    expect(center.items.some(item => item.id === 204)).toBe(true)
    center.setUser(7, 2, 'quality'); await center.load(); expect(center.unread).toBe(4); expect(center.items.some(x => x.type === 'CAPA 완료')).toBe(true)
  } finally { center.dispose() }
})
it('QA 승인 요청 표시는 실제 검토 상태 GET에서만 바꾸며 새 알림을 만들지 않는다', async () => {
  vi.stubEnv('VITE_RCA_REPORT_API', 'real')
  const item = { id: 9, recipientId: 8, type: 'RCA 완료', title: '분석 완료', target: { report: 'rca', incidentId: 27, batchNo: '851' } }
  const api = { notificationPage: vi.fn(async () => ({ items: [item], unreadCount: 1, nextBeforeId: null })), serverRcaReport: vi.fn(async () => ({ realRcaReport: true, incidentId: 27, batch: '851', serverRcaReport: { status: 'RCA 보고서 검토 중', can_approve: true } })) }
  try {
    const wrapper = visibleNotificationTransport(api, () => ({ personId: 8, role: 'quality' }))
    expect((await wrapper.notificationPage({}, {})).items[0]).toMatchObject({ id: 9, type: 'RCA 완료', reviewRequestConfirmed: true })
    api.serverRcaReport.mockResolvedValueOnce({ realRcaReport: true, incidentId: 27, batch: '851', serverRcaReport: { status: 'RCA 보고서 작성 중', can_approve: false } })
    const draft = await wrapper.notificationPage({}, {})
    expect(draft.items[0].title).toBe('분석 완료')
    expect(draft.unreadCount).toBe(0)
    expect((await import('./notificationVisibility')).notificationVisible(draft.items[0], 'quality')).toBe(false)
  } finally { vi.unstubAllEnvs() }
})

it('QA가 실제 승인 요청으로 확인한 미읽음 알림은 목록 갱신에서도 전면 알림을 한 번 표시한다', async () => {
  const { api, center } = setup()
  const item = { ...notice(91, 42, false), type: 'RCA 완료', reviewRequestConfirmed: true, popupTitle: 'RCA 보고서 승인 요청' }
  api.notificationPage.mockResolvedValue(page([item], 1))
  center.setUser(42, 1, 'quality')
  try {
    await center.load()
    expect(center.alarm.item).toMatchObject({ id: 91, popupTitle: 'RCA 보고서 승인 요청' })
    center.alarm.close(); await center.load()
    expect(center.alarm.item).toBeNull()
  } finally { center.dispose() }
})
it('후속 알림 색상은 같은 사건·배치의 실제 유형으로 정하고 분석과 보고서를 구분한다', async () => {
  const item = { ...notice(31, 7, false, 18), type: 'RCA 완료', kind: null }
  const api = { notificationPage: vi.fn(async () => page([item], 1)), incidents: vi.fn(async () => ({ items: [{ incidentId: 18, batchNo: 'LOT-007', incidentType: '수율 일탈' }] })) }
  const wrapper = visibleNotificationTransport(api, () => ({ personId: 7, role: 'process' }))
  const result = await wrapper.notificationPage({}, {})
  expect(result.items[0].kind).toBe('deviation')
  api.incidents.mockResolvedValue({ items: [{ incidentId: 19, batchNo: 'LOT-007', incidentType: '수율 이상' }] })
  expect((await wrapper.notificationPage({}, {})).items[0].kind).toBeNull()
})
