import { isNavigationFailure, NavigationFailureType } from 'vue-router'
import { LOGIN_PATH, sessionScope } from './role'

export function createLogoutActions(state, session, navigate) {
  let current = () => true, operation = 0
  async function logout() {
    if (state.processing && current()) return false
    const token = ++operation
    state.processing = true
    state.error = ''
    state.failure = null
    let belongs = sessionScope(session)
    current = belongs
    try {
      if (session.value) session.clear()
      belongs = current = sessionScope(session)
      const failure = await navigate(LOGIN_PATH)
      if (!belongs()) return false
      if (isNavigationFailure(failure) && !isNavigationFailure(failure, NavigationFailureType.duplicated)) throw failure
      return true
    } catch (error) {
      if (operation === token && belongs()) {
        state.failure = error
        state.error = session.value ? '로그아웃하지 못했습니다. 다시 시도해 주세요.' : '로그아웃은 완료됐지만 로그인 화면으로 이동하지 못했습니다.'
      }
      return false
    } finally { if (operation === token) state.processing = false }
  }
  return { logout }
}
