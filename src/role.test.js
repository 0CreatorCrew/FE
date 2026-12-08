import { describe, expect, it } from 'vitest'
import { createRoleSession, roleInfo, roleRedirect, validRole, ROLE, LOGIN_PATH, ROLE_SELECTION, ROLE_STORAGE_KEY } from './role'

const target = (path, qa = false) => ({ path, meta: { qa } })
function memoryStorage(entries = []) {
  const values = new Map(entries)
  return { values, getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) }
}

describe('역할과 화면 이동', () => {
  it('두 역할만 허용하고 잘못된 저장값은 로그인 화면으로 안내한다', () => {
    expect(validRole(ROLE.PROCESS)).toBe(ROLE.PROCESS)
    expect(validRole(ROLE.QUALITY)).toBe(ROLE.QUALITY)
    for (const value of [null, '', 'admin', 'qa', 'constructor', {}, 0]) {
      expect(validRole(value)).toBeNull()
      expect(roleRedirect(value, target('/qa/reports', true))).toBe(LOGIN_PATH)
      expect(roleRedirect(value, target(LOGIN_PATH))).toBeNull()
      expect(roleRedirect(value, target(ROLE_SELECTION))).toBe(LOGIN_PATH)
    }
  })

  it('없는 주소는 어느 역할이든 다른 화면으로 보내지 않는다. 로그인하지 않았으면 로그인 화면으로 보낸다', () => {
    const missing = (path, qa) => ({ path, meta: { qa, missing: true } })
    for (const value of [ROLE.PROCESS, ROLE.QUALITY]) {
      expect(roleRedirect(value, missing('/abc', false))).toBeNull()
      expect(roleRedirect(value, missing('/qa/abc', true))).toBeNull()
    }
    expect(roleRedirect(null, missing('/abc', false))).toBe(LOGIN_PATH)
  })

  it('로그인 화면과 다른 역할 주소에서 자신의 시작 화면으로 한 번만 이동한다', () => {
    for (const value of [ROLE.PROCESS, ROLE.QUALITY]) {
      const info = roleInfo(value)
      expect(roleRedirect(value, target(LOGIN_PATH))).toBe(info.start)
      expect(roleRedirect(value, target(ROLE_SELECTION))).toBe(info.start)
      expect(roleRedirect(value, target('/other', !info.qa))).toBe(info.start)
      expect(roleRedirect(value, target(info.start, info.qa))).toBeNull()
    }
  })

  it('같은 역할의 상세 주소와 제품·배치·제출·후보 문맥은 변경하지 않는다', () => {
    const to = {
      ...target('/qa/reports/13/851/doc/submission', true),
      query: { code: '13', batch: '851', submission: 'submission', cause: 'R2', analysis: '1' },
    }
    const before = structuredClone(to)
    expect(roleRedirect(ROLE.QUALITY, to)).toBeNull()
    expect(to).toEqual(before)
    expect(roleRedirect(ROLE.PROCESS, target('/reports/851/rca'))).toBeNull()
  })
})

describe('탭 역할 보관과 해제', () => {
  it('역할을 복원하며 로그아웃과 다른 계정 로그인은 업무 저장값을 보존한다', () => {
    const business = [
      ['yield-rca-flow', '{"sent":true}'],
      ['yield-rca-drafts', '수정 본문'],
      ['yield-rca-submissions', '제출본'],
      ['yield-qa-reviews', '검토 결과'],
      ['yield-rca-chat', '물어보기 대화'],
      ['yield-qa-capa', '사건별 CAPA 분석과 검토 결과'],
    ]
    const storage = memoryStorage(business)
    const session = createRoleSession(storage)
    session.login(ROLE.PROCESS)
    expect(createRoleSession(storage).value).toBe(ROLE.PROCESS)
    session.clear()
    expect(session.value).toBeNull()
    expect(createRoleSession(storage).value).toBeNull()
    expect([...storage.values]).toEqual(business)
    session.login(ROLE.QUALITY)
    expect(createRoleSession(storage).value).toBe(ROLE.QUALITY)
    for (const [key, value] of business) expect(storage.getItem(key)).toBe(value)
  })

  it('이전 역할 선택 저장값만으로는 로그인되지 않는다', () => {
    for (const value of [ROLE.PROCESS, ROLE.QUALITY]) {
      const session = createRoleSession(memoryStorage([['yield-selected-role', value]]))
      expect(session.value).toBeNull()
      expect(roleRedirect(session.value, target(roleInfo(value).start, roleInfo(value).qa))).toBe(LOGIN_PATH)
    }
  })

  it('로그아웃 후 뒤로 가기와 직접 주소 입력에 해당하는 보호 경로는 로그인으로 보낸다', () => {
    const session = createRoleSession(memoryStorage())
    session.login(ROLE.QUALITY)
    session.clear()
    for (const to of [target('/monitoring'), target('/reports/851/rca'), target('/qa/monitoring', true), target('/qa/reports', true)]) {
      expect(roleRedirect(session.value, to)).toBe(LOGIN_PATH)
    }
  })

  it('저장값이 없거나 잘못됐거나 읽기에 실패하면 로그인 전이다', () => {
    expect(createRoleSession(memoryStorage()).value).toBeNull()
    expect(createRoleSession(memoryStorage([[ROLE_STORAGE_KEY, 'invalid']])).value).toBeNull()
    expect(
      createRoleSession({
        getItem() {
          throw new Error('storage')
        },
      }).value,
    ).toBeNull()
  })

  it('잘못된 역할과 저장 실패는 현재 역할을 바꾸지 않는다', () => {
    const storage = memoryStorage([[ROLE_STORAGE_KEY, ROLE.PROCESS]])
    const session = createRoleSession(storage)
    expect(() => session.login('invalid')).toThrow()
    storage.setItem = () => {
      throw new Error('storage')
    }
    expect(() => session.login(ROLE.QUALITY)).toThrow('storage')
    expect(session.value).toBe(ROLE.PROCESS)
    storage.removeItem = () => {
      throw new Error('storage')
    }
    expect(() => session.clear()).toThrow('storage')
    expect(session.value).toBe(ROLE.PROCESS)
  })
})
