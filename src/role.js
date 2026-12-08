import { REAL_AUTH } from './authConfig'
import { reactive } from 'vue'

export const ROLE = { PROCESS: 'process', QUALITY: 'quality' }
export const LOGIN_PATH = '/login'
export const ROLE_SELECTION = '/select-role'
// 이전 yield-selected-role 값은 로그인으로 복원하지 않는다.
export const ROLE_STORAGE_KEY = 'yield-login-role'
export const ROLE_OPTIONS = [
  { value: ROLE.PROCESS, label: '공정 엔지니어', name: '유경모', start: '/monitoring', qa: false },
  { value: ROLE.QUALITY, label: '품질 담당자', name: '이품질', start: '/qa/monitoring', qa: true },
]
export const roleInfo = (value) => ROLE_OPTIONS.find((item) => item.value === value) ?? null
export const validRole = (value) => roleInfo(value)?.value ?? null

// 화면 이동 구분이다. 서버 인증이나 권한 검증을 대신하지 않는다.
export function roleRedirect(value, to) {
  const selected = roleInfo(value)
  if (!selected) return to.path === LOGIN_PATH ? null : LOGIN_PATH
  if (to.path === LOGIN_PATH || to.path === ROLE_SELECTION) return selected.start
  // 없는 주소는 어느 역할이든 404 화면을 본다. 있는 화면만 역할에 맞는지 따진다
  if (!to.meta?.missing && Boolean(to.meta?.qa) !== selected.qa) return selected.start
  return null
}

export function createRoleSession(storage) {
  let saved = null
  try {
    saved = validRole(storage.getItem(ROLE_STORAGE_KEY))
  } catch {
    /* 읽을 수 없으면 다시 로그인한다 */
  }
  return reactive({
    value: saved,
    login(value) {
      if (!validRole(value)) throw new Error('사용자 역할을 확인해 주세요')
      storage.setItem(ROLE_STORAGE_KEY, value)
      this.value = value
    },
    clear() {
      storage.removeItem(ROLE_STORAGE_KEY)
      this.value = null
    },
  })
}

export const role = createRoleSession(REAL_AUTH ? {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {},
} : {
  getItem: (key) => sessionStorage.getItem(key),
  setItem: (key, value) => sessionStorage.setItem(key, value),
  removeItem: (key) => sessionStorage.removeItem(key),
})
