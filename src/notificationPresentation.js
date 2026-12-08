import { reportListDate } from './reportListUi'

const REPORT_NAMES = new Map([['incident', '발생 보고서'], ['rca', 'RCA 보고서'], ['capa', 'CAPA 보고서'],
  ['effectiveness', '유효성 평가'], ['completion', '완료 보고서']])

export function notificationRow(item) {
  const date = reportListDate(Date.parse(item.createdAt))
  return { ...item, day: date === '기록 없음' ? date : date.slice(0, 10),
    time: date === '기록 없음' ? '' : date.slice(11), more: [], action: '지금 확인하기' }
}

export function notificationBadge(unread, error = false) {
  if (error) return { visible: true, text: '!', label: '알림 건수 확인 실패' }
  if (unread === null) return { visible: true, text: '?', label: '알림 건수 확인 중' }
  return { visible: unread > 0, text: String(unread), label: `미읽음 알림 ${unread}건` }
}

export const selectNotificationCenter = (real, qa, centers) => real ? centers.server : qa ? centers.quality : centers.process

export const supportedNotificationReport = (item) => REPORT_NAMES.has(item.target.report)

export function notificationEntryMessage(item, batch = null) {
  if (!supportedNotificationReport(item)) return '이 알림의 이동 대상은 지원하지 않습니다'
  if (batch && (batch.orderId !== item.target.orderId || batch.batchNo !== item.target.batchNo)) throw new Error('알림과 배치 식별자가 일치하지 않습니다')
  const label = batch ? `Code ${batch.productCode}, Batch ${batch.batchNo}` : `Batch ${item.target.batchNo}`
  // 현재 커밋된 라우터는 mock 문서만 연다. 다른 작업본의 진행 중 경로를 복제하지 않는다.
  return `${label}의 실제 ${batch ? '배치' : REPORT_NAMES.get(item.target.report)} 화면은 아직 연결되지 않았습니다`
}
