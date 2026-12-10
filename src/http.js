import { receiveServerTime } from './serverClock'
// 서버를 부르는 한 곳. 화면과 api.js는 fetch를 직접 쓰지 않고 이 파일의 함수만 쓴다.
// 주소는 화면과 같은 호스트의 /api/v1 이다(인그레스가 /api를 백엔드로 보낸다). 그래서 운영에서는 CORS가 없다.
// 개발할 때는 vite.config.js의 proxy가 /api를 로컬 백엔드(8000)로 넘긴다.
export const BASE = '/api/v1'
const TIMEOUT_MS = 15000
let authObserver = null
export function observeAuthentication(observer) { authObserver = observer }

// 실패는 전부 이 모양으로 던진다. 화면은 status와 requestId만 보면 된다.
export class ApiError extends Error {
  constructor(status, detail, requestId, body = null) {
    super(detail || `요청 실패 (${status})`)
    this.name = 'ApiError'
    this.status = status // 0이면 서버에 닿지 못함(꺼짐, 시간 초과, 끊김)
    this.requestId = requestId // 백엔드 로그에서 이 값으로 찾는다
    this.code = typeof body?.code === 'string' ? body.code : null
    this.errors = Array.isArray(body?.errors) ? body.errors : []
    this.missingFields = Array.isArray(body?.missing_fields) ? body.missing_fields : []
  }
}

// 백엔드는 X-Request-ID를 받으면 그대로 쓰고 응답에 돌려준다(영문, 숫자, ._- 128자까지).
export function newRequestId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID().replaceAll('-', '')
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 12)
}

// 현재 BE의 detail은 한국어 문자열이고 422의 필드 오류는 errors에 온다. 이전 detail 목록도 읽는다.
export function readDetail(body) {
  const d = body?.detail
  if (typeof d === 'string') return d
  if (Array.isArray(d))
    return d
      .map((e) => e?.msg)
      .filter(Boolean)
      .join(', ')
  return ''
}

export function withQuery(path, query) {
  const pairs = Object.entries(query ?? {}).filter(([, v]) => v !== undefined && v !== null && v !== '')
  if (!pairs.length) return path
  const params = new URLSearchParams()
  for (const [key, value] of pairs) for (const item of Array.isArray(value) ? value : [value]) {
    if (item !== undefined && item !== null && item !== '') params.append(key, String(item))
  }
  return params.size ? path + '?' + params.toString() : path
}

async function requireSuccess(res, authentication, authVersion, requestId, signal) {
  if (res.ok) return
  const parsed = await res.json().catch(() => null)
  if (signal.aborted) throw signal.reason
  if (res.status === 401 && authentication) authObserver?.expired(authVersion)
  throw new ApiError(res.status, readDetail(parsed), res.headers.get('X-Request-ID') || requestId, parsed)
}

// 본문을 읽는 호출은 readResponse까지 기다려 요청 제한 시간을 유지한다.
async function request(path, { method = 'GET', body, query, signal, timeout = TIMEOUT_MS, accept = 'application/json', authentication = true } = {}, readResponse = (res) => res) {
  const authVersion = authObserver?.version()
  const requestId = newRequestId()
  const timer = new AbortController()
  const clock = timeout ? setTimeout(() => timer.abort(), timeout) : null
  const signals = signal ? AbortSignal.any([signal, timer.signal]) : timer.signal
  try {
    const res = await fetch(BASE + withQuery(path, query), {
      method,
      credentials: 'include',
      signal: signals,
      headers: { Accept: accept, 'X-Request-ID': requestId, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    receiveServerTime(res.headers.get('Date'))
    await requireSuccess(res, authentication, authVersion, requestId, signals)
    return await readResponse(res)
  } catch (error) {
    if (signal?.aborted) throw error
    if (timer.signal.aborted) throw new ApiError(0, '서버가 제때 답하지 않았습니다', requestId)
    if (error instanceof ApiError) throw error
    throw new ApiError(0, '서버에 닿지 못했습니다', requestId)
  } finally {
    clearTimeout(clock)
  }
}

export const open = (path, options) => request(path, options)

async function json(path, options) {
  return request(path, options, async (res) => {
    if (options?.expectedStatus && res.status !== options.expectedStatus) {
      throw new ApiError(res.status, `서버 응답 상태가 계약과 다릅니다 (예상 ${options.expectedStatus}, 응답 ${res.status})`, res.headers.get('X-Request-ID') || '')
    }
    if (res.status === 204) return null
    try {
      return await res.json()
    } catch (error) {
      if (error.name === 'AbortError' || error instanceof TypeError) throw error
      throw new ApiError(res.status, '서버가 JSON이 아닌 응답을 보냈습니다', res.headers.get('X-Request-ID') || '')
    }
  })
}

export const http = {
  get: (path, query, options) => json(path, { ...options, query }),
  post: (path, body, options) => json(path, { ...options, method: 'POST', body }),
  put: (path, body, options) => json(path, { ...options, method: 'PUT', body }),
  patch: (path, body, options) => json(path, { ...options, method: 'PATCH', body }),
  delete: (path, options) => json(path, { ...options, method: 'DELETE' }),
}
