import { qaServerWorkflowTarget } from './qaServerWorkflowNavigation'
import { serverRcaReportBack } from './rcaReportNavigation'

// UI 성공 경로만 연결한다. 미확정 요청·추가 입력·다른 계정/화면에는 이동을 적용하지 않는다.
export function createRcaReportWorkflow({ state, actions, session, route, history, context, navigate }) {
  const pending = new Map()
  const current = before => before === context() && session().ready
  function run(operation) {
    if (pending.has(operation)) return pending.get(operation)
    const before = context()
    const task = perform(operation, before)
    pending.set(operation, task)
    task.finally(() => { if (pending.get(operation) === task) pending.delete(operation) }).catch(() => {})
    return task
  }
  async function perform(operation, before) {
    const result = await actions[operation]()
    if (!result || !current(before)) return null
    if (operation !== 'approve') await actions.reload()
    if (!current(before) || state.error || state.uncertain || state.dirty || !state.report) return null
    if (operation === 'save') return state.report
    const back = serverRcaReportBack(state.report, route, history(), session().personId)
    const target = operation === 'submit' ? {
      path: ['/monitoring', '/monitoring/history'].includes(back.to.path) ? back.to.path : '/monitoring',
      query: { ...(['/monitoring', '/monitoring/history'].includes(back.to.path) ? back.to.query : {}), code: state.report.code, batch: state.report.batch },
      state: { processRcaFocus: { code: state.report.code, batch: state.report.batch, docNo: state.report.docNo } },
    } : state.approvalReceipt
      ? qaServerWorkflowTarget({ incidentId: state.report.incidentId, code: state.report.code, batch: state.report.batch },
        { personId: session().personId, role: session().actor }, back.to, 'capa') : null
    if (target && actions.leave()) {
      try { const failure = await navigate(target); if (failure && current(before)) state.error = '화면을 이동하지 못했습니다.' }
      catch { if (current(before)) state.error = '화면을 이동하지 못했습니다.' }
    }
    return current(before) ? result : null
  }
  return { save: () => run('save'), submit: () => run('submit'), approve: () => run('approve') }
}
