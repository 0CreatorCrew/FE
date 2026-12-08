import { ROLE } from '../role'

const accounts = [
  { username: 'pro', password: '1234', role: ROLE.PROCESS },
  { username: 'qa', password: '1234', role: ROLE.QUALITY },
]

// #38의 서버 응답으로 교체할 임시 계정 판별이다. 비밀번호는 응답에 싣지 않는다.
export function mockLogin({ username = '', password = '' } = {}) {
  if (!username.trim() || !password) throw new Error('아이디와 비밀번호를 입력해 주세요.')
  const account = accounts.find((item) => item.username === username && item.password === password)
  if (!account) throw new Error('아이디 또는 비밀번호가 일치하지 않습니다.')
  return { role: account.role }
}
