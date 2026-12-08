import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, http, readDetail, withQuery, observeAuthentication } from './http'
import { parseEvents } from './sse'

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); observeAuthentication(null) })
const reply = (status, body, headers = {}) => new Response(body === null ? null : JSON.stringify(body), { status, headers })

describe('http', () => {
  it('주소 앞에 /api/v1을 붙이고 요청 번호를 보낸다', async () => {
    const fetch = vi.fn(async () => reply(200, { items: [] }))
    vi.stubGlobal('fetch', fetch)
    await http.get('/products', { limit: 20, offset: 0, q: '' })
    const [url, init] = fetch.mock.calls[0]
    expect(url).toBe('/api/v1/products?limit=20&offset=0')
    expect(init.credentials).toBe('include')
    expect(init.headers['X-Request-ID']).toMatch(/^[A-Za-z0-9._-]{1,128}$/)
  })
  it('실패하면 상태 번호, 서버가 준 글, 서버의 요청 번호를 담아 던진다', async () => {
    vi.stubGlobal('fetch', async () => reply(503, { detail: 'Database unavailable' }, { 'X-Request-ID': 'abc123' }))
    const error = await http.get('/products').catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect([error.status, error.message, error.requestId]).toEqual([503, 'Database unavailable', 'abc123'])
  })
  it('200인데 JSON이 아니면 ApiError로 던진다', async () => {
    vi.stubGlobal('fetch', async () => new Response('<!doctype html>', { status: 200 }))
    const error = await http.get('/products').catch((e) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(200)
  })
  it('서버에 닿지 못하면 상태 번호가 0이다', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Failed to fetch')
    })
    expect((await http.get('/products').catch((e) => e)).status).toBe(0)
  })
  it('입력이 틀렸을 때의 목록 모양 오류도 글로 읽는다', () => {
    expect(readDetail({ detail: [{ loc: ['query', 'limit'], msg: 'too big' }] })).toBe('too big')
  })
  it('빈 값은 주소에 붙이지 않는다', () => {
    expect(withQuery('/a', { x: 1, y: null, z: '' })).toBe('/a?x=1')
  })
})

describe('parseEvents', () => {
  it('끝난 이벤트만 꺼내고 반 토막은 남긴다', () => {
    const { events, rest } = parseEvents('data: {"type":"token","content":"가"}\n\n: keepalive\n\ndata: {"type":"to')
    expect(events).toEqual([{ value: { type: 'token', content: '가' } }])
    expect(rest).toBe('data: {"type":"to')
  })
  it('[DONE]을 끝으로 읽는다', () => {
    expect(parseEvents('data: [DONE]\n\n').events).toEqual([{ done: true }])
  })
})

it('로그인 401은 계정 오류로 남기고 보호 요청 401만 요청 당시 세대와 함께 알린다', async () => {
  const expired = vi.fn(), observer = { version: () => 3, expired }
  observeAuthentication(observer)
  vi.stubGlobal('fetch', async () => reply(401, { detail: '로그인 필요' }))
  await http.post('/auth/login', {}, { authentication: false }).catch(() => {})
  await http.get('/auth/status', undefined, { authentication: false }).catch(() => {})
  expect(expired).not.toHaveBeenCalled()
  await http.get('/users/me').catch(() => {})
  expect(expired).toHaveBeenCalledExactlyOnceWith(3)
})

it('BE 오류의 code·필드 오류·필수 누락 항목을 공통 ApiError에 보존한다', async () => {
  const errors = [{ loc: ['body', 'login_id'], type: 'missing', msg: 'Field required' }]
  vi.stubGlobal('fetch', async () => reply(422, { detail: '입력값을 확인해 주세요', code: 'invalid_input', errors, missing_fields: ['login_id'] }))
  const error = await http.post('/auth/login', {}, { authentication: false }).catch((cause) => cause)
  expect(error).toMatchObject({ status: 422, message: '입력값을 확인해 주세요', code: 'invalid_input', errors, missingFields: ['login_id'] })
})

it.each([200, 503])('HTTP %s의 응답 헤더 이후 본문 대기도 요청 제한 시간 안에 끝낸다', async (status) => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', vi.fn(async (_url, init) => ({ ok: status === 200, status, headers: new Headers(),
    json: () => new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(init.signal.reason), { once: true })),
  })))
  let outcome = null
  const pending = http.get('/auth/status', undefined, { timeout: 50 }).then(
    () => { outcome = 'success' }, (error) => { outcome = error },
  )
  await vi.advanceTimersByTimeAsync(50)
  expect(outcome).toMatchObject({ status: 0, message: '서버가 제때 답하지 않았습니다' })
  await pending
})
