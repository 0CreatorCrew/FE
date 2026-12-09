import { INCIDENT_KIND } from './status'

const YIELD_KINDS = new Map([['수율 일탈', INCIDENT_KIND.DEVIATION], ['수율 이상', INCIDENT_KIND.TREND]])

function requireValue(valid) {
  if (!valid) throw new Error('알림 응답 형식을 확인해 주세요')
}

function integer(value, minimum = 1, nullable = false) {
  if (nullable && value === null) return null
  requireValue(Number.isSafeInteger(value) && value >= minimum)
  return value
}

function text(value, nullable = false) {
  if (nullable && value === null) return null
  requireValue(typeof value === 'string')
  return value
}

function decimal(value) {
  if (value === null) return null
  requireValue(typeof value === 'number' || typeof value === 'string' && /^[+-]?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(value))
  requireValue(Number.isFinite(Number(value)))
  return Number(value)
}

function target(value) {
  requireValue(value && typeof value === 'object')
  return {
    orderId: integer(value.order_id), batchNo: text(value.batch_no),
    stepNo: integer(value.step_no, 1, true), incidentId: integer(value.incident_id, 1, true),
    processName: text(value.process_name, true), report: text(value.report, true),
  }
}

function yieldDetail(value) {
  if (value === null) return null
  requireValue(value && typeof value === 'object')
  return {
    processName: text(value.process_name, true), yieldPct: decimal(value.yield_pct),
    yieldLowerLimit: decimal(value.yield_lower_limit), shortfall: decimal(value.shortfall), unit: text(value.unit),
  }
}

export const requireNotificationId = (value) => integer(value)
export const requireNotificationCursor = value => integer(value, 0)

export function readNotificationItem(value) {
  requireValue(value && typeof value === 'object' && typeof value.read === 'boolean')
  const destination = target(value.target), detail = yieldDetail(value.yield_detail)
  return {
    id: integer(value.notification_id), recipientId: integer(value.recipient_id),
    createdAt: text(value.created_at), readAt: text(value.read_at, true), read: value.read, unread: !value.read,
    type: text(value.notification_type), typeLabel: text(value.type_label), kind: YIELD_KINDS.get(value.notification_type) ?? null,
    title: text(value.title), popupTitle: text(value.popup_title), text: text(value.summary),
    batch: destination.batchNo, target: destination, yieldDetail: detail,
  }
}

export function readNotificationCount(value) {
  return integer(value?.unread_count, 0)
}

export function readNotificationPage(value) {
  requireValue(Array.isArray(value?.items))
  return {
    items: value.items.map(readNotificationItem), unreadCount: readNotificationCount(value),
    nextBeforeId: integer(value.next_before_id, 1, true),
  }
}

export function readNotificationReceipt(value) {
  const notification = readNotificationItem(value?.notification)
  requireValue(notification.read)
  return { notification, unreadCount: readNotificationCount(value) }
}

export function mergeNotifications(items, incoming) {
  return [...new Map([...items, ...incoming].map((item) => [item.id, item])).values()]
}

export function readNotificationBatch(value) {
  return { orderId: integer(value?.order_id), batchNo: text(value?.batch_no), productCode: text(value?.product_code) }
}

export function readNotificationEvent(frame) {
  requireValue(frame.event === 'notification' && typeof frame.id === 'string' && /^[1-9]\d*$/.test(frame.id))
  const value = JSON.parse(frame.data)
  requireValue(value?.type === 'notification')
  const notification = readNotificationItem(value.content)
  requireValue(integer(Number(frame.id)) === notification.id)
  return { notification, unreadCount: readNotificationCount(value) }
}

export function preserveNotification(previous, incoming) {
  if (!previous) return incoming
  if (previous.read && !incoming.read) return previous
  const target = previous.target?.incidentId != null && incoming.target?.incidentId == null ? previous.target : incoming.target
  return { ...incoming, target, readAt: incoming.readAt ?? previous.readAt }
}

export function orderNotifications(items) {
  return items.sort((a, b) => (Date.parse(b.createdAt) - Date.parse(a.createdAt) || b.id - a.id))
}
