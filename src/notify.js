// 알림 센터의 상태. 위 줄의 알림 단추와 알림 판이 같이 쓴다.
import { reactive } from 'vue'
import { api } from './api'

export const notify = reactive({
  open: false,
  loading: true,
  loaded: false,
  items: [],
  get unread() {
    return this.items.length
  },
  async load() {
    this.loading = true
    this.items = await api.notifications()
    this.loading = false
    this.loaded = true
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
