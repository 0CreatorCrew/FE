import { INCIDENT_KIND } from './status'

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
export const notificationLine = n => !n.revision && n.yield != null && n.limit != null
  ? `타정 수율 ${n.yield.toFixed(3)}, 하한 ${n.limit.toFixed(3)} ${n.kind === INCIDENT_KIND.DEVIATION ? '아래' : '가까움'}` : n.text
