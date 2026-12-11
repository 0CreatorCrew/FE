import { REPORT_TABLE_COLUMNS } from './reportRowPresentation'

function hypothesisTable(table, row) {
  return { title: [table.title, row[0], row[1] === '기록 없음' ? null : row[1]].filter(Boolean).join(' / '),
    columns: REPORT_TABLE_COLUMNS, paragraphValues: true,
    rows: [['가설', row[2]], ['판정', row[3]], ['주요 값', row[4]], ['조사 지표', `우선순위: ${row[5]} / 점수: ${row[6]}`], ['판정 근거', row[7]]] }
}
// 서버 표와 저장 기준은 그대로 두고 실제 RCA 6M의 표시 구조만 바꾼다.
export function rcaReportLinkedTables(report, section) {
  return (section?.tables ?? []).flatMap((table, index) => {
    if (!report?.realRcaReport || section.no !== 3 || table.columns[0] !== '가설 코드' || table.columns[7] !== '판정 근거') return [{ table, index, key: String(index) }]
    const tables = table.rows.length ? table.rows.map(row => hypothesisTable(table, row))
      : [{ title: table.title, columns: REPORT_TABLE_COLUMNS, rows: [], emptyText: '연결된 조사 가설이 없습니다.' }]
    return tables.map((table, ordinal) => ({ table, index, key: `${index}:${ordinal}`, readOnly: true }))
  })
}

// 분석 실행 완료와 QA 보고서 승인은 별개다. 확정된 보고서 승인·업무 단계만 사용한다.
export function rcaDashboardReportPrimary(card) {
  return !(card?.workflow?.stages?.some(stage => stage.id === 'rca' && stage.state === 'done') || card?.rcaWorkflow?.approved === true)
}
