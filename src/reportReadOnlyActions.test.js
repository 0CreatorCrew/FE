import { expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { computed } from 'vue'
import { parse, compileScript } from '@vue/compiler-sfc'
import { baseParse } from '@vue/compiler-dom'
import { canApproveFinalReport } from './capaFinalReportActions'
import { completion, rawCompletion, closedCompletion } from '../tools/fixtures/completionWrite'
import { completionWriteState, completionSnapshot, acceptCompletion, completionCanEdit, completionApprovalReason } from './completionWriteData'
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
const evaluate = (expression, values) => { values = { processMode: { value: false }, canWrite: { value: true }, ...values }; return new Function(...Object.keys(values), `return (${expression})`)(...Object.values(values)) }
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
    state: { value: { server: record, needsCheck } }, planStage: {value:false}, canApproveFinalReport }).value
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
  for(const readOnly of [true,false]) {
    const showSave = evaluate(binding('QaCapaReport','showSave'),{computed,planStage:{value:false},readOnly:{value:readOnly}}).value
    expect(evaluate(condition,{readOnly,showSave})).toBe(!readOnly)
  }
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
  const click = evaluate(descriptor.scriptSetup.content.slice(declaration.start, declaration.end), { realQuery: { value: true }, actual: { ...actions, state: { value: state } }, actions: null, completeDisabled: { get value() { return state.processing || !state.needsApprovalCheck && !!completionApprovalReason(state, { required: false }) } }, toast: { show: vi.fn() }, editor: { value: null } })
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


function planButtons({ editable=true, approvable=true, final=false, finalApproval=false, approved=false, review=false, check=false, enabled=true }={}) {
  const record={...server(),can_edit:editable,can_approve:approvable,can_approve_report:finalApproval,status:final?'완료보고서 작성 중':approved?'CAPA 진행 중':'CAPA 보고서 작성 중'}
  const planActual={state:{value:{needsReview:review,needsApprovalCheck:check}},approved:{value:approved},completeDisabled:{value:!approvable},save:vi.fn(),complete:vi.fn()}
  const actual={disabled:{value:!finalApproval},complete:vi.fn()}
  const values={computed,realQuery:{value:true},planStage:{value:!final},state:{value:{server:record,processing:false,needsCheck:check}},readOnly:{value:final||!editable},planActual,actual,canApproveFinalReport,
    realApprovalEnabled:enabled,planWriteModes:new Set(enabled?['saveCapaPlan','approveCapaPlan']:[]),loading:{value:false},error:{value:null}}
  const showSave=evaluate(binding('QaCapaReport','showSave'),values).value,showComplete=evaluate(binding('QaCapaReport','showComplete'),values).value
  const completeDisabled=evaluate(binding('QaCapaReport','completeDisabled'),values).value
  return {save:!!evaluate(buttonCondition('QaCapaReport','임시저장'),{showSave}),complete:!!evaluate(buttonCondition('QaCapaReport','작성 완료'),{showComplete}),completeDisabled,
    click:evaluate(binding('QaCapaReport','complete'),values),planActual,actual}
}
it.each([[true,true,true,true],[true,false,true,false],[false,true,false,true],[false,false,false,false]])('계획 편집%s/승인%s는 별도 권한으로 버튼%s/%s를 표시한다', (editable,approvable,save,complete)=>{
  const page=planButtons({editable,approvable})
  expect(page).toMatchObject({save,complete,completeDisabled:!approvable})
  if(complete){page.click();expect(page.planActual.complete).toHaveBeenCalledTimes(1);expect(page.actual.complete).not.toHaveBeenCalled()}
})
it('최종 CAPA는 can_edit=false/can_approve=false여도 can_approve_report=true이면 읽기 전용 본문과 승인 버튼을 함께 유지한다',()=>{
  const page=planButtons({final:true,editable:false,approvable:false,finalApproval:true})
  expect(page).toMatchObject({save:false,complete:true,completeDisabled:false});page.click()
  expect(page.actual.complete).toHaveBeenCalledTimes(1);expect(page.planActual.complete).not.toHaveBeenCalled()
})
it('계획 승인 뒤 수행 대기에서는 업무 버튼을 숨기되 불명확 결과 GET 확인은 남긴다',()=>{
  expect(planButtons({editable:false,approvable:false,approved:true})).toMatchObject({save:false,complete:false})
  expect(planButtons({editable:false,approvable:false,approved:true,check:true})).toMatchObject({save:false,complete:true})
})
it('버전/필드 경합의 읽기 전용 상태에서도 기존 다시 불러오기 GET 진입을 보존한다',()=>{
  expect(planButtons({editable:false,approvable:false,review:true})).toMatchObject({save:true,complete:false})
})
it('명시한 계획/최종 real 키가 없으면 서버 허용만으로 업무 버튼을 만들지 않는다',()=>{
  expect(planButtons({enabled:false})).toMatchObject({save:false,complete:false})
  expect(planButtons({final:true,finalApproval:true,enabled:false})).toMatchObject({save:false,complete:false})
})


function evaluationButton({real=true,record={status:'CAPA 진행 중',can_edit:false,can_approve:true},completed=false,check=false}={}) {
  const actual={value:{state:{value:{needsApprovalCheck:check}},approveDisabled:{value:!record?.can_approve}}}
  const showComplete=evaluate(binding('QaCapaEvaluation','showComplete'),{computed,realQuery:{value:real},data:{value:record},completed:{value:completed},actual}).value
  const disabled=evaluate(binding('QaCapaEvaluation','approveDisabled'),{computed,realQuery:{value:real},actual,busy:{value:false}}).value
  return {visible:!!evaluate(buttonCondition('QaCapaEvaluation','유효성 평가 완료'),{showComplete}),disabled}
}
it.each([['완료 기록 있음',true,false],['승인 일시 누락',false,false],['결과 확인 사본 있음',true,true]])('종결 사건은 %s이어도 평가 완료 버튼을 표시하지 않는다',(_,completed,check)=>{
  expect(evaluationButton({record:{status:'완료',can_edit:false,can_approve:false},completed,check}).visible).toBe(false)
})
it('평가 승인 완료 후 다음 단계에서도 완료 버튼을 숨긴다',()=>{
  expect(evaluationButton({record:{status:'완료보고서 작성 중',can_approve:false},completed:true}).visible).toBe(false)
})
it('활성 평가의 편집 불가·승인 가능 권한은 본문 잠금과 별개로 유지한다',()=>{
  expect(evaluationButton()).toEqual({visible:true,disabled:false})
})
it('진행 사건의 불명확 승인 결과 GET 확인은 유지한다',()=>{
  expect(evaluationButton({record:{status:'완료보고서 작성 중',can_approve:false},completed:true,check:true}).visible).toBe(true)
})
it('실제 응답 전에는 평가 완료 버튼을 표시하지 않는다',()=>{
  expect(evaluationButton({record:null}).visible).toBe(false)
})
it('기존 mock 평가의 완료 여부에 따른 버튼 표시를 유지한다',()=>{
  expect(evaluationButton({real:false,completed:true}).visible).toBe(false)
  expect(evaluationButton({real:false,completed:false}).visible).toBe(true)
})
