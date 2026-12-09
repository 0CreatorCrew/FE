import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { parse as parseSfc } from '@vue/compiler-sfc'
import { baseParse } from '@vue/compiler-dom'
import { reportTableReviewMarks } from './reportRowPresentation'
import { FIELD_REVIEW } from './reportFieldPolicy'

const source = name => readFileSync(new URL(`./components/${name}.vue`, import.meta.url), 'utf8')
const binding = (node, name) => node.props?.find(prop => prop.name === 'bind' && prop.arg?.content === name)?.exp?.content
const condition = node => node.props?.find(prop => prop.name === 'if')?.exp?.content
function nodes(name) {
  const result = [], root = baseParse(parseSfc(source(name)).descriptor.template.content)
  function visit(node, parents = []) {
    if (node.type === 1) result.push({ node, parents })
    for (const child of node.children ?? []) visit(child, [...parents, node])
  }
  visit(root)
  return result
}
it('미리보기는 저장된 셀·행 상태를 변경하지 않고 본문의 검토 표시를 모두 제거한다', () => {
  const rows = [['진행 상태', '이행 완료'], ['판정', '[X] 유효']], states = [[FIELD_REVIEW.FILLED, FIELD_REVIEW.NEEDED], [FIELD_REVIEW.NEEDED, FIELD_REVIEW.FILLED]]
  const before = structuredClone({ rows, states })
  for (const rowReviewOnly of [true, false]) expect(reportTableReviewMarks(rows, [FIELD_REVIEW.NEEDED, FIELD_REVIEW.FILLED], states, rowReviewOnly, false)).toEqual([[undefined, undefined], [undefined, undefined]])
  expect(reportTableReviewMarks(rows, undefined, states, false, true)).toEqual(states)
  expect({ rows, states }).toEqual(before)
})
it('일반·병합·연계·이어서 보는 본문 표와 CAPA 전용 본문에 같은 미리보기 조건을 전달한다', () => {
  const elements = nodes('ReportEditor'), tables = elements.filter(({ node }) => node.tag === 'ReportReadOnlyTable')
  expect(tables).toHaveLength(4)
  for (const { node } of tables) expect(binding(node, 'show-review')).toBe('bodyReviewVisible')
  expect(binding(elements.find(({ node }) => node.tag === 'CapaReportBody').node, 'review-visible')).toBe('bodyReviewVisible')
  expect(source('ReportEditor')).toContain("const bodyReviewVisible = computed(() => reviewVisible.value && mode.value !== 'preview')")
})
it('그림 캡션·항목 표시의 부모를 제거하고 목차와 범례의 기존 조건은 유지한다', () => {
  const elements = nodes('ReportEditor'), marks = elements.filter(({ node }) => node.tag === 'ReportReviewMark')
  const body = marks.filter(({ parents }) => parents.some(node => node.props?.some(prop => prop.name === 'class' && prop.value?.content === 'redit-doc')))
  expect(body).toHaveLength(4)
  for (const { node, parents } of body) expect([node, ...parents].some(parent => condition(parent) === 'bodyReviewVisible')).toBe(true)
  const toc = marks.filter(({ parents }) => parents.some(node => node.tag === 'nav'))
  expect(toc).toHaveLength(3)
  for (const { parents } of toc) expect(parents.some(parent => condition(parent)?.includes('reviewVisible'))).toBe(true)
})
it('공통 표는 아이콘용 wrapper를 렌더링하지 않고 CAPA 내용 내부 표에도 적용한다', () => {
  const marks = nodes('ReportReadOnlyTable').filter(({ node }) => node.tag === 'ReportReviewMark')
  expect(marks).toHaveLength(2)
  for (const { parents } of marks) expect(parents.some(node => condition(node) === 'showReview && displayStates[rowIndex]?.[index]')).toBe(true)
  const body = nodes('CapaReportBody')
  expect(binding(body.find(({ node }) => node.tag === 'ReportReadOnlyTable').node, 'show-review')).toBe('reviewVisible')
  expect(condition(body.find(({ node }) => node.tag === 'ReportReviewMark').node)).toBe('reviewVisible')
})

it('미리보기 전용 문서의 일반 표·중첩 표도 저장된 상태 속성보다 미표시를 우선한다', () => {
  const tables = nodes('QaCapaPreview').filter(({ node }) => node.tag === 'ReportReadOnlyTable')
  expect(tables).toHaveLength(2)
  for (const { node } of tables) expect(binding(node, 'show-review')).toBe('false')
})

it('작성 가능한 초안은 편집기로 시작하고 잠긴 일반·R1 행의 검토 표시를 편집 권한과 분리한다', () => {
  expect(source('ReportEditor')).toContain("selectedMode.value = props.readOnly ? 'preview' : 'edit'")
  expect(source('ReportEditor')).toContain('reportDisplayMode(selectedMode.value, props.previewOnly, editingLocked.value)')
  const marks = nodes('ReportEditor').filter(({ node }) => node.tag === 'ReportReviewMark' && binding(node, 'label')?.startsWith('policyRowReview'))
  expect(marks).toHaveLength(1)
  expect(marks[0].parents.some(node => condition(node) === 'bodyReviewVisible')).toBe(true)
  expect(marks[0].parents.some(node => condition(node)?.includes('canEditRow'))).toBe(false)
  const capaMarks = nodes('CapaReportBody').filter(({ node }) => node.tag === 'ReportReviewMark')
  expect(capaMarks.map(({ node }) => binding(node, 'label'))).toEqual(['item.state', 'entry.state', 'block.entry.state'])
  for (const { node, parents } of capaMarks) {
    expect(condition(node)).toBe('reviewVisible')
    expect(parents.some(node => condition(node)?.includes('editable'))).toBe(false)
  }
  expect(source('CapaReportBody')).toContain('rowStates: capaTableRowStates(entry.table, cells)')
})
it('QA RCA는 공통 읽기 전용 본문을 직접 표시하고 안내·관련 slot·보기 탭을 되살리지 않는다', () => {
  const qa = nodes('../views/QaReport'), editor = qa.find(({ node }) => node.tag === 'ReportEditor').node
  expect(editor.props.some(prop => prop.name === 'read-only')).toBe(true)
  expect(binding(editor, 'preview-only')).toBe('!incident')
  expect(binding(editor, 'actor')).toBe('ROLE.QUALITY')
  expect(binding(editor, 'review-type')).toBe("incident ? 'incident' : 'rca'")
  expect(editor.props.find(prop => prop.name === 'notice').value.content).toBe('')
  expect(qa.some(({ node }) => node.props.some(prop => prop.name === 'slot' && prop.arg?.content === 'related'))).toBe(false)
  expect(source('../views/QaReport')).not.toContain('공정 엔지니어가 제출한 RCA 보고서입니다.')
  expect(source('ReportEditor')).toContain('reportDisplayNotice(r, props.notice)')
  const modes = nodes('ReportEditor').find(({ node }) => node.props.some(prop => prop.name === 'class' && prop.value?.content === 'redit-modes')).node
  expect(modes.props.find(prop => prop.name === 'else-if').exp.content).toBe('!previewOnly && !editingLocked')
  const process = nodes('../views/IncidentReport').find(({ node }) => node.tag === 'ReportEditor').node
  expect(process.props.some(prop => prop.name === 'preview-only' || prop.arg?.content === 'preview-only')).toBe(false)
  expect(binding(process, 'actor')).toBe('realMode ? role.value : ROLE.PROCESS')
  expect(qa.some(({ node }) => node.tag === 'QaReviewPanel')).toBe(true)
  expect(source('../views/QaReport')).toContain('performReview(QA_REVIEW.APPROVED)')
  expect(source('../views/QaReport')).toContain('performReview(QA_REVIEW.CHANGES)')
})
