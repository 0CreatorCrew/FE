import { expect, it } from 'vitest'
import { notificationTime, notificationRows, notificationLine } from './notificationPresentation'
import { revisionNotices } from './rcaRevision'

it('기록된 시각만 서울 날짜 그룹·시간으로 표시하고 없는 시각은 채우지 않는다', () => {
  const now = Date.parse('2026-12-08T00:10:00Z')
  const current = notificationTime(Date.parse('2026-12-08T00:05:00Z'), now)
  expect(current.day).toBe('오늘')
  expect(current.time).toContain('9:05')
  expect(current.createdAt).toBe('2026-12-08T00:05:00.000Z')
  expect(notificationTime(Date.parse('2026-12-07T00:05:00Z'), now).day).toBe('어제')
  expect(notificationTime(undefined, now)).toEqual({ day: '일시 기록 없음', time: '', createdAt: undefined })
  expect(notificationTime(NaN, now).time).toBe('')
})
it('과거 기록과 기존 카드의 날짜 그룹을 합치되 시간을 만들거나 카드를 누락하지 않는다', () => {
  const items = [{ id: 'revision', day: '오늘' }, { id: 'yield', day: '오늘', time: '방금' }, { id: 'old' }]
  const rows = notificationRows(items)
  expect(rows.filter(r => r.day).map(r => r.day)).toEqual(['오늘', '일시 기록 없음'])
  expect(rows.filter(r => r.n).map(r => r.n.id)).toEqual(items.map(n => n.id))
  expect(items[0].time).toBeUndefined()
})
it('보완 요청은 의견·식별 정보·수정 초안만 싣고 수율 수치를 표시하지 않는다', () => {
  const request = { id: 'submitted', report: { code: 13, batch: 851, docNo: 'RCA-851' }, review: { status: 'changes-requested', comment: '긴 검토 의견\n두 번째 줄' } }
  const item = revisionNotices([request], {})[0]
  expect(item.more).toContain('RCA-851')
  expect(item.day).toBe('일시 기록 없음')
  expect(notificationLine({ ...item, yield: 1, limit: 2 })).toBe(request.review.comment)
  expect(item).not.toHaveProperty('yield')
  expect(item).not.toHaveProperty('recent')
  expect(notificationLine({ kind: 'deviation', yield: 96, limit: 97 })).toContain('96.000')
})
