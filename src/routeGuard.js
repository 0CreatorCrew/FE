import { roleRedirect, roleInfo, sessionScope } from './role'

const KNOWN = [851]
export function createRouteGuard(session, flow, canOpenProcessRca, realIncident = false) {
  return async to => {
    const current = sessionScope(session), redirect = roleRedirect(session.value, to)
    if (redirect) return redirect
    if (to.meta.missing) to.meta.qa = roleInfo(session.value)?.qa ?? false
    if (realIncident && to.meta.incidentDetail) return true
    if (to.meta.qa || !to.params.batch) return true
    const batch = to.params.batch, no = Number(batch), home = '/rca/' + no
    if (String(no) !== batch) return to.fullPath.replace('/' + batch, '/' + no)
    if (to.meta.menu === 'reports') {
      if (!KNOWN.includes(no)) return '/reports'
      if (to.meta.needs && !flow[to.meta.needs]) {
        let accessible = false
        try { accessible = await canOpenProcessRca(no) } catch { /* 조회 실패는 기존 진입 조건을 따른다 */ }
        if (!current()) return roleRedirect(session.value, to) ?? false
        return accessible ? true : flow.confirmed ? home : '/reports/' + no
      }
      return true
    }
    if (!KNOWN.includes(no)) return to.path === home ? true : '/rca'
    if (!flow.confirmed) return '/rca'
    return to.meta.needs && !flow[to.meta.needs] ? home : true
  }
}
export const finalRoleGuard = session => to => roleRedirect(session.value, to) ?? true
