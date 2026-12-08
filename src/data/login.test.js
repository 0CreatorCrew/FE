import { describe, expect, it } from 'vitest'
import { mockLogin } from './login'
import { ROLE, roleInfo } from '../role'

describe('임시 로그인 계정 판별', () => {
  it.each([
    ['pro', ROLE.PROCESS, '/monitoring'],
    ['qa', ROLE.QUALITY, '/qa/monitoring'],
  ])('%s 계정은 기존 역할과 시작 화면으로 연결하고 역할만 반환한다', (username, role, start) => {
    const result = mockLogin({ username, password: '1234' })
    expect(result).toEqual({ role })
    expect(roleInfo(result.role).start).toBe(start)
  })

  it.each([
    undefined, {}, { username: '', password: '' },
    { username: '   ', password: '1234' },
    { username: 'pro', password: '' }, { username: '', password: '1234' },
  ])('빈 입력은 거부한다', (credentials) => {
    expect(() => mockLogin(credentials)).toThrow('아이디와 비밀번호를 입력해 주세요.')
  })

  it.each([
    ['unknown', '1234'], ['PRO', '1234'], ['qa', 'wrong'], ['pro', 'wrong'],
    ['pro', ' 1234'], ['qa', '1234 '], ['pro', '1234\n'], ['pro', '    '],
  ])('잘못된 계정과 변형된 비밀번호는 거부한다', (username, password) => {
    expect(() => mockLogin({ username, password })).toThrow('아이디 또는 비밀번호가 일치하지 않습니다.')
  })
})
