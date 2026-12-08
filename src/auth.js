import { reactive } from 'vue'
import { api } from './api'
import { observeAuthentication } from './http'
import { REAL_AUTH } from './authConfig'
import { role, roleInfo, roleRedirect, LOGIN_PATH } from './role'
import { businessOwner, selectBusinessOwner } from './businessStorage'

export const AUTH_STATE = { IDLE: 'idle', CHECKING: 'checking', READY: 'ready', ERROR: 'error' }
const EXPIRED_MESSAGE = '로그인이 만료되었습니다. 다시 로그인해 주세요.'

export function authRouteRedirect(session, value, to) {
  if (session.status === AUTH_STATE.CHECKING || session.pending || session.reloading) return null
  return !value || to.path === LOGIN_PATH ? roleRedirect(value, to) : null
}

export function createAuthSession({ transport, roles, real, owner, selectOwner, reload }) {
  let version = 0, checking = null, mutations = Promise.resolve(), profileRead = null, needsDocumentReload = false
  const state = reactive({ user: null, status: real ? AUTH_STATE.IDLE : AUTH_STATE.READY, error: '', pending: false, reloading: false })
  const clear = () => { state.user = null; roles.clear() }
  function fail(error, mine) {
    if (mine !== version) return
    clear()
    state.status = AUTH_STATE.ERROR
    state.reloading = false
    state.error = error.name === 'AbortError' ? '로그인 상태 확인이 취소되었습니다. 다시 시도해 주세요.'
      : error.status === 401 ? EXPIRED_MESSAGE : error.message || '로그인 상태를 확인하지 못했습니다.'
  }
  function reloadPage(path, navigate) {
    needsDocumentReload = true
    state.reloading = true
    try { reload(path, navigate) }
    catch { throw new Error('화면을 다시 열지 못했습니다. 다시 시도해 주세요.') }
  }
  function accept(user, mine, refresh = false) {
    if (mine !== version) return null
    if (real && (refresh || needsDocumentReload || owner() !== String(user.personId))) {
      selectOwner(user.personId)
      reloadPage(roleInfo(user.role).start, refresh)
      return null
    }
    state.user = user
    roles.login(user.role)
    state.status = AUTH_STATE.READY
    return user
  }
  async function restore() {
    const mine = ++version
    profileRead = new AbortController()
    const options = { signal: profileRead.signal }
    clear()
    state.status = AUTH_STATE.CHECKING
    state.error = ''
    try {
      const status = await transport.authStatus(options)
      if (mine !== version) return
      if (typeof status?.authenticated !== 'boolean') throw new Error('로그인 상태 응답을 확인하지 못했습니다.')
      if (status.authenticated) accept(await transport.currentUser(options), mine)
      else state.status = AUTH_STATE.READY
    } catch (error) { fail(error, mine) }
  }
  // 이미 확인한 동일 사용자라면 화면과 세대를 유지하고, 변경·실패는 즉시 차단한다.
  async function recheck() {
    let mine = version
    profileRead = new AbortController()
    const options = { signal: profileRead.signal }
    try {
      const status = await transport.authStatus(options)
      if (mine !== version) return
      if (typeof status?.authenticated !== 'boolean') throw new Error('로그인 상태 응답을 확인하지 못했습니다.')
      if (!status.authenticated) { expired(mine); return }
      const user = await transport.currentUser(options)
      if (mine !== version) return
      if (user.personId !== state.user?.personId || user.role !== state.user?.role || owner() !== String(user.personId)) {
        mine = ++version; clear(); state.status = AUTH_STATE.CHECKING
        accept(user, mine, true)
      } else { Object.assign(state.user, user); state.error = '' }
    } catch (error) { fail(error, mine) }
  }
  function ensure(force = false) {
    if (!real || state.pending || state.reloading) return Promise.resolve()
    if (checking) return checking
    if (!force && state.status !== AUTH_STATE.IDLE) return Promise.resolve()
    checking = (force && state.user && state.status === AUTH_STATE.READY ? recheck() : restore()).finally(() => { checking = null })
    return checking
  }
  function mutate(task) {
    const mine = ++version
    profileRead?.abort()
    state.pending = true
    state.error = ''
    clear()
    const next = mutations.catch(() => {}).then(() => task(mine))
    mutations = next
    return next.finally(() => { if (mine === version) state.pending = false })
  }
  function login(credentials) {
    return mutate(async (mine) => {
      let signedIn = false
      try {
        const result = await transport.login(credentials)
        signedIn = true
        if (mine !== version) return null
        profileRead = new AbortController()
        const user = real ? await transport.currentUser({ signal: profileRead.signal }) : { role: result.role, name: roleInfo(result.role).name, department: null }
        return accept(user, mine, real)
      } catch (error) {
        fail(error, mine)
        if (mine !== version) return null
        if (error.status === 401 && !signedIn) {
          state.status = AUTH_STATE.READY
          state.error = '아이디 또는 비밀번호가 일치하지 않습니다.'
        }
        throw new Error(state.error)
      }
    })
  }
  function logout() {
    const previous = state.user, previousRole = roles.value
    return mutate(async (mine) => {
      try {
        if (real) await transport.logout()
      } catch (error) {
        if (mine !== version) return
        state.user = previous
        state.status = previousRole ? AUTH_STATE.READY : AUTH_STATE.ERROR
        if (previousRole) roles.login(previousRole)
        state.error = '서버 로그아웃을 확인하지 못했습니다. ' + (error.message || '다시 시도해 주세요.')
        throw new Error(state.error)
      }
      if (mine !== version) return
      state.status = AUTH_STATE.READY
      if (real) {
        try { reloadPage(LOGIN_PATH, true) }
        catch (error) { fail(error, mine); throw error }
      }
    })
  }
  function expired(mine) {
    if (!real || mine !== version || state.pending) return
    ++version
    profileRead?.abort()
    clear()
    state.status = AUTH_STATE.READY
    state.error = EXPIRED_MESSAGE
  }
  return Object.assign(state, { ensure, login, logout, expired, version: () => version })
}

export const auth = createAuthSession({ transport: api, roles: role, real: REAL_AUTH,
  owner: businessOwner, selectOwner: selectBusinessOwner,
  reload: (path, navigate) => {
    // hashchange를 내면 재로딩 중인 라우터 가드가 이동을 취소한다.
    if (navigate) window.history.replaceState(window.history.state, '', '#' + path)
    window.location.reload()
  },
})
observeAuthentication(auth)
