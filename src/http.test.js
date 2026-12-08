import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, http, readDetail, withQuery } from './http'
import { parseEvents } from './sse'

afterEach(() => vi.unstubAllGlobals())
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
