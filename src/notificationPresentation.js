import { reportListDate } from './reportListUi'
import { INCIDENT_KIND } from './status'

const REPORT_NAMES = new Map([['incident', '발생 보고서'], ['rca', 'RCA 보고서'], ['capa', 'CAPA 보고서'],
  ['effectiveness', '유효성 평가'], ['completion', '완료 보고서']])

// 일반 알림(수율 알림이 아닌 것)의 한 줄 설명과 전면 알림 그림의 움직임. 설명은 서버 요약에서 공정 이름과 문서번호를 뺀 마지막 구절이다
const GENERAL_NOTICES = new Map([
  ['RCA 완료', { brief: 'RCA 보고서를 확인해 주세요', motion: 'scan' }],
  ['RCA 승인', { brief: 'CAPA 분석을 시작합니다', motion: 'stamp' }],
  ['CAPA 완료', { brief: 'CAPA 보고서를 확인해 주세요', motion: 'scan' }],
  ['CAPA 승인', { brief: 'CAPA 조치를 시작합니다', motion: 'stamp' }],
  ['유효성 평가', { brief: '평가 결과를 확인해 주세요', motion: 'scan' }],
  ['CAPA 보고서 승인', { brief: 'CAPA 보고서가 승인됐습니다', motion: 'stamp' }],
  ['완료보고서 승인', { brief: '사건이 종결됐습니다', motion: 'close' }],
])
// 서버 요약은 "공정 이름 문서번호 내용" 꼴이다. 둘째 낱말이 문서번호 모양일 때만 꺼낸다
export const summaryDocumentNo = (text) => { const word = String(text ?? '').split(' ')[1]; return /^[A-Z][A-Z0-9]*(-[A-Z0-9]+)+$/.test(word ?? '') ? word : null }
export const generalNotice = (type) => GENERAL_NOTICES.get(type) ?? null

export function notificationRow(item) {
  if (item.type === 'CAPA 보고서 승인') item = { ...item, title: item.title?.replace('CAPA 보고서 승인 완료', 'CAPA 보고서 작성 완료'), popupTitle: item.popupTitle?.replace('CAPA 보고서 승인 완료', 'CAPA 보고서 작성 완료') }
  if (item.type === '완료보고서 승인') item = { ...item, title: item.title?.replace('완료보고서 승인 완료', '완료 보고서 작성 완료'), popupTitle: item.popupTitle?.replace('완료보고서 승인 완료', '완료 보고서 작성 완료') }
  const date = reportListDate(Date.parse(item.createdAt))
  const analysisComplete = item.type === 'RCA 완료' && !item.reviewRequestConfirmed
  return { ...item, category: ['수율 일탈', '수율 이상'].includes(item.type) ? 'yield' : ['RCA 완료', 'CAPA 완료', '유효성 평가'].includes(item.type) && !item.reviewRequestConfirmed ? 'analysis' : 'report', ...(analysisComplete ? { title: item.title.replace('RCA 보고서 작성 완료', 'RCA 분석 완료'), popupTitle: item.popupTitle?.replace('RCA 보고서 작성 완료', 'RCA 분석 완료') } : {}), day: date === '기록 없음' ? date : date.slice(0, 10),
    time: date === '기록 없음' ? '' : date.slice(11), more: [], action: '지금 확인하기', ...(generalNotice(item.type) ? { ...generalNotice(item.type), docNo: item.docNo ?? summaryDocumentNo(item.text) } : {}) }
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

// 전면 표시만 결정한다. 알림센터의 색·건수·목적지와 업무 상태는 변경하지 않는다.
const FRONT_TYPES = new Map([
  ['수율 일탈', 'deviation'], ['수율 이상', 'trend'],
  ['RCA 완료', 'analysis'], ['CAPA 완료', 'analysis'], ['유효성 평가', 'analysis'],
  ['RCA 승인', 'report'], ['CAPA 승인', 'report'], ['CAPA 보고서', 'report'],
  ['RCA 보고서', 'report'], ['CAPA 수행 완료', 'report'], ['완료 보고서', 'report'], ['CAPA 보고서 승인', 'report'], ['완료보고서 승인', 'report'],
])
const FRONT_TITLES = new Map([['RCA 완료', 'RCA 분석 완료'], ['CAPA 완료', 'CAPA 분석 완료'], ['유효성 평가', '유효성 평가 완료'], ['CAPA 보고서 승인', 'CAPA 보고서 승인 완료'], ['완료보고서 승인', '완료 보고서 승인 완료']])
const FRONT_LABELS = { deviation: '수율 일탈', trend: '이상 추세', report: '보고서 알림', review: '검토 요청', analysis: '분석 완료', revision: '보완 요청', unknown: '알림' }
export function notificationFront(item, review = false) {
  if (!item) return null
  const purpose = item.revision ? 'revision' : item.reviewRequestConfirmed || review && item.reviewStatus === 'pending' ? 'review'
    : item.frontPurpose ?? FRONT_TYPES.get(item.type) ?? (!item.type && ['deviation', 'trend'].includes(item.kind) ? item.kind : 'unknown')
  const category = ['deviation', 'trend'].includes(purpose) ? 'yield' : purpose === 'analysis' ? 'analysis' : purpose === 'review' || purpose === 'revision' ? 'review' : purpose === 'report' ? 'report' : 'unknown'
  const tone = category === 'yield' ? purpose : category === 'unknown' ? 'neutral' : 'primary'
  const detail = category === 'yield' ? item.yieldDetail : null
  const value = detail ? detail.yieldPct : category === 'yield' ? item.yield : null
  const limit = detail ? detail.yieldLowerLimit : category === 'yield' ? item.limit : null
  const numeric = Number.isFinite(value) && Number.isFinite(limit)
  const graph = numeric && Array.isArray(item.recent) && item.recent.length >= 4 && item.recent.slice(-4).every(Number.isFinite)
  const title = (purpose !== 'review' && FRONT_TITLES.get(item.type)) || item.popupTitle || item.title || FRONT_LABELS[purpose] || FRONT_LABELS.unknown
  return { purpose, category, tone, label: FRONT_LABELS[purpose] ?? FRONT_LABELS.unknown, title,
    action: item.frontAction ?? (category === 'yield' ? '수율 대시보드에서 보기' : category === 'review' ? '보고서 열기' : category === 'analysis' ? '결과 확인하기' : '지금 확인하기'),
    measurement: numeric ? { value, limit, process: detail ? detail.processName ?? '공정' : '타정', unit: detail ? detail.unit : '%' } : null, graph }
}
