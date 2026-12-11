import { analysisListBatchVisible } from './analysisListVisibility'
import { reactive } from 'vue'
import { http } from './http'
import { REAL_AUTH } from './authConfig'
import { REAL_RCA_READ } from './rcaReadContract'

// 실제 서버에 붙었을 때의 RCA 분석 목록. 서버에는 RCA 목록 주소가 따로 없어, 사건 목록에서 RCA 단계에 들어선 사건만 고른다.
export const REAL_RCA_LIST = REAL_AUTH && REAL_RCA_READ
const BEFORE_RCA = new Set(['발생보고서 작성 중', '발생보고서 확인 중'])
const two = (n) => String(n).padStart(2, '0')
const stamp = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : `${two(d.getMonth() + 1)}.${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}` }

// 사건 한 건을 목록의 한 줄로 바꾼다. state: running 분석 중, failed 분석 실패, closed 사건 종결, done 분석 끝
export function rcaIncidentRow(incident) {
  if (!incident || !analysisListBatchVisible(incident.batch_no) || BEFORE_RCA.has(incident.status)) return null
  const label = incident.documents?.find((d) => d.kind === 'rca')?.status_label ?? ''
  const state = label.includes('실패') ? 'failed' : incident.status === 'RCA 진행 중' ? 'running' : incident.status === '완료' ? 'closed' : 'done'
  return { id: incident.incident_id, batch: incident.batch_no, type: incident.incident_type_label ?? incident.incident_type, code: incident.product_code,
    cause: '', at: stamp(incident.updated_at), state, to: '/rca/incidents/' + incident.incident_id }
}

export function createRcaIncidents(transport) {
  // owed: 원인까지 읽어 달라는 요청이 아직 끝나지 않았는지. 뒤에 온 요청이 앞 요청을 밀어내도 원인 읽기는 이어받는다
  let turn = 0, owed = false
  const state = reactive({
    rows: [], loading: false, loaded: false, failed: false, error: null,
    // causes: 원인 후보까지 읽을지. 옆 메뉴는 배치와 유형만 쓰므로 읽지 않는다(사건마다 요청이 하나씩 더 나간다)
    async load({ causes = false } = {}) {
      const mine = ++turn
      owed = owed || causes
      const withCauses = owed
      if (!state.loaded) state.loading = true
      try {
        const body = await transport.get('/incidents', { pending_only: false, sort: 'updated_at', order: 'desc', limit: 100, offset: 0 })
        if (mine !== turn) return
        const known = new Map(state.rows.map((r) => [r.id, r.cause]))
        const rows = (body?.items ?? []).map(rcaIncidentRow).filter(Boolean).map((r) => ({ ...r, cause: known.get(r.id) ?? '' }))
        // 원인 후보는 분석 결과에 있다. 결과가 아직 없는 사건(분석 중, 실패)은 비워 둔다
        if (withCauses) await Promise.all(rows.filter((r) => r.state !== 'running' && r.state !== 'failed').map(async (r) => {
          try { r.cause = (await transport.get('/rca/' + r.id))?.cause_candidates?.[0]?.title ?? '' } catch { /* 원인 칸만 비운다 */ }
        }))
        if (mine !== turn) return
        state.rows = rows
        state.failed = false
        state.error = null
        if (withCauses) owed = false
      } catch (error) { if (mine === turn) { state.failed = true; state.error = error } }
      finally { if (mine === turn) { state.loading = false; state.loaded = true } }
    },
  })
  return state
}

export const rcaIncidents = createRcaIncidents(http)
