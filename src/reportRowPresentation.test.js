import { expect, it } from 'vitest'
import { qaSubmissions } from './data/qaSubmissions'
import { RCA_FIELD } from './reportFields'
import { ROLE } from './role'
import { canEditReportField, FIELD_REVIEW, fieldReviewScope, reportFieldPolicy, policyRowReview, reportReviewVisible } from './reportFieldPolicy'
import { confirmReportRow, editReportRow } from './reportReview'
import { reportRowPresentation, reportRowTables, WHY_TABLE_COLUMNS, ROOT_TABLE_COLUMNS, REPORT_TABLE_COLUMNS, reportDisplayTitle, reportDisplayMode, reportDisplayNotice, reportDisplayType } from './reportRowPresentation'

it('기존 R1·R2 5Why 항목은 순서를 유지하며 원인 제목만 한 번 표시한다', () => {
  const section = { no: 5, rows: [{ k: 'R1, Why 1', v: '첫 근거' }, { k: 'R1, Why 2', v: '다음 근거' }, { k: 'R2, Why 1', v: '다른 원인 근거' }] }
  const report = { sections: [section] }, before = structuredClone(report)
  const result = reportRowPresentation(report, section, 'rca')
  expect(result.map(r => r.groupLabel)).toEqual(['R1', null, 'R2'])
  expect(result.map(r => r.rowSpan)).toEqual([2, 0, 1])
  expect(result.map(r => r.label)).toEqual(['Why 1', 'Why 2', 'Why 1'])
  expect(result.map(r => r.key)).toEqual(section.rows.map(r => r.k))
  expect(report).toEqual(before)
})
it('단일 실제 원인의 번호 없는 분석 항목도 R1 아래에 묶고 항목명은 보존한다', () => {
  const section = { no: 5, rows: [{ k: '1차 분석', v: '첫 조사' }, { k: '2차 분석', v: '다음 조사' }] }
  const report = { sections: [{ no: 4, rows: [{ k: 'R1 근본원인', cause: { id: 'R1' }, v: '원인 원문' }] }, section] }
  const result = reportRowPresentation(report, section, 'rca')
  expect(result.map(r => r.groupLabel)).toEqual(['R1', null])
  expect(result.map(r => r.rowSpan)).toEqual([2, 0])
  expect(result.map(r => r.label)).toEqual(['1차 분석', '2차 분석'])
  expect(result.map(r => r.causeId)).toEqual(['R1', 'R1'])
})
it('복수 원인에서 소속 불명확한 항목을 첫 원인으로 추정하거나 재배치하지 않는다', () => {
  const section = { no: 5, rows: [{ k: '1차 분석', v: '소속 미제공' }, { k: '2차 분석', causeId: 'R2', v: 'R2의 기록' }] }
  const report = { sections: [section], analysis: { causes: [{ id: 'R1' }, { id: 'R2' }] } }
  const result = reportRowPresentation(report, section, 'rca')
  expect(result.map(r => r.groupLabel)).toEqual([null, 'R2'])
  expect(result.map(r => r.key)).toEqual(['1차 분석', '2차 분석'])
})
it('완료보고서의 연계 5Why에도 같은 표시를 적용하고 다른 항목의 R1은 유지한다', () => {
  const section = { no: 3, rows: [
    { k: '가설별 5 Why / R1, Why 1', displayLabel: 'R1, Why 1', sourceRef: { section: 5 }, v: '보관 본문' },
    { k: '가설별 5 Why / R1, Why 2', displayLabel: 'R1, Why 2', sourceRef: { section: 5 }, v: '보관 본문 2' },
    { k: '채택 원인 / R1 근본원인', displayLabel: 'R1 근본원인', sourceRef: { section: 4 }, v: '원문' },
  ] }
  const report = { sections: [section] }
  const result = reportRowPresentation(report, section, 'completion')
  expect(result.map(r => r.groupLabel)).toEqual(['R1', null, 'R1'])
  expect(result.map(r => r.label)).toEqual(['Why 1', 'Why 2', '근본원인'])
  expect(reportRowPresentation(report, section, 'capa').map(r => r.label)).toEqual(section.rows.map(r => r.displayLabel))
})

it('세로 병합은 연속된 같은 원인에만 적용하고 다른 행을 가로지르지 않는다', () => {
  const section = { no: 5, rows: [{ k: 'R1, Why 1', v: '첫째' }, { k: 'R2, Why 1', v: '둘째' }, { k: 'R1, Why 2', v: '셋째' }] }
  const result = reportRowPresentation({ sections: [section] }, section, 'rca')
  expect(result.map(row => [row.groupLabel, row.rowSpan])).toEqual([['R1', 1], ['R2', 1], ['R1', 1]])
})

it('R1의 다섯 분석 행은 첫 셀 하나를 rowspan 5로 병합한다', () => {
  const section = { no: 5, rows: Array.from({ length: 5 }, (_, i) => ({ k: `${i + 1}차 분석`, causeId: 'R1', v: `기존 본문 ${i + 1}` })) }
  const report = { sections: [section] }, before = structuredClone(report)
  const rows = reportRowPresentation(report, section, 'rca')
  expect(rows.map(row => row.groupLabel)).toEqual(['R1', null, null, null, null])
  expect(rows.map(row => row.rowSpan)).toEqual([5, 0, 0, 0, 0])
  expect(rows.map(row => row.label)).toEqual(section.rows.map(row => row.k))
  expect(report).toEqual(before)
})

it('5 Why 표만 세 머리글을 사용하고 일반 항목은 두 머리글을 유지한다', () => {
  const section = { no: 5, rows: [{ k: '1차 분석', causeId: 'R1', v: '보존할 분석 문장' }] }
  const report = { sections: [section] }, why = reportRowTables(reportRowPresentation(report, section, 'rca'))
  expect(why[0].columns).toEqual(['원인', '분석 단계', '분석 내용'])
  expect(why[0].columns).toBe(WHY_TABLE_COLUMNS)
  const ordinary = reportRowTables(reportRowPresentation(report, section, 'incident'))
  expect(ordinary[0].columns).toEqual(['항목', '내용'])
  expect(ordinary[0].columns).toBe(REPORT_TABLE_COLUMNS)
})
it('완료보고서의 일반 항목과 5 Why를 표시 표로만 구분하고 원본 순서·소속·본문을 보존한다', () => {
  const section = { no: 3, rows: [
    { k: '기본 정보', v: '보존할 기록' },
    { k: 'R1, Why 1', sourceRef: { section: 5 }, v: 'R1 원문 1' },
    { k: 'R1, Why 2', sourceRef: { section: 5 }, v: 'R1 원문 2' },
    { k: 'R2, Why 1', sourceRef: { section: 5 }, v: 'R2 원문' },
    { k: '조사 한계', sourceRef: { section: 6 }, v: '그대로 보존' },
  ] }
  const report = { sections: [section] }, before = structuredClone(report)
  const tables = reportRowTables(reportRowPresentation(report, section, 'completion'))
  expect(tables.map(table => [table.why, table.start, table.rows.length])).toEqual([[false, 0, 1], [true, 1, 3], [false, 4, 1]])
  expect(tables.map(table => table.columns.length)).toEqual([2, 3, 2])
  expect(tables.flatMap(table => table.rows.map(row => row.key))).toEqual(section.rows.map(row => row.k))
  expect(tables[1].rows.map(row => row.rowSpan)).toEqual([2, 0, 1])
  expect(report).toEqual(before)
})

it('RCA 제목은 상태·저장 제목과 분리해 모든 표시 모드에서 통일한다', () => {
  const report = { title: '근본원인 조사 보고서 초안', docNo: 'unchanged', status: '공정 엔지니어 검토 중' }, before = structuredClone(report)
  for (const finished of [true, false]) expect(reportDisplayTitle(report, 'rca', finished)).toBe('RCA 보고서')
  expect(reportDisplayTitle({ title: '다른 보고서 초안' }, 'incident')).toBe('발생 보고서')
  expect(report).toEqual(before)
})
it('근본원인 표는 복수 원인을 각각 두 행으로 병합하고 저장 키·전체 본문·순서를 보존한다', () => {
  const report = structuredClone(qaSubmissions[0].report), section = report.sections.find(s => s.no === 4)
  section.rows.push(...section.rows.map(row => ({ ...row, k: row.k.replace('R1', 'R2'), causeId: 'R2', cause: undefined, v: '다른 원인의 사용자 본문' })))
  const before = structuredClone(report), rows = reportRowPresentation(report, section, 'rca'), tables = reportRowTables(rows)
  expect(rows.map(row => [row.groupLabel, row.rowSpan, row.label])).toEqual([['R1', 2, '근본원인'], [null, 0, '채택 이유 및 검증 근거'], ['R2', 2, '근본원인'], [null, 0, '채택 이유 및 검증 근거']])
  expect(tables[0].columns).toBe(ROOT_TABLE_COLUMNS)
  expect(tables[0].columns).toEqual(['원인', '항목', '내용'])
  expect(rows.map(row => section.rows[row.index].v)).toEqual(before.sections.find(s => s.no === 4).rows.map(row => row.v))
  expect(rows.map(row => row.key)).toEqual(section.rows.map(row => row.k))
  expect(report).toEqual(before)
})
it('세로 병합은 항목별 확인·수정 권한을 합치지 않고 QA와 완료본 읽기 전용을 유지한다', () => {
  const report = structuredClone(qaSubmissions[0].report), section = report.sections.find(s => s.no === 4)
  const scope = fieldReviewScope(report, ROLE.PROCESS, 'rca'), policy = reportFieldPolicy(report, ROLE.PROCESS, 'rca')
  editReportRow(section.rows[0], '사용자가 수정한 원인', true)
  confirmReportRow(section.rows[0], scope)
  const rows = reportRowPresentation(report, section, 'rca')
  const states = rows.map(item => policyRowReview(section.rows[item.index], section.no, policy, scope))
  expect(states).toEqual([FIELD_REVIEW.FILLED, FIELD_REVIEW.NEEDED])
  expect(states.map(state => canEditReportField(ROLE.PROCESS, 'rca', false, state))).toEqual([false, true])
  expect(states.map(state => canEditReportField(ROLE.QUALITY, 'rca', false, state))).toEqual([false, false])
  expect(states.map(state => canEditReportField(ROLE.PROCESS, 'rca', true, state))).toEqual([false, false])
  expect(rows.map(item => section.rows[item.index].fieldId)).toEqual([RCA_FIELD.ROOT, RCA_FIELD.REASON])
})
it('연계 원인과 5 Why가 이어져도 같은 R1 셀이 서로 다른 표를 가로지르지 않는다', () => {
  const section = { no: 3, rows: [
    { k: '채택된 근본원인 및 근거 / R1 근본원인', displayLabel: 'R1 근본원인', fieldId: RCA_FIELD.ROOT, sourceRef: { section: 4 }, v: '원인 전체' },
    { k: '채택된 근본원인 및 근거 / R1 채택 이유 및 검증 근거', displayLabel: 'R1 채택 이유 및 검증 근거', fieldId: RCA_FIELD.REASON, sourceRef: { section: 4 }, v: '근거 전체' },
    { k: '5 Why 분석 경로 / R1 1차 분석', displayLabel: 'R1 1차 분석', sourceRef: { section: 5 }, v: '첫 분석' },
  ] }
  const rows = reportRowPresentation({ sections: [section] }, section, 'completion'), tables = reportRowTables(rows)
  expect(rows.map(row => [row.groupLabel, row.rowSpan])).toEqual([['R1', 2], [null, 0], ['R1', 1]])
  expect(tables.map(table => table.columns)).toEqual([ROOT_TABLE_COLUMNS, WHY_TABLE_COLUMNS])
})
it('보관된 재분해 행이나 다른 보고서의 R1을 근본원인 두 항목으로 임의 묶지 않는다', () => {
  const section = { no: 4, rows: [{ k: 'R1 원인 내용', v: '보존' }, { k: 'R1 재현시험 조건', v: '보존' }] }
  expect(reportRowPresentation({ sections: [section] }, section, 'rca').map(row => row.grouped)).toEqual([false, false])
  const other = { no: 4, rows: [{ k: 'R1 근본원인', v: '다른 양식' }] }
  expect(reportRowTables(reportRowPresentation({ sections: [other] }, other, 'capa'))[0].columns).toBe(REPORT_TABLE_COLUMNS)
})

it('CAPA 최상위 항목은 공통 표에서 원인별 독립 항목으로 병합하지 않고 저장 행을 보존한다', () => {
  const section = { no: 1, rows: [
    { k: '공통 정보', v: '공통 값' },
    ...['근본원인', 'CA 조치 계획', 'CA 적용 범위', 'PA 조치 계획', 'PA 적용 범위'].map(k => ({ k: `R7 ${k}`, causeId: 'R7', v: `${k} 전체 본문` })),
    { k: 'R12 CA 조치 계획', causeId: 'R12', actionId: 'actual-ca', v: '다른 원인 내용' },
    { k: 'R9 추정 문구', v: '원인 식별자가 없는 공통 정보' },
  ] }, report = { sections: [section] }, before = structuredClone(report)
  const rows = reportRowPresentation(report, section, 'capa'), tables = reportRowTables(rows)
  expect(rows.map(r => r.rowSpan)).toEqual([0, 0, 0, 0, 0, 0, 0, 0])
  expect(rows.map(r => r.groupLabel)).toEqual([null, null, null, null, null, null, null, null])
  expect(rows[1].label).toBe('R7 근본원인'); expect(rows[2].label).toBe('R7 CA 조치 계획')
  expect(rows.at(-1).label).toBe('R9 추정 문구')
  expect(tables.map(t => t.columns)).toEqual([REPORT_TABLE_COLUMNS])
  expect(rows.map(r => r.key)).toEqual(section.rows.map(r => r.k))
  expect(report).toEqual(before)
})
it('CAPA 원인별 구분은 전용 내용 셀에 맡기고 공통 표의 RCA·다른 보고서는 그대로 둔다', () => {
  const section = { no: 2, rows: [{ k: 'cause[humidity] CA 이행 결과', causeId: 'cause[humidity]', v: 'CA 이행 본문' }, { k: 'cause[humidity] PA 이행 결과', causeId: 'cause[humidity]', v: 'PA 이행 본문' }] }
  const report = { sections: [section] }, rows = reportRowPresentation(report, section, 'capa')
  expect(rows.map(r => r.rowSpan)).toEqual([0, 0])
  expect(rows.map(r => r.label)).toEqual(['cause[humidity] CA 이행 결과', 'cause[humidity] PA 이행 결과'])
  expect(reportRowPresentation(report, section, 'rca').every(r => !r.grouped)).toBe(true)
  expect(reportRowPresentation(report, section, 'incident').every(r => !r.grouped)).toBe(true)
})

it.each([
  ['수율 이상 발생 보고서 초안', 'incident', '발생 보고서'],
  ['근본원인 조사 보고서', 'rca', 'RCA 보고서'],
  ['근본원인 조사 보고서 초안', 'rca', 'RCA 보고서'],
])('구형 저장 제목 %s는 본문·문서번호·저장 키를 바꾸지 않고 공통 제목을 사용한다', (title, type, expected) => {
  const report = { title, docNo: 'legacy-key', sections: [{ no: 1, rows: [{ k: '원본 키', v: '사용자가 저장한 본문' }] }] }, before = structuredClone(report)
  for (const finished of [true, false]) expect(reportDisplayTitle(report, type, finished)).toBe(expected)
  expect(report).toEqual(before)
})
it.each([[ROLE.PROCESS, 'incident'], [ROLE.PROCESS, 'rca'], [ROLE.QUALITY, 'capa'], [ROLE.QUALITY, 'completion']])('%s의 작성 중인 %s는 잠긴 행도 검토 표시를 유지하고 미리보기·완료 문서는 숨긴다', (actor, type) => {
  const visible = reportReviewVisible(actor, type, false)
  expect(visible).toBe(true)
  expect(canEditReportField(actor, type, false, FIELD_REVIEW.FILLED)).toBe(false)
  for (const selected of ['edit', 'raw', 'preview']) {
    expect(reportDisplayMode(selected, false, false)).toBe(selected)
    const mode = reportDisplayMode(selected, false, false)
    expect(visible && mode !== 'preview').toBe(selected !== 'preview')
    expect(reportDisplayMode(selected, true, false)).toBe('preview')
    expect(reportDisplayMode(selected, false, true)).toBe('preview')
  }
  expect(reportReviewVisible(actor, type, true)).toBe(false)
  expect(canEditReportField(actor, type, true, FIELD_REVIEW.NEEDED)).toBe(false)
})
it('QA에서 비운 안내는 구형 원문에서도 재노출하지 않고 다른 보고서의 안내는 보존한다', () => {
  const report = { notice: '이전 원문 안내' }, before = structuredClone(report)
  expect(reportDisplayNotice(report, '')).toBe('')
  expect(reportDisplayNotice(report, undefined)).toBe(report.notice)
  expect(reportDisplayNotice(report, '이 보고서의 안내')).toBe('이 보고서의 안내')
  expect(report).toEqual(before)
})

it('연계 열람도 RCA 승인 여부 대신 발생보고서 자체의 종류로 제목을 표시한다', () => {
  const incident = { title: '수율 이상 발생 보고서 초안', flow: 'confirmed', docNo: 'INC-legacy' }
  const rca = { title: '근본원인 조사 보고서', flow: 'sent', docNo: 'RCA-legacy' }
  const before = structuredClone({ incident, rca })
  expect(reportDisplayTitle(incident, reportDisplayType(incident, 'rca'), true)).toBe('발생 보고서')
  expect(reportDisplayTitle(rca, reportDisplayType(rca), true)).toBe('RCA 보고서')
  expect({ incident, rca }).toEqual(before)
})
