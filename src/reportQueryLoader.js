import { reactive } from 'vue'
import { ApiError } from './http'
import { INCIDENT_SERVER_ROLES, REPORT_QUERY_STATE } from './incidentQuery'

const keyOf = identity => identity ? JSON.stringify([identity.personId, identity.role, identity.version]) : null
export function authenticatedReportQuery(read, ensure, identity) {
  return async (query, options) => {
    const owner = keyOf(identity())
    await ensure()
    options.signal.throwIfAborted()
    if (!owner || keyOf(identity()) !== owner) throw new DOMException('사용자가 변경됐습니다.', 'AbortError')
    return read(query, options)
  }
}
export function createReportQueryLoader(transport, identity) {
  let turn = 0, controller = null, disposed = false, viewOwner = null, viewQuery = null
  const state = reactive({ data: null, loading: false, refreshing: false, error: null, stale: null, status: REPORT_QUERY_STATE.IDLE })
  function invalidate() {
    ++turn; controller?.abort(); controller = null; viewOwner = null; viewQuery = null
    Object.assign(state, { data: null, loading: false, refreshing: false, error: null, stale: null, status: REPORT_QUERY_STATE.IDLE })
  }
  function publishError(error, keep) {
    if (keep && state.data && ![200, 401, 403].includes(error.status)) state.stale = error
    else Object.assign(state, { data: null, error, stale: null, status: REPORT_QUERY_STATE.ERROR })
  }
  function validate(data, query, owner) {
    if (data.summary.role !== INCIDENT_SERVER_ROLES[owner.role]) throw new ApiError(200, '로그인 역할과 보고서 요약의 역할이 다릅니다. 다시 로그인해 주세요.', '')
    if (data.offset !== query.offset || data.limit !== query.limit) throw new ApiError(200, '서버 페이지 응답이 조회 조건과 다릅니다.', '')
  }
  async function load(query, quiet = false) {
    const owner = identity(), key = keyOf(owner), queryKey = JSON.stringify(query)
    if (disposed || !key) { invalidate(); return }
    const same = key === viewOwner && queryKey === viewQuery, keep = quiet === true && !state.loading && same
    const mine = ++turn; controller?.abort(); controller = new AbortController()
    if (key !== viewOwner) state.data = null
    viewOwner = key; viewQuery = queryKey
    if (!keep) Object.assign(state, { loading: true, error: null, stale: null, status: REPORT_QUERY_STATE.LOADING })
    state.refreshing = keep
    try {
      const data = await transport(query, { signal: controller.signal })
      if (mine !== turn || disposed) return
      if (keyOf(identity()) !== key) { invalidate(); return }
      validate(data, query, owner)
      Object.assign(state, { data, error: null, stale: null, status: REPORT_QUERY_STATE.READY })
    } catch (error) {
      if (mine !== turn || disposed) return
      if (keyOf(identity()) !== key) { invalidate(); return }
      controller?.abort(); publishError(error, keep)
    } finally { if (mine === turn) Object.assign(state, { loading: false, refreshing: false }) }
  }
  return Object.assign(state, { load, invalidate, dispose() { disposed = true; invalidate() } })
}
