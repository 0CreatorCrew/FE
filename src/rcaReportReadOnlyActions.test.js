import { expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { computed } from 'vue'
import { parse, compileScript } from '@vue/compiler-sfc'
import { baseParse } from '@vue/compiler-dom'
import { ROLE } from './role'
import { canEditRcaReport, canSubmitRcaReport } from './rcaReportData'

const part = parse(readFileSync(new URL('./views/ServerRcaReport.vue', import.meta.url), 'utf8')).descriptor
const script = compileScript(part, { id: 'rca-closed-actions' })
const run = (expression, values) => new Function(...Object.keys(values), `return (${expression})`)(...Object.values(values))
function binding(key, values) {
  const node = script.scriptSetupAst.filter(n => n.type === 'VariableDeclaration').flatMap(n => n.declarations).find(n => n.id.name === key)
  return run(part.scriptSetup.content.slice(node.init.start, node.init.end), values).value
}
function action(label, values) {
  const buttons = [], text = n => n.type === 2 ? n.content : n.type === 5 ? n.content.content : (n.children ?? []).map(text).join('')
  function visit(node, conditions = []) {
    const condition = node.props?.find(p => p.type === 7 && p.name === 'if')?.exp.content
    const branch = condition ? [...conditions, condition] : conditions
    if (node.tag === 'button' && text(node).includes(label)) buttons.push({ node, branch })
    for (const child of node.children ?? []) visit(child, branch)
  }
  visit(baseParse(part.template.content)); expect(buttons).toHaveLength(1)
  const { node, branch } = buttons[0], disabled = node.props.find(p => p.type === 7 && p.name === 'bind' && p.arg.content === 'disabled').exp.content
  return { visible: branch.every(expression => !!run(expression, values)), disabled: !!run(disabled, values) }
}
function page({ status = 'RCA 보고서 작성 중', edit = true, submit = true, dirty = true, role = ROLE.PROCESS, ready = true } = {}) {
  const state = { report: { realRcaReport: true, serverRcaReport: { status, can_edit: edit, can_submit: submit } }, dirty, blocked: false, saving: false, submitting: false, loading: false }
  const values = { computed, state, role: { value: role }, ROLE, session: () => ({ actor: role, ready, personId: 7 }), canEditRcaReport, canSubmitRcaReport }
  values.editable = binding('editable', values); values.submittable = binding('submittable', values)
  return Object.fromEntries(['저장', '품질 담당자에게 보내기'].map(label => [label, action(label, values)]))
}
it.each([[false, false], [true, false], [false, true], [true, true]])('종결 RCA는 서버 편집=%s·발송=%s여도 두 업무 버튼을 렌더링하지 않는다', (edit, submit) => {
  const result = page({ status: '완료', edit, submit })
  expect(result['저장'].visible).toBe(false); expect(result['품질 담당자에게 보내기'].visible).toBe(false)
})
it('작성 중 공정 RCA의 허용된 저장·발송은 계속 표시하고 활성화한다', () => {
  expect(page()).toEqual({ '저장': { visible: true, disabled: false }, '품질 담당자에게 보내기': { visible: true, disabled: false } })
})
it('작성 중에도 미변경 저장과 발송 권한 부족은 기존 비활성 정책을 유지한다', () => {
  expect(page({ dirty: false, submit: false })).toEqual({ '저장': { visible: true, disabled: true }, '품질 담당자에게 보내기': { visible: true, disabled: true } })
})
it('품질 담당자에게 공정 저장·발송 버튼을 노출하지 않는다', () => {
  const result = page({ role: ROLE.QUALITY }); expect(result['저장'].visible).toBe(false); expect(result['품질 담당자에게 보내기'].visible).toBe(false)
})
it('RCA 검토가 끝나 완료보고서 작성 중이면 공정 저장·발송 버튼을 숨기고 비활성 상태를 유지한다', () => {
  const result = page({ status: '완료보고서 작성 중', edit: false, submit: false })
  expect(result).toEqual({ '저장': { visible: false, disabled: true }, '품질 담당자에게 보내기': { visible: false, disabled: true } })
})
