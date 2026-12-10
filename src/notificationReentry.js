import { onActivated, onBeforeUnmount, onDeactivated } from 'vue'

export function createNotificationReentry() {
  const readers = new Set()
  const matches = (value, target, owner) => value && value.personId === owner.personId && value.role === owner.role &&
    value.version === owner.version && value.path === target.path && String(value.incidentId) === String(target.params.incidentId)
  return {
    register(identity, reload) { const reader = { identity, reload }; readers.add(reader); return () => readers.delete(reader) },
    async request(target, owner, signal) {
      signal?.throwIfAborted()
      const reader = [...readers].find(item => matches(item.identity(), target, owner))
      if (!reader) throw new Error('현재 보고서를 새로 불러올 수 없습니다')
      const result = await reader.reload()
      signal?.throwIfAborted()
      if (!result || String(result.incidentId) !== String(target.params.incidentId)) throw new Error('현재 보고서를 다시 불러오지 못했습니다. 처리 상태를 확인해 주세요')
      return readers.has(reader) && matches(reader.identity(), target, owner)
    },
  }
}
export const notificationReentry = createNotificationReentry()
export function useNotificationReentry(identity, reload) {
  let active = true
  const stop = notificationReentry.register(() => active ? identity() : null, reload)
  onActivated(() => { active = true })
  onDeactivated(() => { active = false })
  onBeforeUnmount(stop)
}
