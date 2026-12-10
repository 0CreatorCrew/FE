import { expect, it } from 'vitest'
import { rcaReportLinkedTables } from './rcaReportPresentation'
import { readRcaReport, rcaReportPatch } from './rcaReportData'
import { reportRowPresentation, reportRowTables, REPORT_TABLE_COLUMNS, ROOT_TABLE_COLUMNS } from './reportRowPresentation'
import { rcaReportFixture } from '../tools/fixtures/rcaReport'

it('실제 6M은 기존 두 열 표로 모든 가설·판정·값·점수·근거를 나누고 원본/저장 기준을 보존한다', () => {
  const body = rcaReportFixture(), raw = structuredClone(body), report = readRcaReport(body, { incidentId: 2 }), before = structuredClone(report)
  const section = report.sections[2], models = rcaReportLinkedTables(report, section)
  expect(models).toHaveLength(4)
  for (const [index, model] of models.entries()) {
    const source = section.tables[index].rows[0]
    expect(model.index).toBe(index); expect(model.readOnly).toBe(true); expect(model.table.columns).toBe(REPORT_TABLE_COLUMNS)
    expect(model.table.title).toContain(source[0]); expect(model.table.rows).toEqual([
      ['가설', source[2]], ['판정', source[3]], ['주요 값', source[4]], ['조사 지표', `우선순위: ${source[5]} / 점수: ${source[6]}`], ['판정 근거', source[7]],
    ])
  }
  expect(report).toEqual(before); expect(body).toEqual(raw); expect(report.serverRcaReport).toEqual(raw)
  expect(rcaReportPatch(before, report, { ready: true, actor: 'process', personId: 7 })).toEqual({ fields: {} })
})
it('같은 범주의 복수 가설도 라벨로 합치지 않고 0·빈 범주·장문을 보존한다', () => {
  const table = { title: '측정', columns: ['가설 코드', '제목', '가설', '판정', '주요 값', '우선순위', '점수', '판정 근거'],
    rows: [['H1', '기록 없음', '긴 가설\n다음 문장', '미확인', '기록 없음', '0', '0.000', '미확인 근거'], ['H1', '다른 조사', '다른 가설', '보류', '3.382%', '5', '0.650', '상관은 인과를 입증하지 않음']] }
  const section = { no: 3, tables: [table, { ...table, title: '환경', rows: [] }] }, before = structuredClone(section)
  const models = rcaReportLinkedTables({ realRcaReport: true }, section)
  expect(models).toHaveLength(3); expect(models.map(m => m.index)).toEqual([0, 0, 1])
  expect(new Set(models.map(m => m.key)).size).toBe(3)
  expect(models[0].table.rows[3][1]).toBe('우선순위: 0 / 점수: 0.000')
  expect(models[0].table.rows[0][1]).toBe('긴 가설\n다음 문장'); expect(models[1].table.rows[4][1]).toBe('상관은 인과를 입증하지 않음')
  expect(models[2].table).toMatchObject({ title: '환경', columns: REPORT_TABLE_COLUMNS, rows: [], emptyText: '연결된 조사 가설이 없습니다.' })
  expect(section).toEqual(before)
})
it('batch/mock·다른 절·다른 표는 기존 객체와 표시 구조를 유지한다', () => {
  const table = { columns: ['가설 코드', '제목', '가설', '판정', '주요 값', '우선순위', '점수', '판정 근거'], rows: [] }
  expect(rcaReportLinkedTables({}, { no: 3, tables: [table] })[0].table).toBe(table)
  expect(rcaReportLinkedTables({ realRcaReport: true }, { no: 5, tables: [table] })[0].table).toBe(table)
  const other = { columns: ['항목', '내용'], rows: [['값', '원문']] }
  expect(rcaReportLinkedTables({ realRcaReport: true }, { no: 3, tables: [other] })[0].table).toBe(other)
  expect(rcaReportLinkedTables(null, undefined)).toEqual([])
})
it('실제 원인의 범주·가설·원인·근거는 기존 R번호 묶음 하나에 속하며 서버 키를 유지한다', () => {
  const body = rcaReportFixture(), report = readRcaReport(body, { incidentId: 2 }), before = structuredClone(report)
  const section = report.sections[3], rows = reportRowPresentation(report, section, 'rca'), tables = reportRowTables(rows)
  expect(tables).toHaveLength(1); expect(tables[0].columns).toBe(ROOT_TABLE_COLUMNS)
  expect(rows.map(row => row.groupLabel)).toEqual(['R1', null, null]); expect(rows[0].rowSpan).toBe(3)
  expect(rows.map(row => row.label)).toEqual(['범주 및 가설', '근본원인', '채택 이유 및 검증 근거'])
  expect(rows.map(row => row.key)).toEqual(section.rows.map(row => row.k))
  expect(section.rows[1].serverField.key).toBe('root_cause:7:cause_desc')
  expect(section.rows[2].serverField.writable).toBe(false); expect(report).toEqual(before)
})
