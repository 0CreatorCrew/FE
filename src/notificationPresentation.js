import { reportListDate } from './reportListUi'
import { INCIDENT_KIND } from './status'

const REPORT_NAMES = new Map([['incident', '발생 보고서'], ['rca', 'RCA 보고서'], ['capa', 'CAPA 보고서'],
  ['effectiveness', '유효성 평가'], ['completion', '완료 보고서']])

export function notificationRow(item) {
  if (item.type === 'CAPA 보고서 승인') item = { ...item, title: item.title?.replace('CAPA 보고서 승인 완료', 'CAPA 보고서 작성 완료'), popupTitle: item.popupTitle?.replace('CAPA 보고서 승인 완료', 'CAPA 보고서 작성 완료') }
  if (item.type === '완료보고서 승인') item = { ...item, title: item.title?.replace('완료보고서 승인 완료', '완료 보고서 작성 완료'), popupTitle: item.popupTitle?.replace('완료보고서 승인 완료', '완료 보고서 작성 완료') }
  const date = reportListDate(Date.parse(item.createdAt))
  const analysisComplete = item.type === 'RCA 완료' && !item.reviewRequestConfirmed
  return { ...item, category: ['수율 일탈', '수율 이상'].includes(item.type) ? 'yield' : ['RCA 완료', 'CAPA 완료', '유효성 평가'].includes(item.type) && !item.reviewRequestConfirmed ? 'analysis' : 'report', ...(analysisComplete ? { title: item.title.replace('RCA 보고서 작성 완료', 'RCA 분석 완료'), popupTitle: item.popupTitle?.replace('RCA 보고서 작성 완료', 'RCA 분석 완료') } : {}), day: date === '기록 없음' ? date : date.slice(0, 10),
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
  // 실제 문서 경로·식별자가 확인되지 않은 경우 기존 안내를 유지한다.
  return `${label}의 실제 ${batch ? '배치' : REPORT_NAMES.get(item.target.report)} 화면은 아직 연결되지 않았습니다`
}

const ZONE = 'Asia/Seoul'
const DAY_MS = 24 * 60 * 60 * 1000
const date = new Intl.DateTimeFormat('ko-KR', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })
const time = new Intl.DateTimeFormat('ko-KR', { timeZone: ZONE, hour: 'numeric', minute: '2-digit', hour12: true })
export function notificationTime(at, now = Date.now()) {
  if (!Number.isFinite(at)) return { day: '일시 기록 없음', time: '', createdAt: undefined }
  const day = date.format(at)
  return { day: day === date.format(now) ? '오늘' : day === date.format(now - DAY_MS) ? '어제' : day,
    time: time.format(at), createdAt: new Date(at).toISOString() }
}
export function notificationRows(items) {
  const days = [...new Set(items.map(n => n.day || '일시 기록 없음'))]
  return days.flatMap(day => [{ key: 'day-' + day, day }, ...items.filter(n => (n.day || '일시 기록 없음') === day).map(n => ({ key: n.id, n }))])
}
export const notificationLine = (n, server = false) => !server && !n.revision && n.yield != null && n.limit != null
  ? `타정 수율 ${n.yield.toFixed(3)}, 하한 ${n.limit.toFixed(3)} ${n.kind === INCIDENT_KIND.DEVIATION ? '아래' : '가까움'}` : n.text

export const notificationReturnFocus = (previous, trigger) => previous?.isConnected ? previous : trigger?.isConnected ? trigger : null
