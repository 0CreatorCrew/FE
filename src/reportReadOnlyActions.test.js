import { expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { computed } from 'vue'
import { parse, compileScript } from '@vue/compiler-sfc'
import { baseParse } from '@vue/compiler-dom'
import { canApproveFinalReport } from './capaFinalReportActions'
import { completion, rawCompletion, closedCompletion } from '../tools/fixtures/completionWrite'
import { completionWriteState, completionSnapshot, acceptCompletion, completionCanEdit } from './completionWriteData'
import { createCompletionWriteActions } from './completionWriteActions'

const view = name => parse(readFileSync(new URL(`./views/${name}.vue`, import.meta.url), 'utf8')).descriptor
function binding(name, key) {
  const descriptor = view(name), compiled = compileScript(descriptor, { id: 'read-actions-contract' })
  for (const node of compiled.scriptSetupAst) if (node.type === 'VariableDeclaration') {
    const declaration = node.declarations.find(item => item.id.name === key)
    if (declaration) return descriptor.scriptSetup.content.slice(declaration.init.start, declaration.init.end)
  }
  throw new Error('표시 계산식을 찾지 못했습니다')
}
const evaluate = (expression, values) => new Function(...Object.keys(values), `return (${expression})`)(...Object.values(values))
function buttonCondition(name, label) {
  const nodes = [], text = node => node.type === 2 ? node.content : node.type === 5 ? node.content.content : (node.children ?? []).map(text).join('')
  const collect = node => {
    if (node.tag === 'button' && text(node).includes(label)) nodes.push(node)
    ;(node.children ?? []).forEach(collect)
  }
  collect(baseParse(view(name).template.content))
  expect(nodes).toHaveLength(1)
  const condition = nodes[0].props.find(prop => prop.type === 7 && prop.name === 'if')?.exp.content
  expect(condition).toBeTruthy()
  return condition
}
const server = () => ({ status: '완료보고서 작성 중', can_approve_report: true, report_approved_at: null })
function capaVisible({ real = true, readOnly = true, enabled = false, record = server(), needsCheck = false } = {}) {
  const realApprovalEnabled = evaluate(binding('QaCapaReport', 'realApprovalEnabled').replaceAll('import.meta.env', 'environment'), {
    environment: { VITE_API_REAL: enabled ? 'capaReport,approveCapaReport' : 'capaReport,completionReport' },
  })
  const showComplete = evaluate(binding('QaCapaReport', 'showComplete'), { computed, realQuery: { value: real }, readOnly: { value: readOnly }, realApprovalEnabled,
    state: { value: { server: record, needsCheck } }, canApproveFinalReport }).value
  return evaluate(buttonCondition('QaCapaReport', '작성 완료'), { showComplete })
}
it('현재 조회 real 설정은 서버에 승인 가능 기록이 있어도 작성 완료를 표시하지 않는다', () => {
  expect(capaVisible()).toBe(false)
})
it.each([null, { ...server(), can_approve_report: false }, { ...server(), status: '완료', report_approved_at: '2026-12-09T09:00:00' }])('서버 권한·기록이 읽기 전용이면 CAPA 작성 완료가 없다: %s', record => {
  expect(capaVisible({ enabled: true, record })).toBe(false)
})
it('명시적 승인 real 설정과 실제 권한이 있는 업무 상태는 기존 최종 승인 버튼을 보존한다', () => {
  expect(capaVisible({ enabled: true })).toBe(true)
  expect(capaVisible({ enabled: true, record: { ...server(), can_approve_report: false }, needsCheck: true })).toBe(true)
})
it.each(['QaCapaReport', 'QaCompletionReport'])('%s의 읽기 전용 임시저장은 숨기고 편집 가능한 mock 상태는 유지한다', name => {
  const condition = buttonCondition(name, '임시저장')
  expect(evaluate(condition, { readOnly: true })).toBe(false)
  expect(evaluate(condition, { readOnly: false })).toBe(true)
})
function completionVisible(state, real = true) {
  const readOnly = !completionCanEdit(state), actual = { state: { value: state } }, realQuery = { value: real }
  const showComplete = evaluate(binding('QaCompletionReport', 'showComplete'), { computed, realQuery, actual, data: { value: state.server }, readOnly: { value: readOnly } }).value
  return Object.fromEntries(['임시저장', '작성 완료', '다시 시도'].map(label => [label,
    !!evaluate(buttonCondition('QaCompletionReport', label), { readOnly, realQuery: real, actual, showComplete })]))
}
function completionPage(data = completion()) {
  const state = completionWriteState()
  acceptCompletion(state, data, completionSnapshot(state))
  let current = true
  const transport = { get: vi.fn(async () => closedCompletion()), save: vi.fn(), approve: vi.fn(async () => closedCompletion()) }
  const actions = createCompletionWriteActions(state, 29, transport, { isCurrent: () => current })
  const descriptor = view('QaCompletionReport'), ast = compileScript(descriptor, { id: 'completion-click' }).scriptSetupAst
  const declaration = ast.find(node => node.type === 'FunctionDeclaration' && node.id.name === 'complete')
  const click = evaluate(descriptor.scriptSetup.content.slice(declaration.start, declaration.end), { realQuery: { value: true }, actual: actions, actions: null })
  return { state, transport, click, actions, leave: () => { current = false; actions.dispose() } }
}
it.each([completion(rawCompletion({ can_edit: false, can_approve: false })), closedCompletion()])('편집·승인 불가 또는 종결한 완료보고서는 업무 버튼이 없다', data => {
  const { state } = completionPage(data)
  expect(completionVisible(state)).toEqual({ 임시저장: false, '작성 완료': false, '다시 시도': false })
})
it('QA 편집·승인 권한을 분리하며 권한 있는 작성 완료 클릭은 기존 #85 핸들러에 연결한다', async () => {
  const editable = completionPage()
  expect(completionVisible(editable.state)).toMatchObject({ 임시저장: true, '작성 완료': true })
  const approvalOnly = completionPage(completion(rawCompletion({ can_edit: false, can_approve: true })))
  expect(completionVisible(approvalOnly.state)).toMatchObject({ 임시저장: false, '작성 완료': true })
  expect(await approvalOnly.click()).toBe(true)
  expect(approvalOnly.transport.save).not.toHaveBeenCalled()
  expect(approvalOnly.transport.approve).toHaveBeenCalledTimes(1)
  expect(approvalOnly.transport.get).toHaveBeenCalledTimes(1)
  expect(completionVisible(approvalOnly.state)).toEqual({ 임시저장: false, '작성 완료': false, '다시 시도': false })
})
it('불명확 승인 후 읽기 전용이어도 결과 재확인을 표시하며 다음 클릭은 GET만 한다', async () => {
  const { state, transport, click } = completionPage()
  transport.get.mockRejectedValueOnce(new Error('조회 실패'))
  expect(await click()).toBe(false)
  // 재조회로 편집·승인 권한을 잃어도 승인 결과 확인 경로는 남는다.
  state.server = closedCompletion()
  expect(state.needsApprovalCheck).toBe(true)
  expect(completionVisible(state)).toEqual({ 임시저장: false, '작성 완료': true, '다시 시도': true })
  expect(await click()).toBe(true)
  expect(transport.approve).toHaveBeenCalledTimes(1)
  expect(transport.get).toHaveBeenCalledTimes(2)
  expect(transport.save).not.toHaveBeenCalled()
})
it('처리 중 중복 클릭과 이탈 뒤 늦은 승인 응답은 추가 요청·상태 반영을 하지 않는다', async () => {
  const { state, transport, click, leave } = completionPage()
  let resolve
  transport.approve.mockReturnValueOnce(new Promise(done => { resolve = done }))
  const pending = click(); await Promise.resolve(); await Promise.resolve()
  expect(state.processing).toBe(true)
  expect(await click()).toBe(false)
  leave(); resolve(closedCompletion())
  expect(await pending).toBe(false)
  expect(transport.approve).toHaveBeenCalledTimes(1)
  expect(transport.get).not.toHaveBeenCalled()
  expect(state.server.status).toBe('완료보고서 작성 중')
})
it('mock 완료보고서도 읽기 전용에서만 업무 버튼을 숨긴다', () => {
  expect(completionVisible(completionPage().state, false)).toEqual({ 임시저장: true, '작성 완료': true, '다시 시도': true })
  expect(completionVisible(completionPage(closedCompletion()).state, false)).toEqual({ 임시저장: false, '작성 완료': false, '다시 시도': false })
})
it('편집 가능한 CAPA mock 화면의 저장·완료 경로를 보존한다', () => {
  expect(capaVisible({ real: false, readOnly: false })).toBe(true)
  expect(capaVisible({ real: false, readOnly: true })).toBe(false)
})
it.each([
  ['품질 담당자 읽기', 'quality', false, false, false],
  ['공정 승인 불가', 'process', false, false, false],
  ['이미 승인됨', 'process', true, true, false],
  ['공정 최초 승인 가능', 'process', false, true, true],
])('%s 발생보고서의 승인 버튼은 실제 노출 조건을 따른다', (_, role, approved, canApprove, expected) => {
  const condition = buttonCondition('IncidentReport', '승인하기')
  expect(!!evaluate(condition, { state: { report: { incidentApproved: approved } }, role: { value: role }, ROLE: { PROCESS: 'process' }, canApprove })).toBe(expected)
})
