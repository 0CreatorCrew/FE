import { ROLE } from './role'
const HIDDEN = new Set(['CAPA 완료', '유효성 평가'])
export const notificationVisible = (item, role) => role !== ROLE.PROCESS || !HIDDEN.has(item.type)

// 전체 페이지를 확인한다. 서버 전체 수에서 현재 페이지의 숨김 수만 빼지 않는다.
export function visibleNotificationTransport(api, identity) {
  async function count(options = {}, first = null, confirmedReadId = null) {
    const owner = identity(), ids = new Set(), cursors = new Set()
    let page = first, beforeId, total = 0
    do {
      options.signal?.throwIfAborted()
      page ??= await api.notificationPage({ limit: 200, ...(beforeId == null ? {} : { beforeId }) }, options)
      if (identity().personId !== owner.personId || identity().role !== owner.role) throw new DOMException('계정 변경', 'AbortError')
      for (const item of page.items) {
        if (item.recipientId !== owner.personId) throw new Error('다른 사용자의 알림 응답입니다')
        if (item.id !== confirmedReadId && !ids.has(item.id) && !item.read && notificationVisible(item, owner.role)) total++
        ids.add(item.id)
      }
      beforeId = page.nextBeforeId
      if (beforeId !== null && cursors.has(beforeId)) throw new Error('알림 페이지를 확인하지 못했습니다')
      cursors.add(beforeId); page = null
    } while (beforeId !== null)
    return total
  }
  async function review(page, options) {
    const owner = identity()
    if (owner.role !== ROLE.QUALITY || import.meta.env.VITE_RCA_REPORT_API !== 'real' || typeof api.serverRcaReport !== 'function') return page
    const items = await Promise.all(page.items.map(async item => {
      if (item.type !== 'RCA 완료' || item.target.report !== 'rca' || !Number.isSafeInteger(item.target.incidentId)) return item
      try {
        const report = await api.serverRcaReport({ incidentId: item.target.incidentId, batch: item.target.batchNo }, options)
        if (identity().personId !== owner.personId || identity().role !== owner.role) return item
        const body = report?.serverRcaReport
        if (report.realRcaReport && report.incidentId === item.target.incidentId && report.batch === item.target.batchNo && body?.status === 'RCA 보고서 검토 중' && body.can_approve === true) {
          return { ...item, title: `RCA 보고서 승인 요청, Batch ${item.target.batchNo}`, popupTitle: 'RCA 보고서 승인 요청', reviewRequestConfirmed: true }
        }
      } catch { /* 제출 상태를 확인하지 못하면 원래 서버 표시를 유지한다. */ }
      return item
    }))
    return { ...page, items }
  }
  return { ...api,
    async notificationPage(query, options) {
      const page = await api.notificationPage(query, options)
      return identity().role === ROLE.PROCESS ? { ...page, unreadCount: await count(options, query?.beforeId == null ? page : null) } : review(page, options)
    },
    notificationUnreadCount: options => identity().role === ROLE.PROCESS ? count(options) : api.notificationUnreadCount(options),
    async readNotification(id, options) {
      const result = await api.readNotification(id, options)
      return identity().role === ROLE.PROCESS ? { ...result, unreadCount: await count(options, null, result.notification.read ? id : null) } : result
    },
  }
}
