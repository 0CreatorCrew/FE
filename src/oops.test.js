import { describe, expect, it } from 'vitest'
import { ACT, LABEL, crashLine, oopsFor } from './oops'
import { ApiError } from './http'

describe('실패에 맞는 안내 고르기', () => {
  it('코드마다 글과 할 일이 다르다', () => {
    expect(oopsFor(new ApiError(401))).toEqual({ code: '401', line: '로그인이 풀렸습니다', act: ACT.LOGIN })
    expect(oopsFor(new ApiError(403))).toEqual({ code: '403', line: '볼 수 있는 권한이 없습니다', act: ACT.HOME })
    expect(oopsFor(new ApiError(404))).toEqual({ code: '404', line: '찾는 자료가 없습니다', act: ACT.HOME })
    expect(oopsFor(new ApiError(429)).act).toBe(ACT.RETRY)
    expect(oopsFor(new ApiError(500)).line).toBe('서버에서 오류가 났습니다')
    expect(oopsFor(new ApiError(502)).line).toBe('서버가 잠시 쉬고 있습니다')
    expect(oopsFor(new ApiError(503)).line).toBe('서버를 점검하고 있습니다')
    expect(oopsFor(new ApiError(408)).line).toBe(oopsFor(new ApiError(504)).line)
  })

  it('서버에 닿지 못한 경우(0)는 코드를 적지 않고 까닭을 나눈다', () => {
    expect(oopsFor(new ApiError(0, '서버에 닿지 못했습니다'))).toEqual({ code: '', line: '서버에 닿지 못했습니다', act: ACT.RETRY })
    expect(oopsFor(new ApiError(0, '서버가 제때 답하지 않았습니다')).line).toBe('서버가 제때 답하지 않았습니다')
    expect(oopsFor(new ApiError(0, '서버에 닿지 못했습니다'), false).line).toBe('인터넷 연결이 끊겼습니다')
  })

  it('표에 없는 코드: 500대는 서버 오류로, 400대는 보통 안내로 본다', () => {
    expect(oopsFor(new ApiError(507))).toEqual({ code: '507', line: '서버에서 오류가 났습니다', act: ACT.RETRY })
    expect(oopsFor(new ApiError(422))).toEqual({ code: '422', line: '불러오지 못했습니다', act: ACT.RETRY })
  })

  it('코드가 없는 오류와 틀린 값은 보통 안내와 다시 불러오기다', () => {
    const plain = { code: '', line: '불러오지 못했습니다', act: ACT.RETRY }
    for (const e of [new Error('x'), null, undefined, true, 'fail', { status: '404' }, { status: 200 }, { status: 999 }, { status: 4.5 }]) expect(oopsFor(e)).toEqual(plain)
  })

  it('서버가 준 글은 그대로 보이지 않는다(화면 글자는 표의 것만)', () => {
    expect(oopsFor(new ApiError(500, 'Traceback (most recent call last)')).line).toBe('서버에서 오류가 났습니다')
  })

  it('할 일마다 단추 이름이 있다', () => {
    for (const act of Object.values(ACT)) expect(LABEL[act]).toBeTruthy()
  })

  it('화면 오류 안내', () => {
    expect(crashLine(true)).toBe('새 화면을 받지 못했습니다')
    expect(crashLine(false)).toBe('화면을 표시하지 못했습니다')
  })
})
