import { readFileSync } from 'node:fs'
import { parse, compileScript } from '@vue/compiler-sfc'
import { baseParse } from '@vue/compiler-dom'
import { computed } from 'vue'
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

// 실제 RCA DTO → 화면의 status-label → 공통 편집기 배지까지 검증한다.
it.each([
  ['RCA 보고서 작성 중', '공정 엔지니어 작성 중'],
  ['RCA 보고서 검토 중', '품질 담당자 검토 중'],
  ['CAPA 보고서 작성 중', '승인 완료'],
  ['완료', '승인 완료'],
])('읽기 전용 RCA의 서버 상태 %s를 배지에 보존한다', (status, label) => {
  const body = { ...rcaReportFixture(), status, status_label: label }, before = structuredClone(body)
  const report = readRcaReport(body, { incidentId: body.incident_id })
  const page = parse(readFileSync(new URL('./views/ServerRcaReport.vue', import.meta.url), 'utf8')).descriptor
  const findEditor = node => node.tag === 'ReportEditor' ? node : node.children?.map(findEditor).find(Boolean)
  const editor = findEditor(baseParse(page.template.content))
  const binding = editor.props.find(prop => prop.type === 7 && prop.name === 'bind' && prop.arg?.content === 'status-label')
  expect(binding).toBeDefined()
  const statusLabel = new Function('state', `return (${binding.exp.content})`)({ report })
  const component = parse(readFileSync(new URL('./components/ReportEditor.vue', import.meta.url), 'utf8')).descriptor
  const script = compileScript(component, { id: 'rca-status-regression' })
  const declaration = script.scriptSetupAst.flatMap(node => node.type === 'VariableDeclaration' ? node.declarations : []).find(node => node.id.name === 'status')
  const expression = component.scriptSetup.content.slice(declaration.init.start, declaration.init.end)
  for (const readOnly of [true, false]) {
    const badge = new Function('props', 'finished', 'doc', 'computed', `return (${expression})`)({ statusLabel }, { value: readOnly }, { value: report }, computed)
    expect(badge.value).toBe(label)
  }
  expect(body).toEqual(before)
  expect(report.serverRcaReport).toEqual(before)
})

it('실제 RCA 명칭은 제목·Raw/미리보기의 공통 제목과 같고 중복 종류 표시는 실제 RCA에서만 생략한다', () => {
  const body = rcaReportFixture(), before = structuredClone(body), report = readRcaReport(body, { incidentId: 2 })
  expect(report).toMatchObject({ type: 'RCA 보고서', title: 'RCA 보고서' }); expect(report.serverRcaReport).toEqual(before)
  const part = parse(readFileSync(new URL('./components/ReportEditor.vue', import.meta.url), 'utf8')).descriptor
  const find = node => node.props?.some(prop => prop.name === 'class' && prop.value?.content === 'redit-type') ? node : node.children?.map(find).find(Boolean)
  const branch = find(baseParse(part.template.content)).props.find(prop => prop.type === 7 && prop.name === 'if').exp.content
  const visible = new Function('doc', 'title', `return (${branch})`)
  expect(visible(report, report.title)).toBe(false)
  expect(visible({ type: '다른 문서', title: '다른 문서' }, '다른 문서')).toBe(true)
})

import { rcaDashboardReportPrimary } from './rcaReportPresentation'
it('서버와 mock에서 보고서 승인 후 강조를 해제한다', () => {
  expect(rcaDashboardReportPrimary({ workflow: { stages: [{ id: 'rca', state: 'done' }] } })).toBe(false)
  expect(rcaDashboardReportPrimary({ rcaWorkflow: { approved: true } })).toBe(false)
})
it('분석 완료만으로 보고서 승인을 추정하지 않는다', () => {
  expect(rcaDashboardReportPrimary({ result: {}, workflow: { stages: [{ id: 'rca', state: 'current' }] } })).toBe(true)
  expect(rcaDashboardReportPrimary({ rcaWorkflow: { approved: false } })).toBe(true)
})
