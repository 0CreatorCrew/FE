import { notificationBatchVisible } from './notificationVisibility'
import { reactive } from 'vue'
import { api } from './api'
import { QA_NOTICE_ACTION } from './qaNotices'
import { toast } from './toast'
import { QA_REVIEW } from './reviews'

export function createQaNotify(load, save, fail) {
  let roleVersion = 0,
    loadVersion = 0
  const state = reactive({
    active: false,
    open: false,
    loading: false,
    failed: false,
    processing: false,
    items: [],
    get unread() {
      return this.items.filter((n) => n.unread).length
    },
    get item() {
      return this.active && !this.failed ? (this.items.find((n) => !n.frontClosed) ?? null) : null
    },
    activate(active) {
      ++roleVersion
      ++loadVersion
      Object.assign(this, { active, open: false, loading: false, failed: false, processing: false, items: [] })
      if (active) void this.load()
    },
    async load() {
      if (!this.active) return
      const loadVersionAtStart = ++loadVersion
      this.loading = true
      this.failed = false
      try {
        const items = await load()
        if (this.active && loadVersionAtStart === loadVersion) {
          this.items = items.filter(notificationBatchVisible)
          if (this.items.some((n) => !n.frontClosed)) this.open = false
        }
      } catch {
        if (this.active && loadVersionAtStart === loadVersion) {
          this.items = []
          this.failed = true
        }
      } finally {
        if (loadVersionAtStart === loadVersion) this.loading = false
      }
    },
    toggle() {
      this.open = !this.open
      if (this.open) void this.load()
    },
    closeCenter() {
      this.open = false
    },
    close() {
      return this.item ? this.mark(this.item, QA_NOTICE_ACTION.CLOSE) : Promise.resolve(false)
    },
    async visit(item) {
      const opened = await this.mark(item, QA_NOTICE_ACTION.READ)
      if (opened) this.open = false
      return opened
    },
    async mark(item, action) {
      if (!this.active || this.processing || !this.items.some((n) => n.id === item.id)) return false
      this.processing = true
      const roleVersionAtStart = roleVersion
      try {
        const receipt = await save(item.identity, action)
        if (!this.active || roleVersionAtStart !== roleVersion) return false
        // 확인 기록보다 먼저 시작한 조회가 저장 결과를 되돌리지 못하게 한다.
        ++loadVersion
        this.loading = false
        this.items = this.items.map((n) =>
          n.id === item.id
            ? {
                ...n,
                ...receipt,
                frontClosed: !(n.pending ?? n.reviewStatus === QA_REVIEW.PENDING) || receipt.frontClosed,
                unread: (n.pending ?? n.reviewStatus === QA_REVIEW.PENDING) && !receipt.read,
              }
            : n,
        )
        return true
      } catch (e) {
        if (this.active && roleVersionAtStart === roleVersion) fail(e.message || '알림 확인 상태를 저장하지 못했습니다')
        return false
      } finally {
        if (roleVersionAtStart === roleVersion) this.processing = false
      }
    },
  })
  return state
}

export const qaNotify = createQaNotify(
  () => api.qaNotifications(),
  (identity, action) => api.saveQaNotice(identity, action),
  (message) => toast.show('fail', message),
)
