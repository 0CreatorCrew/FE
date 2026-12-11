import { expect, it, vi } from 'vitest'
import { notificationFront, notificationRow } from './notificationPresentation'
import { notificationPreviewItem, NOTIFICATION_PREVIEWS } from './notificationPreview'
import { createNotificationAlarm } from './notificationAlarm'
import { qaNoticeItems, capaResultNoticeItems } from './qaNotices'

it.each(['수율 일탈', '수율 이상'])('출처와 사건 kind에 의존하지 않는 %s 표시', type => {
  const raw = { type, kind: 'deviation', title: type, text: '서버 원문', yieldDetail: { yieldPct: 0, yieldLowerLimit: 97, unit: '%', processName: '타정' } }
  const front = notificationFront(notificationRow({ ...raw, createdAt: 'invalid' }))
  expect(front).toMatchObject({ category: 'yield', tone: type === '수율 이상' ? 'trend' : 'deviation', graph: false, measurement: { value: 0, limit: 97, unit: '%' } })
  expect(notificationFront({ ...raw, yieldDetail: undefined, yield: 0, limit: 97 })).toEqual(front)
})
it.each(['RCA 승인', 'CAPA 승인', 'CAPA 보고서 승인', '완료보고서 승인', 'RCA 보고서', 'CAPA 보고서'])('%s는 사건이 일탈이어도 보고서 표현이다', type => {
  expect(notificationFront({ type, kind: 'deviation', title: '기록된 제목', yield: 1, limit: 2, recent: [1,2,3,4] })).toMatchObject({ category: 'report', tone: 'primary', measurement: null, graph: false })
})
it.each(['RCA 완료', 'CAPA 완료', '유효성 평가'])('%s는 제출·승인 완료를 추측하지 않는다', type => {
  const front = notificationFront({ type, kind: 'deviation', title: 'RCA 보고서 승인 요청' })
  expect(front.category).toBe('analysis')
  expect(front.title).not.toMatch(/승인|제출|작성/)
})
it('제목 대신 기존 제출·권한 검증 결과로 검토 요청을 표시한다', () => {
  const item = { type: 'RCA 완료', title: '승인 요청' }
  expect(notificationFront(item).category).toBe('analysis')
  expect(notificationFront({ ...item, reviewRequestConfirmed: true }).category).toBe('review')
  const requests = [{ id: 's', report: { code: 13, batch: 851, docNo: 'r' }, review: { status: 'pending' } }]
  expect(notificationFront(qaNoticeItems(requests, {})[0], true).category).toBe('review')
  expect(capaResultNoticeItems([], {})).toEqual([])
})
it('실측·기준·최근 값 누락이나 잘못된 값으로 그래프를 생성하지 않는다', () => {
  const item = { type: '수율 일탈', yield: 96, limit: 97, recent: [98,99,98,97] }
  expect(notificationFront(item).graph).toBe(true)
  for (const extra of [{ yield: null }, { limit: null }, { recent: [1,2,3] }, { recent: [1,2,3,NaN] }, { yield: Infinity }]) expect(notificationFront({ ...item, ...extra }).graph).toBe(false)
  expect(notificationFront({ ...item, yieldDetail: { yieldPct: null, yieldLowerLimit: null } }).measurement).toBeNull()
  expect(notificationFront({ type: 'unknown', title: '수율 일탈 승인 요청', kind: 'deviation' })).toMatchObject({ category: 'unknown', tone: 'neutral', measurement: null, graph: false })
})
it('견본의 mock/API는 동일 표시를 쓰며 원본을 변경하지 않는다', () => {
  for (let i = 0; i < NOTIFICATION_PREVIEWS.length; i++) {
    const a = notificationPreviewItem(i, false), b = notificationPreviewItem(i, true), before = JSON.stringify([a,b])
    expect(notificationFront(a)).toEqual(notificationFront(b))
    expect(JSON.stringify([a,b])).toBe(before)
  }
})
it('전면 닫기는 읽음·업무 완료 없이 큐에서만 제거하고 중복/다른 계정을 차단한다', () => {
  const visit = vi.fn(), requests = { personId: 4, items: [] }
  const alarm = createNotificationAlarm(requests, { active: true, processing: false }, visit, vi.fn())
  const item = { id: 5, recipientId: 4, read: false, type: 'RCA 완료', createdAt: 'invalid', title: '원문' }
  expect(alarm.receive({ ...item, recipientId: 8 })).toBe(false)
  expect(alarm.receive(item)).toBe(true)
  expect(alarm.receive(item)).toBe(false)
  expect(alarm.item).not.toBeNull()
  alarm.close()
  expect(item.read).toBe(false)
  expect(visit).not.toHaveBeenCalled()
  expect(alarm.receive(item)).toBe(false)
})

it('센터의 기존 작성 완료 명칭과 별개로 전면에서는 실제 승인 유형을 보존한다', () => {
  for (const type of ['CAPA 보고서 승인', '완료보고서 승인']) {
    const row = notificationRow({ type, title: `${type} 완료`, popupTitle: `${type} 완료`, createdAt: 'invalid' })
    expect(notificationFront(row).title).toContain('승인 완료')
  }
})
