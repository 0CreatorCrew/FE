import { reactive } from 'vue'
import { createBusinessStorage } from './businessStorage'

export const SIDEBAR_MENU = Object.freeze({ MONITORING: 'monitoring', REPORTS: 'reports' })
// 메뉴의 실제 신규 자료 어댑터와 확인 지점이 준비된 경우에만 활성화한다.
export const SIDEBAR_MENUS = Object.freeze(Object.values(SIDEBAR_MENU))
export const sidebarDotVisible = (menu, active, pending) => SIDEBAR_MENUS.includes(menu) && menu !== active && Boolean(pending)
const ownerKey = (owner) => (owner ? JSON.stringify([owner.personId, owner.role, owner.version]) : '')

export function createSidebarHistory(storage) {
  const state = reactive({ owner: null, records: {}, seen: {}, error: null })
  let token = '',
    saved = null
  function persist() {
    try {
      saved?.setItem('yield-sidebar-history:' + state.owner.role, JSON.stringify(state.seen))
      state.error = null
    } catch (error) {
      state.error = error
    }
  }
  return Object.assign(state, {
    bind(owner) {
      const next = ownerKey(owner)
      if (token === next) return
      token = next
      state.owner = owner
      state.records = {}
      state.seen = {}
      state.error = null
      saved = owner ? createBusinessStorage(storage, true, owner.personId) : null
      try {
        const value = JSON.parse(saved?.getItem('yield-sidebar-history:' + owner?.role) || '{}')
        if (!value || Array.isArray(value) || typeof value !== 'object' || Object.values(value).some((v) => v !== true))
          throw new Error('사이드바 확인 기록을 읽지 못했습니다')
        state.seen = value
      } catch (error) {
        state.error = error
      }
    },
    token: () => token,
    accept(records, mine) {
      if (!token || mine !== token) return false
      for (const [menu, items] of Object.entries(records)) {
        if (SIDEBAR_MENUS.includes(menu)) state.records[menu] = [...new Map(items.map((item) => [item.key, item])).values()]
      }
      return true
    },
    capture: () => ({
      token,
      records: Object.values(state.records)
        .flat()
        .map((item) => ({ ...item })),
    }),
    confirmDocument(evidence, snapshot) {
      if (snapshot.token !== token || !evidence.ref) return false
      return this.confirm(
        snapshot.records.filter(
          (item) =>
            item.menu === SIDEBAR_MENU.REPORTS &&
            item.ref === evidence.ref &&
            (evidence.documentId ? item.documentId === evidence.documentId : evidence.documentNo && item.documentNo === evidence.documentNo),
        ),
        snapshot.token,
      )
    },
    confirm(items, mine) {
      if (!token || mine !== token) return false
      for (const item of items) if (SIDEBAR_MENUS.includes(item.menu)) state.seen[item.key] = true
      persist()
      return true
    },
    pending: (menu) => SIDEBAR_MENUS.includes(menu) && (state.records[menu] ?? []).some((item) => !state.seen[item.key]),
  })
}
