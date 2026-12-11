import { analysisListBatchVisible } from './analysisListVisibility'
import { ROLE } from './role'
const filtered = role => role === ROLE.PROCESS || role === ROLE.QUALITY
export const notificationBatchVisible = item => analysisListBatchVisible(item?.target?.batchNo ?? item?.batch ?? item?.identity?.batch)
const HIDDEN = new Set(['CAPA 완료', '유효성 평가'])
export const notificationVisible = (item, role) => {
  if (!item || !notificationBatchVisible(item)) return false
  if (item.type === 'CAPA 보고서') return role === ROLE.QUALITY
  return role === ROLE.PROCESS ? !HIDDEN.has(item.type) : role !== ROLE.QUALITY || item.type !== 'RCA 완료' || item.reviewRequestConfirmed === true
}

// 전체 페이지를 확인한다. 서버 전체 수에서 현재 페이지의 숨김 수만 빼지 않는다.
export function visibleNotificationTransport(api, identity) {
  async function count(options = {}, first = null, confirmedReadId = null) {
    const owner = identity(), ids = new Set(), cursors = new Set()
    let page = first, beforeId, total = 0
    do {
      options.signal?.throwIfAborted()
      if (!page) page = await review(await api.notificationPage({ limit: 200, ...(beforeId == null ? {} : { beforeId }) }, options), options)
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
    if (typeof api.incidents === 'function') {
      const jobs = new Map()
      page = { ...page, items: await Promise.all(page.items.map(async item => {
        if (!notificationBatchVisible(item) || item.kind || !Number.isSafeInteger(item.target?.incidentId)) return item
        const key = JSON.stringify([item.target.incidentId, item.target.batchNo])
        if (!jobs.has(key)) jobs.set(key, api.incidents({ q: item.target.batchNo, limit: 100, offset: 0 }, options).then(result => {
          const matches = result.items.filter(row => row.incidentId === item.target.incidentId && row.batchNo === item.target.batchNo)
          return matches.length === 1 ? ({ '수율 일탈': 'deviation', '수율 이상': 'trend' })[matches[0].incidentType] : null
        }).catch(() => null))
        const kind = await jobs.get(key)
        return kind ? { ...item, kind } : item
      })) }
    }
    if (owner.role !== ROLE.QUALITY || import.meta.env.VITE_RCA_REPORT_API !== 'real' || typeof api.serverRcaReport !== 'function') return page
    const items = await Promise.all(page.items.map(async item => {
      if (!notificationBatchVisible(item) || item.type !== 'RCA 완료' || item.target.report !== 'rca' || !Number.isSafeInteger(item.target.incidentId)) return item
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
      const visible = await review(page, options)
      return { ...visible, unreadCount: filtered(identity().role) ? await count(options, query?.beforeId == null ? visible : null) : page.unreadCount }
    },
    notificationUnreadCount: options => filtered(identity().role) ? count(options) : api.notificationUnreadCount(options),
    async notificationEvents(handlers, options = {}) {
      if (identity().role !== ROLE.QUALITY && typeof api.incidents !== 'function') return api.notificationEvents(handlers, options)
      const owner = JSON.stringify(identity()), controller = new AbortController()
      const signal = options.signal ? AbortSignal.any([options.signal, controller.signal]) : controller.signal
      let queue = Promise.resolve(), failure = null
      try {
        await api.notificationEvents({ ...handlers, onEvent: event => {
          queue = queue.then(async () => {
            if (signal.aborted || owner !== JSON.stringify(identity())) return
            if (event.notification.recipientId !== identity().personId) return handlers.onEvent(event)
            const page = await review({ items: [event.notification] }, { ...options, signal })
            if (!signal.aborted && owner === JSON.stringify(identity())) handlers.onEvent({ ...event, notification: page.items[0] })
          }).catch(error => { failure = error; controller.abort() })
        } }, { ...options, signal })
        await queue
      } catch (error) { throw failure ?? error }
      if (failure) throw failure
    },
    async readNotification(id, options) {
      const result = await api.readNotification(id, options)
      const page = await review({ items: [result.notification] }, options)
      return { ...result, notification: page.items[0], unreadCount: filtered(identity().role) ? await count(options, null, result.notification.read ? id : null) : result.unreadCount }
    },
  }
}
