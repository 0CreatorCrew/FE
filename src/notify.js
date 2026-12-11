// 알림 센터의 상태. 위 줄의 알림 단추와 알림 판이 같이 쓴다.
import { notificationBatchVisible } from './notificationVisibility'
import { reactive } from 'vue'
import { toast } from './toast'
import { api } from './api'

let loadVersion = 0, roleVersion = 0
const dismissed = new Set()
export const notify = reactive({
  open: false,
  loading: true,
  loaded: false,
  failed: false,
  processing: false,
  error: null,
  items: [],
  get unread() {
    return this.items.filter(item => item.unread !== false).length
  },
  deactivate() {
    ++roleVersion
    ++loadVersion
    Object.assign(this, { open: false, loading: false, loaded: false, failed: false, error: null, processing: false, items: [] })
  },
  async load() {
    const version = ++loadVersion
    this.loading = true
    this.failed = false
    this.error = null
    try {
      const items = await api.notifications()
      if (version !== loadVersion) return this.items
      this.items = items.filter(item => notificationBatchVisible(item) && (item.revision || !dismissed.has(item.id)))
      this.loaded = true
    } catch (error) {
      if (version !== loadVersion) return this.items
      this.error = error
      // 실패하면 스켈레톤을 멈추고 알림 센터가 다시 불러오기를 보인다
      this.items = []
      this.failed = true
    }
    this.loading = false
    return this.items
  },
  toggle() {
    this.open = !this.open
    if (this.open) void this.load()
  },
  close() {
    this.open = false
  },
  visit(item) { return this.markRevision(item, true) },
  closeFront(item) { return this.markRevision(item, false) },
  async markRevision(item, read) {
    if (!item.revision) return true
    if (this.processing) return false
    this.processing = true
    const version = roleVersion
    try {
      await (read ? api.readRcaRevisionNotice(item.identity) : api.closeRcaRevisionNotice(item.identity))
      if (version !== roleVersion) return false
      ++loadVersion
      this.loading = false
      this.items = this.items.map(n => n.id === item.id ? { ...n, frontClosed: true, ...(read ? { read: true, unread: false } : {}) } : n)
      return true
    } catch (error) { if (version === roleVersion) toast.show('fail', error.message || '알림 확인 상태를 저장하지 못했습니다'); return false }
    finally { if (version === roleVersion) this.processing = false }
  },
  // 보완 요청은 읽은 뒤에도 목록에서 다시 열 수 있다.
  dismiss(id) {
    if (!this.items.find(item => item.id === id)?.revision) dismissed.add(id)
    this.items = this.items.filter((x) => x.id !== id || x.revision)
  },
})
