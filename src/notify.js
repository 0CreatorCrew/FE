// 알림 센터의 상태. 위 줄의 알림 단추와 알림 판이 같이 쓴다.
import { reactive } from 'vue'
import { api } from './api'

export const notify = reactive({
  open: false,
  loading: true,
  loaded: false,
  failed: false,
  error: null,
  items: [],
  get unread() {
    return this.items.length
  },
  async load() {
    this.loading = true
    this.failed = false
    this.error = null
    try {
      this.items = await api.notifications()
      this.loaded = true
    } catch (error) {
      this.error = error // 안내가 코드에 맞는 글을 고르게 남겨 둔다
      // 실패하면 스켈레톤을 멈추고 알림 센터가 다시 불러오기를 보인다
      this.items = []
      this.failed = true
    }
    this.loading = false
    return this.items
  },
  toggle() {
    this.open = !this.open
    if (this.open && !this.loaded) this.load()
  },
  close() {
    this.open = false
  },
  // 누른 알림은 목록에서 빠진다.
  dismiss(id) {
    this.items = this.items.filter((x) => x.id !== id)
  },
})
