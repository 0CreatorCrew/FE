import { expect, it, vi } from 'vitest'
import { createAuthSession, authRouteRedirect, AUTH_STATE } from './auth'
import { createRoleSession, ROLE } from './role'
import { ApiError } from './http'

const profile = { personId: 7, role: ROLE.PROCESS, name: '공정 사용자', department: null }
function setup() {
  const values = new Map(), roles = createRoleSession({ getItem: key => values.get(key), setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) })
  const transport = { authStatus: vi.fn(async () => ({ authenticated: true })), currentUser: vi.fn(async () => profile),
    login: vi.fn(), logout: vi.fn(async () => null) }
  const reload = vi.fn()
  const session = createAuthSession({ transport, roles, real: true, owner: () => '7', selectOwner: vi.fn(), reload })
  return { session, roles, transport, reload }
}

it('인증 재확인 네트워크 실패는 자료를 숨기지만 원래 상세 URL을 로그인으로 바꾸지 않는다', async () => {
  const { session, roles, transport, reload } = setup()
  await session.ensure()
  transport.authStatus.mockRejectedValueOnce(new ApiError(0, '서버에 닿지 못했습니다'))
  await session.ensure(true)
  expect(session.status).toBe(AUTH_STATE.ERROR)
  expect(session.user).toBeNull()
  expect(roles.value).toBeNull()
  expect(authRouteRedirect(session, roles.value, { path: '/reports/851', query: { from: 'list', batch: '851' } })).toBeNull()
  expect(reload).not.toHaveBeenCalled()
})
