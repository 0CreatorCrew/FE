import { reactive } from 'vue'
import { notificationRow } from './notificationPresentation'

// 목록 과거 자료가 아닌, 단일 구독이 수락한 새 이벤트만 받는다.
export function createNotificationAlarm(requests, context, visit, message) {
  const state = reactive({ queue: [] }), seen = new Set()
  return {
    server: true,
    get active() { return context.active },
    get processing() { return context.processing },
    get item() {
      if (!context.active) return null
      const item = state.queue[0]
      return item ? notificationRow(requests.items.find(value => value.id === item.id) ?? item) : null
    },
    receive(item) {
      if (!context.active || !item || item.recipientId !== requests.personId || item.read || seen.has(item.id)) return false
      seen.add(item.id); state.queue.push(item); return true
    },
    close() { if (context.processing) return false; state.queue.shift(); return true },
    remove(id) { state.queue = state.queue.filter(item => item.id !== id) },
    reset() { state.queue = []; seen.clear() },
    visit, message,
  }
}
