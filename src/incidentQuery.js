export const INCIDENT_STATUS = {
  DRAFT: '발생보고서 작성 중', REVIEW: '발생보고서 확인 중', RCA_RUNNING: 'RCA 진행 중',
  RCA_WRITING: 'RCA 보고서 작성 중', RCA_REVIEW: 'RCA 보고서 검토 중', CAPA_WRITING: 'CAPA 보고서 작성 중',
  CAPA_RUNNING: 'CAPA 진행 중', COMPLETION: '완료보고서 작성 중', CLOSED: '완료',
}
export const INCIDENT_DISPLAY_STATUSES = {
  '발생 보고서 검토 중': [INCIDENT_STATUS.DRAFT, INCIDENT_STATUS.REVIEW],
  'RCA 진행 중': [INCIDENT_STATUS.RCA_RUNNING],
  'RCA 보고서 검토 중': [INCIDENT_STATUS.RCA_WRITING, INCIDENT_STATUS.RCA_REVIEW],
  'CAPA 진행 중': [INCIDENT_STATUS.CAPA_RUNNING],
  'CAPA 보고서 검토 중': [INCIDENT_STATUS.CAPA_WRITING],
  '완료 보고서 검토 중': [INCIDENT_STATUS.COMPLETION],
  '완료': [INCIDENT_STATUS.CLOSED],
}
export const INCIDENT_TYPES = [{ value: '수율 이상', label: '이상 추세' }, { value: '수율 일탈', label: '수율 일탈' }]
export const INCIDENT_SORTS = ['incident_type', 'product', 'batch', 'status', 'assignee', 'updated_at']
export const REPORT_TITLES = { incident: '발생 보고서', rca: 'RCA 보고서', capa: 'CAPA 보고서', completion: '완료 보고서' }
export const REPORT_KINDS = Object.keys(REPORT_TITLES)
export const INCIDENT_CARD_STATUSES = {
  incident_review: [INCIDENT_STATUS.DRAFT, INCIDENT_STATUS.REVIEW], rca_writing: [INCIDENT_STATUS.RCA_WRITING],
  rca_review: [INCIDENT_STATUS.RCA_REVIEW], capa_writing: [INCIDENT_STATUS.CAPA_WRITING], completion_writing: [INCIDENT_STATUS.COMPLETION],
}
export const INCIDENT_SERVER_ROLES = { process: '공정 엔지니어', quality: '품질 담당자' }
export const REPORT_QUERY_STATE = { IDLE: 'idle', LOADING: 'loading', READY: 'ready', ERROR: 'error' }
const list = value => [...new Set((Array.isArray(value) ? value : value == null ? [] : [value]).filter(item => typeof item === 'string' && item))]
const integer = (value, fallback, min, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(Number(value)) && Number(value) >= min && Number(value) <= max ? Number(value) : fallback
export function readIncidentQuery(value = {}) {
  return { status: list(value.status), display_status: list(value.display_status), incident_type: list(value.incident_type), product_code: list(value.product_code),
    pending_only: value.pending_only === true || value.pending_only === 'true', q: typeof value.q === 'string' ? value.q : '',
    sort: typeof value.sort === 'string' ? value.sort : 'updated_at', order: value.order === 'asc' ? 'asc' : 'desc',
    limit: integer(value.limit, 20, 1, 100), offset: integer(value.offset, 0, 0) }
}
export function incidentRequestQuery(value) {
  const query = readIncidentQuery(value)
  return { ...query, q: query.q.trim() || undefined }
}
export function changeIncidentQuery(current, change) {
  const query = readIncidentQuery({ ...current, ...change })
  return { ...query, offset: Object.keys(change).some(key => key !== 'offset') ? 0 : query.offset }
}
export function incidentRouteQuery(query, opened = []) {
  return { ...readIncidentQuery(query), status: [...query.status], display_status: [...query.display_status], incident_type: [...query.incident_type], product_code: [...query.product_code],
    pending_only: query.pending_only ? 'true' : undefined, q: query.q || undefined, limit: String(query.limit), offset: String(query.offset),
    opened: [...opened].filter(id => /^incident:[1-9][0-9]*$/.test(id)) }
}
export function incidentOpened(query) { return new Set(list(query.opened).filter(id => /^incident:[1-9][0-9]*$/.test(id))) }
export function sameIncidentRoute(left, right) {
  const canonical = value => JSON.stringify(Object.entries(value).filter(([, item]) => item !== undefined).sort(([a], [b]) => a.localeCompare(b)))
  return canonical(left) === canonical(right)
}
export function incidentQueryError(error) {
  if (error.name === 'AbortError') return '조회가 취소되었습니다. 다시 불러와 주세요.'
  if (error.status === 401) return '로그인이 만료되었습니다. 다시 로그인해 주세요.'
  if (error.status === 403) return '보고서 목록을 조회할 권한이 없습니다.'
  if (error.status === 404) return '보고서 조회 API를 찾을 수 없습니다. 서버 연결 경로를 확인해 주세요.'
  if (error.status === 422) return '조회 조건을 확인해 주세요. ' + error.message
  return error.message || '보고서 목록을 불러오지 못했습니다.'
}

export function incidentPageOffset(total, limit, offset) {
  return offset < total || offset === 0 ? offset : total ? Math.floor((total - 1) / limit) * limit : 0
}

export const sameIncidentStatuses = (left = [], right = []) => JSON.stringify([...left].sort()) === JSON.stringify([...right].sort())
