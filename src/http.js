// 서버를 부르는 한 곳. 화면과 api.js는 fetch를 직접 쓰지 않고 이 파일의 함수만 쓴다.
// 주소는 화면과 같은 호스트의 /api/v1 이다(인그레스가 /api를 백엔드로 보낸다). 그래서 운영에서는 CORS가 없다.
// 개발할 때는 vite.config.js의 proxy가 /api를 로컬 백엔드(8000)로 넘긴다.
export const BASE = '/api/v1'
const TIMEOUT_MS = 15000

// 실패는 전부 이 모양으로 던진다. 화면은 status와 requestId만 보면 된다.
export class ApiError extends Error {
  constructor(status, detail, requestId) {
    super(detail || `요청 실패 (${status})`)
    this.name = 'ApiError'
    this.status = status // 0이면 서버에 닿지 못함(꺼짐, 시간 초과, 끊김)
    this.requestId = requestId // 백엔드 로그에서 이 값으로 찾는다
  }
}

// 백엔드는 X-Request-ID를 받으면 그대로 쓰고 응답에 돌려준다(영문, 숫자, ._- 128자까지).
export function newRequestId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID().replaceAll('-', '')
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 12)
}

// 백엔드의 오류 본문은 { detail: '글' } 이거나, 입력이 틀렸을 때(422) { detail: [{ loc, msg }] } 이다.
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
  return path + '?' + new URLSearchParams(pairs.map(([k, v]) => [k, String(v)])).toString()
}

// 응답을 열어 주기만 한다. JSON으로 읽을지 스트림으로 읽을지는 부르는 쪽이 정한다.
export async function open(path, { method = 'GET', body, query, signal, timeout = TIMEOUT_MS, accept = 'application/json' } = {}) {
  const requestId = newRequestId()
  const timer = new AbortController()
  const clock = timeout ? setTimeout(() => timer.abort(), timeout) : null
  const signals = signal ? AbortSignal.any([signal, timer.signal]) : timer.signal
  let res
  try {
    res = await fetch(BASE + withQuery(path, query), {
      method,
      credentials: 'include',
      signal: signals,
      headers: { Accept: accept, 'X-Request-ID': requestId, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch (e) {
    if (signal?.aborted) throw e // 화면을 떠나서 우리가 끊은 것. 실패가 아니다
    throw new ApiError(0, timer.signal.aborted ? '서버가 제때 답하지 않았습니다' : '서버에 닿지 못했습니다', requestId)
  } finally {
    clearTimeout(clock)
  }
  const id = res.headers.get('X-Request-ID') || requestId
  if (!res.ok) {
    const parsed = await res.json().catch(() => null)
    throw new ApiError(res.status, readDetail(parsed), id)
  }
  return res
}

async function json(path, options) {
  const res = await open(path, options)
  if (res.status === 204) return null
  // 200인데 JSON이 아닌 응답(예: /api 길이 없어 화면 파일이 온 경우)도 같은 오류 모양으로 올린다
  try {
    return await res.json()
  } catch {
    throw new ApiError(res.status, '서버가 JSON이 아닌 응답을 보냈습니다', res.headers.get('X-Request-ID') || '')
  }
}

export const http = {
  get: (path, query, options) => json(path, { ...options, query }),
  post: (path, body, options) => json(path, { ...options, method: 'POST', body }),
  put: (path, body, options) => json(path, { ...options, method: 'PUT', body }),
  patch: (path, body, options) => json(path, { ...options, method: 'PATCH', body }),
  delete: (path, options) => json(path, { ...options, method: 'DELETE' }),
}
