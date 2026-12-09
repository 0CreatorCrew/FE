import { requireCapaAction } from './capaQueryData'

export const PLAN_WRITING = 'CAPA 보고서 작성 중'
export const PLAN_RUNNING = 'CAPA 진행 중'
export const PLAN_TEXT_FIELDS = ['risk_desc', 'action_desc', 'scope', 'department', 'eval_metric', 'eval_scope', 'eval_period', 'acceptance_criteria']
export const PLAN_ACTION_FIELDS = [...PLAN_TEXT_FIELDS, 'due_date', 'assignee_id']
export const PLAN_LABELS = { plan_version: '계획 버전', risk_desc: '연계 원인 / 위험', action_desc: '조치 내용', scope: '적용 범위', department: '담당 부서',
  due_date: '완료기한', assignee_id: '조치 담당자 번호', eval_metric: '평가 지표 / 방법', eval_scope: '관찰 범위 / 데이터', eval_period: '관찰기간 / 주기', acceptance_criteria: '사전 합격기준' }
export const planKey = (id, field) => JSON.stringify([requireCapaAction(id), field])
export function planField(key) {
  if (key === 'plan_version') return { field: key }
  try { const [action_id, field] = JSON.parse(key); if (planKey(action_id, field) === key && PLAN_ACTION_FIELDS.includes(field)) return { action_id, field } } catch { /* 표시 키로부터 임의 필드를 만들지 않는다 */ }
  throw new Error('CAPA 계획의 저장 필드와 조치 ID를 확인해 주세요')
}
const nonblank = v => typeof v === 'string' && !!v.trim()
export function validPlanDate(v) {
  if (typeof v !== 'string' || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(v)) return false
  const stamp = Date.parse(v)
  return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === v
}
export function requirePlanPatch(body) {
  if (!body || Array.isArray(body) || Object.keys(body).some(k => !['plan_version', 'actions'].includes(k))) throw new Error('CAPA 계획의 허용 필드만 저장할 수 있습니다')
  if (Object.hasOwn(body, 'plan_version') && (!nonblank(body.plan_version) || [...body.plan_version].length > 10)) throw new Error('계획 버전은 1~10자의 비어 있지 않은 값이어야 합니다')
  if (Object.hasOwn(body, 'actions')) {
    if (!Array.isArray(body.actions) || body.actions.length > 40) throw new Error('한 요청의 조치는 40개 이하여야 합니다')
    const ids = new Set()
    for (const action of body.actions) {
      if (!action || Array.isArray(action) || Object.keys(action).some(f => !['action_id', ...PLAN_ACTION_FIELDS].includes(f))) throw new Error('CAPA 계획 외 조치 필드는 저장할 수 없습니다')
      requireCapaAction(action.action_id)
      if (ids.has(action.action_id)) throw new Error('동일 조치를 중복 저장할 수 없습니다')
      ids.add(action.action_id)
      for (const [field, value] of Object.entries(action)) if (field !== 'action_id') validatePlanValue(field, value)
    }
  }
  return JSON.parse(JSON.stringify(body))
}
function validatePlanValue(field, value) {
  const valid = field === 'assignee_id' ? Number.isSafeInteger(value) && value >= 1 : field === 'due_date' ? validPlanDate(value)
    : nonblank(value) && (field !== 'department' || [...value].length <= 50)
  if (!valid) throw new Error(`${PLAN_LABELS[field]}: 비울 수 없으며 허용된 형식으로 입력해야 합니다`)
}
export function planValues(data) {
  const p = data.sections.plan, values = { plan_version: p.plan_version ?? null }
  for (const action of p.actions) for (const field of PLAN_ACTION_FIELDS) values[planKey(action.action_id, field)] = (field === 'assignee_id' ? action.assignee?.person_id : action[field]) ?? null
  return values
}
