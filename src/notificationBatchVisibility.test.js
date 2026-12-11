import { expect, it, vi } from 'vitest'
import { notificationBatchVisible, notificationVisible, visibleNotificationTransport } from './notificationVisibility'
import { createQaNotify } from './qaNotify'

it('서버·mock의 명시적 배치 식별자로 717을 제외하며 제목 숫자는 파싱하지 않는다', () => {
  for (const item of [{ target: { batchNo: '717' } }, { batch: 717 }, { identity: { batch: '717' } }]) {
    expect(notificationBatchVisible(item)).toBe(false)
    for (const role of ['quality', 'process']) expect(notificationVisible({ ...item, type: 'RCA 승인' }, role)).toBe(false)
  }
  expect(notificationBatchVisible({ title: '문서번호 717', batch: '851' })).toBe(true)
  expect(notificationBatchVisible({ target: { batchNo: 'LOT-717' } })).toBe(true)
})

it('서버 전체 페이지의 미읽음 수에서도 717을 제외하고 원본 읽음 상태를 변경하지 않는다', async () => {
  const hidden = { id: 1, type: 'RCA 승인', recipientId: 7, target: { batchNo: '717' }, read: false }
  const shown = { ...hidden, id: 2, target: { batchNo: '851' } }
  const api = { notificationPage: vi.fn(async query => ({ items: query.beforeId ? [hidden] : [shown], unreadCount: 2, nextBeforeId: query.beforeId ? null : 2 })) }
  const transport = visibleNotificationTransport(api, () => ({ personId: 7, role: 'process' }))
  expect(await transport.notificationUnreadCount()).toBe(1)
  expect(hidden.read).toBe(false)
})

it('QA mock 목록과 미읽음 배지는 717을 함께 제외한다', async () => {
  const save = vi.fn()
  const state = createQaNotify(async () => [{ id: 1, batch: '717', unread: true }, { id: 2, batch: '851', unread: true }], save, vi.fn())
  state.activate(true)
  await vi.waitFor(() => expect(state.loading).toBe(false))
  expect(state.items.map(item => item.batch)).toEqual(['851'])
  expect(state.unread).toBe(1)
  expect(save).not.toHaveBeenCalled()
})
