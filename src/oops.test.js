import { describe, expect, it } from 'vitest'
import { ACT, LABEL, PLAIN, WHERE, crashLine, noticeFor, oopsFor, toastFor } from './oops'
import { ApiError } from './http'

describe('실패에 맞는 안내 고르기', () => {
  it('코드마다 글과 할 일이 다르다', () => {
    expect(oopsFor(new ApiError(401))).toEqual({ code: '401', line: '로그인이 풀렸습니다', act: ACT.LOGIN, where: WHERE.TOAST })
    expect(oopsFor(new ApiError(403))).toEqual({ code: '403', line: '볼 수 있는 권한이 없습니다', act: ACT.HOME, where: WHERE.SCREEN })
    expect(oopsFor(new ApiError(404))).toEqual({ code: '404', line: '찾는 자료가 없습니다', act: ACT.HOME, where: WHERE.SCREEN })
    expect(oopsFor(new ApiError(429)).act).toBe(ACT.RETRY)
    expect(oopsFor(new ApiError(500)).line).toBe('서버에서 오류가 났습니다')
    expect(oopsFor(new ApiError(502)).line).toBe('서버가 잠시 쉬고 있습니다')
    expect(oopsFor(new ApiError(503)).line).toBe('서버를 점검하고 있습니다')
    expect(oopsFor(new ApiError(408)).line).toBe(oopsFor(new ApiError(504)).line)
  })

  it('서버에 닿지 못한 경우(0)는 코드를 적지 않고 까닭을 나눈다', () => {
    expect(oopsFor(new ApiError(0, '서버에 닿지 못했습니다'))).toEqual({ code: '', line: '서버에 닿지 못했습니다', act: ACT.RETRY, where: WHERE.SCREEN })
    expect(oopsFor(new ApiError(0, '서버가 제때 답하지 않았습니다')).line).toBe('서버가 제때 답하지 않았습니다')
    expect(oopsFor(new ApiError(0, '서버에 닿지 못했습니다'), false).line).toBe('인터넷 연결이 끊겼습니다')
  })

  it('표에 없는 코드: 500대는 서버 오류로, 400대는 보통 안내로 본다', () => {
    expect(oopsFor(new ApiError(507))).toEqual({ code: '507', line: '서버에서 오류가 났습니다', act: ACT.RETRY, where: WHERE.SCREEN })
    expect(oopsFor(new ApiError(422))).toEqual({ code: '422', line: '불러오지 못했습니다', act: ACT.RETRY, where: WHERE.TOAST })
  })

  it('코드가 없는 오류와 틀린 값은 보통 안내와 다시 불러오기다', () => {
    const plain = { code: '', line: '불러오지 못했습니다', act: ACT.RETRY, where: WHERE.SCREEN }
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

  it('어디에 보일지: 500번대, 닿지 못함, 403, 404는 화면, 401, 408, 429와 그 밖의 400번대는 토스트', () => {
    for (const c of [0, 403, 404, 500, 502, 503, 504, 507]) expect(oopsFor(new ApiError(c, 'x')).where).toBe(WHERE.SCREEN)
    for (const c of [401, 408, 409, 422, 429]) expect(oopsFor(new ApiError(c)).where).toBe(WHERE.TOAST)
  })

  it('단추를 눌러 한 일의 실패는 토스트 한 줄로: 코드가 있으면 표의 글, 없으면 우리 코드가 적은 글', () => {
    expect(toastFor(new ApiError(409))).toBe('다른 곳에서 먼저 바뀌었습니다. 새로 고쳐 확인해 주세요')
    expect(toastFor(new ApiError(403))).toBe('이 작업을 할 권한이 없습니다')
    expect(toastFor(new ApiError(500, 'Traceback'))).toBe('서버에서 오류가 났습니다. 잠시 뒤 다시 시도해 주세요')
    expect(toastFor(new ApiError(418))).toBe('작업을 끝내지 못했습니다. 다시 시도해 주세요')
    expect(toastFor(new ApiError(0, '서버에 닿지 못했습니다'))).toBe('서버에 닿지 못했습니다. 다시 시도해 주세요')
    expect(toastFor(new ApiError(0, '서버에 닿지 못했습니다'), false)).toBe('인터넷 연결이 끊겼습니다. 연결을 확인해 주세요')
    expect(toastFor(new Error('승인할 보고서가 없습니다'))).toBe('승인할 보고서가 없습니다')
    for (const e of [null, undefined, {}, new Error('')]) expect(toastFor(e)).toBe('작업을 끝내지 못했습니다. 다시 시도해 주세요')
  })
})

describe('불러오기 실패 안내가 보일 것', () => {
  const E = (status) => Object.assign(new Error('x'), { status })
  it('화면을 못 보여 주는 실패는 얼굴 화면에 코드와 글을 두고 토스트는 띄우지 않는다', () => {
    expect(noticeFor(E(503), true, '/reports', '/monitoring')).toMatchObject({ code: '503', act: ACT.RETRY, brief: false, toast: '' })
  })
  it('잠깐의 실패는 본문을 한 줄로 줄이고 까닭은 토스트로 알린다', () => {
    const got = noticeFor(E(429), true, '/reports', '/monitoring')
    expect(got).toMatchObject({ act: ACT.RETRY, brief: true, line: PLAIN })
    expect(got.toast).toBe(oopsFor(E(429)).line)
  })
  it('로그인이 풀리면 까닭을 본문에 남기고 같은 글의 토스트는 띄우지 않는다', () => {
    const got = noticeFor(E(401), true, '/reports', '/monitoring')
    expect(got).toMatchObject({ act: ACT.LOGIN, brief: true, toast: '' })
    expect(got.line).toBe(oopsFor(E(401)).line)
  })
  it('없는 자료와 권한 없음은 첫 화면으로 보내되, 이미 첫 화면이면 다시 불러오기를 준다', () => {
    expect(noticeFor(E(404), true, '/reports', '/monitoring').act).toBe(ACT.HOME)
    expect(noticeFor(E(403), true, '/qa/reports', '/qa/monitoring').act).toBe(ACT.HOME)
    expect(noticeFor(E(404), true, '/monitoring', '/monitoring').act).toBe(ACT.RETRY)
  })
  it('표에 없는 400번대는 본문 한 줄만 두고 같은 글의 토스트는 띄우지 않는다', () => {
    expect(noticeFor(E(418), true, '/reports', '/monitoring')).toEqual({ code: '418', act: ACT.RETRY, brief: true, line: PLAIN, toast: '' })
  })
  it('서버에 닿지 못하면 화면 안내로 까닭을 말하고 토스트는 띄우지 않는다', () => {
    expect(noticeFor(E(0), true, '/reports', '/monitoring')).toEqual({ code: '', act: ACT.RETRY, brief: false, line: '서버에 닿지 못했습니다', toast: '' })
    expect(noticeFor(E(0), false, '/reports', '/monitoring')).toMatchObject({ brief: false, line: '인터넷 연결이 끊겼습니다', toast: '' })
  })
})
