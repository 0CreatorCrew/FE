import { expect, it } from 'vitest'
import { notificationReturnFocus, notificationBadge, notificationRow, notificationEntryMessage, selectNotificationCenter, notificationTime, notificationRows, notificationLine } from './notificationPresentation'
import { reportListDate } from './reportListUi'
import { revisionNotices } from './rcaRevision'

const item = { id: 91, read: true, unread: false, createdAt: '2020-08-26T17:12:00+09:00',
  title: '배치 번호 없는 제목', text: '<script>문자열</script>', target: { orderId: 12, batchNo: 'LOT-007', incidentId: 8, stepNo: 3, report: 'rca' } }

it('목록이 있어도 전체 0이면 배지를 숨기며 미조회·실패를 0으로 확정하지 않는다', () => {
  expect(notificationBadge(0)).toMatchObject({ visible: false, text: '0' })
  expect(notificationBadge(37)).toMatchObject({ visible: true, text: '37' })
  expect(notificationBadge(null)).toMatchObject({ visible: true, text: '?' })
  expect(notificationBadge(0, true)).toMatchObject({ visible: true, text: '!' })
})

it('공정·QA의 real 상태는 하나이며 mock 두 출처는 별도로 유지한다', () => {
  const centers = { server: {}, quality: {}, process: {} }
  expect(selectNotificationCenter(true, false, centers)).toBe(centers.server)
  expect(selectNotificationCenter(true, true, centers)).toBe(centers.server)
  expect(selectNotificationCenter(false, false, centers)).toBe(centers.process)
  expect(selectNotificationCenter(false, true, centers)).toBe(centers.quality)
})

it('서버 시각을 기존 날짜 함수로 표시하고 mock 방금이나 HTML을 만들지 않는다', () => {
  const row = notificationRow(item), formatted = reportListDate(Date.parse(item.createdAt))
  expect(`${row.day} ${row.time}`).toBe(formatted)
  expect(row.text).toBe('<script>문자열</script>')
  expect(row.read).toBe(true)
  expect(row).not.toHaveProperty('to')
  expect(notificationRow({ ...item, createdAt: 'invalid' })).toMatchObject({ day: '기록 없음', time: '' })
})

it('공통 카드에서도 real 요약을 수율 문장으로 바꾸지 않고 mock 계산은 유지한다', () => {
  const notice = { ...item, kind: 'deviation', yield: 96, limit: 97 }
  expect(notificationLine(notice, true)).toBe(item.text)
  expect(notificationLine(notice)).toContain('96.000')
  expect(notificationLine({ ...notice, revision: true })).toBe(item.text)
})

it('문자열 배치와 서버 사건이 있어도 현재 미연결 문서를 mock 주소로 바꾸지 않는다', () => {
  expect(notificationEntryMessage(item)).toContain('Batch LOT-007의 실제 RCA 보고서 화면은 아직 연결되지 않았습니다')
  expect(notificationEntryMessage({ ...item, target: { ...item.target, report: 'https://unsafe.example' } })).toContain('지원하지 않습니다')
  expect(notificationEntryMessage(item)).not.toContain('/reports/')
})

it('null 사건의 실제 배치를 확인하되 다른 order_id·배치를 섞지 않는다', () => {
  const notice = { ...item, target: { ...item.target, incidentId: null } }
  expect(notificationEntryMessage(notice, { orderId: 12, batchNo: 'LOT-007', productCode: '0013' })).toContain('Code 0013, Batch LOT-007')
  expect(() => notificationEntryMessage(notice, { orderId: 91, batchNo: 'LOT-007' })).toThrow('식별자')
  expect(() => notificationEntryMessage(notice, { orderId: 12, batchNo: '7' })).toThrow('식별자')
})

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

it('이동 후 기존 초점이 사라지면 새 화면의 동일 알림 trigger를 선택한다', () => {
  const previous={isConnected:true}, next={isConnected:true}
  expect(notificationReturnFocus(previous,next)).toBe(previous)
  previous.isConnected=false;expect(notificationReturnFocus(previous,next)).toBe(next)
  next.isConnected=false;expect(notificationReturnFocus(previous,next)).toBeNull()
})

it('일반 알림 일곱 종류는 한 줄 설명과 그림 움직임을 갖고 수율 알림은 갖지 않는다', async () => {
  const { generalNotice } = await import('./notificationPresentation')
  const types = ['RCA 완료', 'RCA 승인', 'CAPA 완료', 'CAPA 승인', '유효성 평가', 'CAPA 보고서 승인', '완료보고서 승인']
  for (const type of types) {
    const notice = generalNotice(type)
    expect(notice.brief.length).toBeGreaterThan(0)
    expect(notice.brief.length).toBeLessThanOrEqual(20)
    expect(['scan', 'stamp', 'close']).toContain(notice.motion)
  }
  expect(generalNotice('완료보고서 승인')).toEqual({ brief: '사건이 종결됐습니다', motion: 'close' })
  expect(generalNotice('수율 일탈')).toBeNull()
  expect(generalNotice('수율 이상')).toBeNull()
})

it('알림 센터 줄은 일반 알림에만 한 줄 설명을 붙이고 서버 요약은 그대로 둔다', () => {
  const general = notificationRow({ ...item, type: 'RCA 승인', title: 'RCA 보고서 승인 완료, Batch 851', text: '타정 RCA-2026-1211-851 승인됐습니다. CAPA 분석을 시작합니다' })
  expect(general.brief).toBe('CAPA 분석을 시작합니다')
  expect(general.text).toBe('타정 RCA-2026-1211-851 승인됐습니다. CAPA 분석을 시작합니다')
  expect(notificationRow({ ...item, type: '수율 일탈' }).brief).toBeUndefined()
})

it('일반 알림 줄은 서버 요약에서 문서번호를 꺼내고 문서번호 모양이 아니면 비워 둔다', async () => {
  const { summaryDocumentNo } = await import('./notificationPresentation')
  expect(summaryDocumentNo('타정 RCA-2026-1211-851 승인됐습니다. CAPA 분석을 시작합니다')).toBe('RCA-2026-1211-851')
  expect(summaryDocumentNo('타정 CR-POWDER-851 완료보고서가 승인되어 사건이 종결됐습니다')).toBe('CR-POWDER-851')
  expect(summaryDocumentNo('타정 수율 96.506, 하한 97.684 아래')).toBeNull()
  expect(summaryDocumentNo(null)).toBeNull()
  expect(notificationRow({ ...item, type: 'RCA 승인', text: '타정 RCA-2026-1211-851 승인됐습니다. CAPA 분석을 시작합니다' }).docNo).toBe('RCA-2026-1211-851')
})
