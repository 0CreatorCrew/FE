import { formatCapaMetric } from './qaCapaResult'

const shown = value => value == null || value === '' ? '기록 없음' : String(value)
const rows = entries => ({ rows: entries.map(([label, value]) => ({ label, value: shown(value) })) })
export function capaQueryMetricRows(metric, comparison) {
  const values = [{ batch: comparison.incidentBatch, label: '일탈', value: metric.before, after: false },
    ...metric.after_batches.map(point => ({ batch: point.batch_no, label: '조치 후', value: point.value, after: true }))]
  const max = Math.max(...values.map(row => Math.abs(row.value ?? 0)), 1e-9)
  return values.map((row, index) => ({ ...row, key: index, text: formatCapaMetric(row.value, metric.unit), width: Number.isFinite(row.value) ? Math.abs(row.value) / max * 100 : 0 }))
}
export function capaActionDocument(result, actions, action, selected) {
  const sections = [{ no: 1, title: '조치 정보', description: actions ? `완료 ${actions.done_count} / 전체 ${actions.total}` : '', body: [
    rows([['대상 사건', `Code ${result.product_code}, Batch ${result.batch_no}`], ['CAPA 문서', result.capa_no]]),
    { table: { columns: ['조치', '내용', '이행 상태', '담당자', '기한', '열람'], actionColumn: 5, endActions: true, actionRecords: true,
      rows: (actions?.items ?? []).map(item => [item.action_id, item.action_desc, item.status, shown(item.assignee?.person_name), shown(item.due_date), { documentId: item.action_id }]), emptyText: '등록된 조치가 없습니다.' } },
  ] }]
  if (action) sections.push(...actionSections(action))
  else if (selected) sections.push({ no: 2, title: '조치 이행 내역', description: String(selected), body: [] }, { no: 3, title: '실행 증빙', body: [] })
  return { id: 'real-capa-actions', title: 'CAPA 조치 이행 기록', subtitle: `Code ${result.product_code}, Batch ${result.batch_no} / ${result.capa_no}`, sections }
}
function actionSections(action) {
  return [
    { no: 2, title: '조치 이행 내역', description: action.action_id, body: [rows([
      ['조치 구분', action.action_type], ['근본원인', action.cause_label], ['조치 내용', action.action_desc], ['이행 상태', action.status],
      ['담당자', action.assignee?.person_name], ['부서', action.department], ['기한', action.due_date], ['실제 완료일', action.actual_done_date],
      ['상태 변경일', action.status_updated_date], ['비고', action.remark],
    ]), { table: { columns: ['후속 평가 배치', '공정 단계', '수율', '하한', '측정 시각'],
      rows: action.eval_batches.map(point => [`Batch ${point.batch_no}`, String(point.step_no), formatCapaMetric(point.yield_pct, '%'), formatCapaMetric(point.yield_lower_limit, '%'), shown(point.work_end)]), emptyText: '연결된 후속 평가 배치가 없습니다.' } }] },
    { no: 3, title: '실행 증빙', body: [{ table: { columns: ['번호', '확인 가능한 기록 내용'], rows: action.execution_evidence.map((line, index) => [String(index + 1), line]), emptyText: '연결된 실행 증빙이 없습니다.' } }] },
  ]
}
