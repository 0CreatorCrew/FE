import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { createProcessAlarm, selectProcessAlarm, alarmTarget } from './alarm'
import { revisionNotices } from './rcaRevision'
import { QA_REVIEW } from './reviews'

const request = (id = 'submitted-1') => ({ id, report: { code: 13, batch: 851, docNo: 'RCA-851' }, review: { status: QA_REVIEW.CHANGES, comment: '근거를 보완해 주세요' } })
const revision = id => revisionNotices([request(id)], {})[0]
const deviation = { id: 'deviation', kind: 'deviation', code: 13, batch: 851, title: '수율 일탈' }
const deferred = () => { let resolve; const promise = new Promise(yes => { resolve = yes }); return { promise, resolve } }
function fixture(items = [revision(), deviation], confirmed = true) {
  const center = { items, loaded: true, processing: false }
  center.load = vi.fn(async () => center.items)
  center.closeFront = vi.fn(async item => { center.items = center.items.map(n => n.id === item.id ? { ...n, frontClosed: true } : n); return true })
  center.visit = vi.fn(async item => { center.items = center.items.map(n => n.id === item.id ? { ...n, frontClosed: true, read: true, unread: false } : n); return true })
  const alarm = createProcessAlarm(center, { confirmed })
  return { center, alarm }
}
beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())
it('승인된 발생 건에서도 보완 요청을 우선 선택하고 수율 일탈로 분류하지 않는다', () => {
  const item = revision()
  expect(item.kind).toBeUndefined()
  expect(item.yield).toBeUndefined()
  expect(selectProcessAlarm([deviation, item], true, new Set())).toEqual(item)
  expect(selectProcessAlarm([deviation], true, new Set())).toBeNull()
  expect(selectProcessAlarm([deviation], false, new Set())).toEqual(deviation)
  expect(selectProcessAlarm([{ ...deviation, kind: 'trend' }], false, new Set())).toBeNull()
  expect(selectProcessAlarm([deviation, { ...item, frontClosed: true }], false, new Set())).toBeNull()
})
it('같은 요청의 재조회·재로그인은 닫은 팝업을 반복하지 않고 새 제출 건은 다시 알린다', async () => {
  const { center, alarm } = fixture()
  alarm.activate(true); alarm.receive(center.items); alarm.receive(center.items)
  await vi.advanceTimersByTimeAsync(2000)
  expect(alarm.item.id).toBe(revision().id)
  expect(await alarm.close()).toBe(true)
  expect(center.items[0]).toMatchObject({ frontClosed: true, unread: true })
  alarm.activate(false); alarm.activate(true)
  await vi.advanceTimersByTimeAsync(2000)
  expect(alarm.item).toBeNull()
  center.items = [revision('submitted-2'), ...center.items]
  alarm.receive(center.items)
  await vi.advanceTimersByTimeAsync(2000)
  expect(alarm.item.id).toBe(revision('submitted-2').id)
  expect(alarmTarget(alarm.item, false, {}, {}).query.revision).toBe('submitted-2')
})
it('전면 보고서 열기는 읽음 성공 후 정확한 보완 초안으로 연결한다', async () => {
  const { center, alarm } = fixture()
  alarm.activate(true); await vi.advanceTimersByTimeAsync(2000)
  const item = alarm.item
  expect(await alarm.visit(item)).toBe(true)
  expect(alarm.item).toBeNull()
  const target = alarmTarget({ ...item, to: '/monitoring' }, false, {}, {})
  expect(target).toEqual(item.to)
  expect(target.query).toEqual({ code: '13', docNo: 'RCA-851', revision: 'submitted-1' })
  expect(center.items[0]).toMatchObject({ read: true, unread: false, frontClosed: true })
})
it('팝업 닫음 저장 실패는 기존 팝업·센터·읽음 상태를 유지한다', async () => {
  const { center, alarm } = fixture()
  alarm.activate(true); await vi.advanceTimersByTimeAsync(2000)
  center.closeFront.mockResolvedValue(false)
  expect(await alarm.close()).toBe(false)
  expect(alarm.item).not.toBeNull()
  expect(center.items[0]).toMatchObject({ unread: true, frontClosed: false })
})
it('actor 전환은 진행 중 조회와 예약 타이머가 나중에 팝업을 열지 못하게 한다', async () => {
  const old = deferred(), { center, alarm } = fixture()
  center.loaded = false; center.load.mockReturnValueOnce(old.promise)
  alarm.activate(true); alarm.activate(false)
  old.resolve(center.items); await vi.advanceTimersByTimeAsync(4000)
  expect(alarm.item).toBeNull()
  center.loaded = true; alarm.activate(true); alarm.activate(false)
  await vi.advanceTimersByTimeAsync(4000)
  expect(alarm.item).toBeNull()
  alarm.activate(true); await vi.advanceTimersByTimeAsync(2000)
  expect(alarm.item).not.toBeNull()
})
it('팝업의 늦은 읽음 응답은 로그아웃 후 이동을 허용하지 않는다', async () => {
  const old = deferred(), { center, alarm } = fixture()
  alarm.activate(true); await vi.advanceTimersByTimeAsync(2000)
  center.visit.mockReturnValueOnce(old.promise)
  const visiting = alarm.visit(alarm.item)
  alarm.activate(false); old.resolve(true)
  expect(await visiting).toBe(false)
  expect(alarm.item).toBeNull()
})
it('QA 전면 알림은 develop의 목록 복귀를 쓰고 수율 일탈은 대시보드 경로를 유지한다', () => {
  const identity = { code: 13, batch: 851, docNo: 'RCA-851', submission: 'submitted-1' }
  const qa = alarmTarget({ identity, to: '/qa/reports/13/851/RCA-851/submitted-1' }, true, { path: '/qa/monitoring', query: { month: '2021-01' } }, {})
  expect(qa.state.qaReportOrigin.identity).toMatchObject({ ...identity, code: '13', batch: '851' })
  expect(qa.state.qaReportOrigin).toMatchObject({ path: '/qa/reports', query: {} })
  expect(alarmTarget(deviation, false, {}, {})).toEqual({ path: '/monitoring', query: { batch: '851' } })
})
