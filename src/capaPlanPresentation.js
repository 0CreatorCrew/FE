import { planKey, PLAN_ACTION_FIELDS, PLAN_LABELS } from './capaPlanFields'

const shown = v => v == null || v === '' ? '기록 없음' : String(v)
const group = f => ['department', 'assignee_id'].includes(f) ? '조치 담당자' : PLAN_LABELS[f]
const planLabels = new Set(['조치 ID', '조치 유형', '연계 원인 / 위험', '조치 내용', '적용 범위', '조치 담당자', '완료기한'])
const evalLabels = new Set(['평가 지표 / 방법', '관찰 범위 / 데이터', '관찰기간 / 주기', '사전 합격기준'])
export function planDraftReport(state) {
  if (!state.server) return null
  const report = JSON.parse(JSON.stringify(state.server.report)), p = state.server.sections.plan
  report.capaPlanOnly = true
  const first = report.sections.find(s => s.no === 1)
  first.rows = first.rows.filter(row => !planLabels.has(row.k))
  for (const row of first.rows) if (row.k === '계획 버전') { row.planKey = 'plan_version'; row.v = state.values.plan_version ?? ''; row.planLabel = row.k }
  first.rows.push(...p.root_causes.map(c => ({ k: `원인:${c.label}`, label: `${c.label} 근본원인`, causeId: c.label, planLabel: '연계 원인 / 위험', v: shown(c.cause_desc), kind: 'record' })))
  for (const action of p.actions) first.rows.push(...actionRows(action, state.values))
  report.sections.find(s => s.no === 3).rows = report.sections.find(s => s.no === 3).rows.filter(row => !evalLabels.has(row.k))
  return report
}
function actionRows(action, values) {
  const base = { kind: 'record', causeId: action.cause_label }
  const rows = ['action_id', 'action_type'].map((field, i) => ({ ...base, k: `${action.action_id}:${field}`, label: `${action.action_id} ${i ? '조치 유형' : '조치 ID'}`, planLabel: i ? '조치 유형' : '조치 ID', v: shown(action[field]) }))
  return [...rows, ...PLAN_ACTION_FIELDS.map(field => {
    const key = planKey(action.action_id, field), name = field === 'assignee_id' && values[key] === action.assignee?.person_id ? `조치 담당자 번호 (${shown(action.assignee?.person_name)})` : PLAN_LABELS[field]
    return { ...base, k: key, planKey: key, planLabel: group(field), label: `${action.action_id} ${name}`, v: values[key] == null ? '' : String(values[key]) }
  })]
}
