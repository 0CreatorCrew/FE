import { reactive } from 'vue'
import { api } from './api'
import { QA_NOTICE_ACTION } from './qaNotices'
import { toast } from './toast'
import { QA_REVIEW } from './reviews'

export function createQaNotify(load, save, fail) {
  let generation = 0, turn = 0
  const state = reactive({
    active: false, open: false, loading: false, failed: false, processing: false, items: [],
    get unread() { return this.items.filter((n) => n.unread).length },
    get item() { return this.active && !this.loading && !this.failed ? this.items.find((n) => !n.frontClosed) ?? null : null },
    activate(active) {
      ++generation
      ++turn
      Object.assign(this, { active, open: false, loading: false, failed: false, processing: false, items: [] })
      if (active) void this.load()
    },
    async load() {
      if (!this.active) return
      const ticket = ++turn
      this.loading = true
      this.failed = false
      try {
        const items = await load()
        if (this.active && ticket === turn) {
          this.items = items
          if (items.some((n) => !n.frontClosed)) this.open = false
        }
      } catch {
        if (this.active && ticket === turn) { this.items = []; this.failed = true }
      } finally { if (ticket === turn) this.loading = false }
    },
    toggle() { this.open = !this.open },
    closeCenter() { this.open = false },
    close() { return this.item ? this.mark(this.item, QA_NOTICE_ACTION.CLOSE) : Promise.resolve(false) },
    async visit(item) {
      const opened = await this.mark(item, QA_NOTICE_ACTION.READ)
      if (opened) this.open = false
      return opened
    },
    async mark(item, action) {
      if (!this.active || this.processing || !this.items.some((n) => n.id === item.id)) return false
      this.processing = true
      const ticket = generation
      try {
        const receipt = await save(item.identity, action)
        if (!this.active || ticket !== generation) return false
        ++turn
        this.loading = false
        this.items = this.items.map((n) => n.id === item.id ? { ...n, ...receipt, frontClosed: n.reviewStatus !== QA_REVIEW.PENDING || receipt.frontClosed, unread: n.reviewStatus === QA_REVIEW.PENDING && !receipt.read } : n)
        return true
      } catch (e) {
        if (this.active && ticket === generation) fail(e.message || '알림 확인 상태를 저장하지 못했습니다')
        return false
      } finally { if (ticket === generation) this.processing = false }
    },
  })
  return state
}

export const qaNotify = createQaNotify(() => api.qaNotifications(), (identity, action) => api.saveQaNotice(identity, action), (message) => toast.show('fail', message))
