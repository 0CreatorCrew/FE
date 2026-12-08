// 전면 알림은 같은 공정 알림 목록을 사용하고 actor 해제 시 조회·타이머를 함께 무효화한다.
import { reactive } from 'vue'
import { notify } from './notify'
import { flow } from './flow'
import { INCIDENT_KIND } from './status'
import { revisionTarget } from './rcaRevision'
import { reportEntryState } from './qaReportNavigation'

const ALARM_DELAY = 2000
const sameCase = (a, b) => String(a.code) === String(b.code) && String(a.batch) === String(b.batch)
export function selectProcessAlarm(items, confirmed, closed) {
  return items.find(n => n.revision && !n.frontClosed && !n.read) ?? (!confirmed
    ? items.find(n => n.kind === INCIDENT_KIND.DEVIATION && !closed.has(n.id) && !items.some(r => r.revision && sameCase(r, n))) : null) ?? null
}
export function alarmTarget(item, review, route, history) {
  if (item.revision) return revisionTarget(item.identity)
  if (review) {
    const target = typeof item.to === 'string' ? { path: item.to } : item.to
    return { ...target, state: reportEntryState(item.identity, route, history) }
  }
  return { path: '/monitoring', query: { batch: String(item.batch ?? item.title.match(/\d+/)?.[0] ?? '') } }
}
export function createProcessAlarm(center, workflow) {
  const closed = new Set()
  let timer, pending = null, generation = 0
  function cancel() { clearTimeout(timer); pending = null }
  const state = reactive({
    active: false, item: null,
    get processing() { return center.processing },
    activate(active) {
      ++generation; cancel(); this.active = active; this.item = null
      if (active) void this.arm()
    },
    async arm(delay = ALARM_DELAY) {
      const version = generation
      if (!this.active) return
      const items = center.loaded ? center.items : await center.load()
      if (this.active && version === generation) this.receive(items, delay)
    },
    receive(items, delay = ALARM_DELAY) {
      if (!this.active) return
      if (this.item && items.some(n => n.id === this.item.id && (!n.revision || !n.frontClosed))) return
      this.item = null
      const next = selectProcessAlarm(items, workflow.confirmed, closed)
      if (pending === next?.id) return
      cancel()
      if (!next) return
      const version = generation
      pending = next.id
      timer = setTimeout(() => {
        pending = null
        const current = selectProcessAlarm(center.items, workflow.confirmed, closed)
        if (this.active && version === generation && current?.id === next.id) this.item = current
      }, delay)
    },
    async close() {
      const item = this.item, version = generation
      if (!item || this.processing) return false
      if (item.revision && !(await center.closeFront(item))) return false
      if (!this.active || version !== generation) return false
      if (!item.revision) closed.add(item.id)
      this.item = null
      this.receive(center.items)
      return true
    },
    async visit(item) {
      const version = generation
      if (!this.active || this.item?.id !== item.id || !(await center.visit(item))) return false
      if (!this.active || version !== generation) return false
      this.item = null
      this.receive(center.items)
      return true
    },
    reset() { closed.clear(); cancel(); this.item = null; if (this.active) void this.arm() },
  })
  return state
}
export const alarm = createProcessAlarm(notify, flow)
