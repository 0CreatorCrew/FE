import { afterEach, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { parse, compileScript } from '@vue/compiler-sfc'
import { EVALUATION_STATE, EVALUATION_DECISION } from './qaCapaEvaluation'
import { useTextareaFit } from './useTextareaFit'
import * as completionContract from './completionWriteData'
import { loadWorkflowSfc, mountWorkflowSfc } from '../tools/fixtures/qaWorkflowMemory'
import { rawEffectiveness, effectiveness } from '../tools/fixtures/capaEffectivenessWrite'
import { evaluationWriteState, evaluationSnapshot, acceptEvaluation, evaluationApprovalReason } from './capaEvaluationWriteData'
import { createEvaluationWriteActions } from './capaEvaluationWriteActions'
import { rawCompletion, completion } from '../tools/fixtures/completionWrite'
import { completionWriteState, completionSnapshot, acceptCompletion, completionApprovalReason, completionDraftReport } from './completionWriteData'
import { createCompletionWriteActions } from './completionWriteActions'
import { completionReportPresentation, completionReportRaw } from './completionReportPresentation'
const mounted = []
afterEach(() => { mounted.splice(0).forEach(v => v.unmount()); vi.unstubAllGlobals() })
function handler(name, vars) {
  const descriptor = parse(readFileSync(new URL(`./views/${name}.vue`, import.meta.url), 'utf8')).descriptor
  const declaration = compileScript(descriptor, { id: name }).scriptSetupAst.find(n => n.type === 'FunctionDeclaration' && n.id.name === 'complete')
  return new Function(...Object.keys(vars), `return (${descriptor.scriptSetup.content.slice(declaration.start, declaration.end)})`)(...Object.values(vars))
}
it.each([null, '', '   '])('빈 평가 의견 %j은 클릭 토스트·초점 안내만 하고 승인/저장을 보내지 않는다', opinion => {
  const data = effectiveness(); data.review.review_opinion = opinion
  const state = evaluationWriteState(); acceptEvaluation(state, data, evaluationSnapshot(state))
  const transport = { get: vi.fn(), save: vi.fn(), approve: vi.fn() }, notify = vi.fn(), focus = vi.fn()
  const actions = createEvaluationWriteActions(state, 29, transport)
  expect(evaluationApprovalReason(state, { required: false })).toBe('')
  const click = handler('QaCapaEvaluation', { canWrite: { value: true }, approveDisabled: { value: false }, realQuery: { value: true }, actual: { value: { state: { value: state }, complete: actions.complete } }, formState: { value: { opinion } }, toast: { show: notify }, evaluationForm: { value: { focusOpinion: focus } } })
  const before = structuredClone(state.values)
  expect(click()).toBe(false); expect(notify).toHaveBeenCalledWith('fail', '평가 의견을 채워주세요'); expect(focus).toHaveBeenCalledOnce()
  expect(transport.approve).not.toHaveBeenCalled(); expect(transport.save).not.toHaveBeenCalled(); expect(state.values).toEqual(before)
})
it('실제 의견·요약은 별개로 보존하고 재조회로 QA 입력을 덮지 않는다', () => {
  const state = evaluationWriteState(), data = effectiveness()
  acceptEvaluation(state, data, evaluationSnapshot(state)); expect(state.values.review_opinion).toBe('서버 의견'); expect(state.values.evidence_summary).toBe('서버 요약')
  const transport = { get: vi.fn(), save: vi.fn(), approve: vi.fn() }, actions = createEvaluationWriteActions(state, 29, transport)
  actions.edit('review_opinion', 'QA가 이미 작성한 의견')
  const raw = rawEffectiveness(); raw.review.review_opinion = '새 서버 값'
  acceptEvaluation(state, effectiveness(raw), evaluationSnapshot(state))
  expect(state.values.review_opinion).toBe('QA가 이미 작성한 의견')
})
it('의견이 있어도 종합 판정·권한·완료 잠금 검증을 유지한다', async () => {
  const state = evaluationWriteState(), data = effectiveness(); data.review.overall_judgment = null
  acceptEvaluation(state, data, evaluationSnapshot(state)); const transport = { approve: vi.fn(), save: vi.fn() }
  const actions = createEvaluationWriteActions(state, 29, transport)
  expect(await actions.complete()).toBe(false); expect(transport.approve).not.toHaveBeenCalled()
  state.server.can_approve = false; expect(evaluationApprovalReason(state, { required: false })).toContain('승인할 수 없습니다')
})
it('평가 입력 노출 메서드는 실제 textarea를 스크롤·포커스하며 읽기 전용에서는 동작하지 않는다', async () => {
  vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} })
  const component = loadWorkflowSfc(new URL('./components/QaCapaEvaluationForm.vue', import.meta.url), { '../role': { role: { value: 'quality' }, ROLE: { QUALITY: 'quality', PROCESS: 'process' } }, '../qaCapaEvaluation': { EVALUATION_STATE, EVALUATION_DECISION }, '../useTextareaFit': { useTextareaFit } })
  const page = mountWorkflowSfc(component, { state: { opinion: '', summary: '', status: 'draft' }, inputLocked: false }); mounted.push(page)
  expect(page.exposed.focusOpinion()).toBe(true)
  const input = page.find(n => n.type === 'textarea' && n.props.id === 'qceform-opinion')[0]
  expect(input.focused).toBe(true); expect(input.scrolled).toBe(true)
  await page.update({ readOnly: true }); expect(page.exposed.focusOpinion()).toBe(false)
})
it('최종 처분 미선택은 선택 영역 안내만 하며 종결 POST와 PATCH를 보내지 않는다', () => {
  const raw = rawCompletion(); raw.sections.qa_review.final_disposition = null
  const state = completionWriteState(); acceptCompletion(state, completion(raw), completionSnapshot(state))
  expect(completionApprovalReason(state, { required: false })).toBe('')
  const transport = { get: vi.fn(), save: vi.fn(), approve: vi.fn() }, actions = createCompletionWriteActions(state, 29, transport), notify = vi.fn(), focus = vi.fn()
  const click = handler('QaCompletionReport', { canWrite: { value: true }, completeDisabled: { value: false }, realQuery: { value: true }, actual: { state: { value: state }, complete: actions.complete }, toast: { show: notify }, editor: { value: { focusRow: focus } } })
  expect(click()).toBe(false); expect(notify).toHaveBeenCalledWith('fail', '최종 처분 상태를 선택해 주세요'); expect(focus).toHaveBeenCalledWith(5, '최종 처분 상태')
  expect(transport.save).not.toHaveBeenCalled(); expect(transport.approve).not.toHaveBeenCalled()
})
it('체크 형태의 native radio는 단일 선택·문자열 변경 이벤트를 보존한다', async () => {
  const changed = vi.fn(), component = loadWorkflowSfc(new URL('./components/CompletionDisposition.vue', import.meta.url), { '../completionWriteData': completionContract })
  const page = mountWorkflowSfc(component, { modelValue: '폐기', 'onUpdate:modelValue': changed }); mounted.push(page)
  let inputs = page.find(n => n.type === 'input')
  expect(inputs.map(n => n.props.value)).toEqual(['출하 승인', '폐기', '재가공']); expect(inputs.every(n => n.props.type === 'radio')).toBe(true)
  expect(new Set(inputs.map(n => n.props.name)).size).toBe(1); expect(inputs.filter(n => n.props.checked).map(n => n.props.value)).toEqual(['폐기'])
  inputs[0].props.onChange(); expect(changed).toHaveBeenCalledWith('출하 승인')
  await page.update({ modelValue: '출하 승인' }); inputs = page.find(n => n.type === 'input')
  expect(inputs.filter(n => n.props.checked).map(n => n.props.value)).toEqual(['출하 승인'])
})
it.each(['출하 승인', '폐기', '재가공'])('선택값 %s는 저장·재조회·읽기 전용/Raw에 같은 문자열을 유지한다', async disposition => {
  const state = completionWriteState(), server = completion(); acceptCompletion(state, server, completionSnapshot(state))
  const transport = { save: vi.fn(async (_id, patch) => { const raw = rawCompletion(); Object.assign(raw.sections.qa_review, patch); return completion(raw) }) }
  const actions = createCompletionWriteActions(state, 29, transport); actions.edit('final_disposition', disposition)
  await actions.save(); const report = completionDraftReport(state), sections = completionReportPresentation(report)
  expect(state.values.final_disposition).toBe(disposition)
  expect(completionReportRaw(sections, '완료보고서').join('\n')).toContain(disposition)
  if (transport.save.mock.calls.length) expect(transport.save.mock.calls[0][1]).toEqual({ final_disposition: disposition })
})
