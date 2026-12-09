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

// 서버 로그아웃과 SPA 복귀를 분리해 이동 재시도에서 서버 요청을 반복하지 않는다.
export function createAuthenticatedLogout(state, session, auth, navigate) {
  const navigation = createLogoutActions(state, session, navigate)
  async function logout() {
    if (state.authenticating || state.processing || auth.pending) return false
    state.authenticating = true
    state.error = ''
    let version
    try {
      if (session.value || auth.recoverable) {
        const ending = auth.logout()
        version = auth.version()
        await ending
        if (version !== auth.version()) return false
      }
    } catch (error) {
      if (version !== undefined && version !== auth.version()) return false
      state.failure = error; state.error = error.message; return false
    }
    finally { state.authenticating = false }
    if (auth.reloading) return true
    if (session.value) return false
    return navigation.logout()
  }
  return { logout }
}
