import { reactive } from 'vue'
import { INCIDENT_SERVER_ROLES, REPORT_QUERY_STATE } from './incidentQuery'

const keyOf = identity => identity ? JSON.stringify([identity.personId, identity.role, identity.version]) : null
export function createReportQueryLoader(transport, identity) {
  let turn = 0, controller = null, disposed = false, dataOwner = null
  const state = reactive({ data: null, loading: false, error: null, status: REPORT_QUERY_STATE.IDLE })
  function invalidate() {
    ++turn; controller?.abort(); controller = null; dataOwner = null
    Object.assign(state, { data: null, loading: false, error: null, status: REPORT_QUERY_STATE.IDLE })
  }
  async function load(query) {
    const owner = identity(), key = keyOf(owner)
    if (disposed || !key) { invalidate(); return }
    const mine = ++turn; controller?.abort(); controller = new AbortController()
    if (dataOwner !== key) state.data = null
    Object.assign(state, { loading: true, error: null, status: REPORT_QUERY_STATE.LOADING })
    try {
      const data = await transport(query, { signal: controller.signal })
      if (mine !== turn || disposed) return
      if (keyOf(identity()) !== key) { invalidate(); return }
      if (data.summary.role !== INCIDENT_SERVER_ROLES[owner.role]) throw new Error('로그인 역할과 보고서 요약의 역할이 다릅니다. 다시 로그인해 주세요.')
      if (data.offset !== query.offset || data.limit !== query.limit) throw new Error('서버 페이지 응답이 조회 조건과 다릅니다.')
      dataOwner = key
      Object.assign(state, { data, status: REPORT_QUERY_STATE.READY })
    } catch (error) {
      if (mine !== turn || disposed) return
      if (keyOf(identity()) !== key) { invalidate(); return }
      controller?.abort()
      Object.assign(state, { data: null, error, status: REPORT_QUERY_STATE.ERROR })
    } finally { if (mine === turn) state.loading = false }
  }
  return Object.assign(state, { load, invalidate, dispose() { disposed = true; invalidate() } })
}
