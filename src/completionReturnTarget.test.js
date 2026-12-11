import { expect, it } from 'vitest'
import { completionReturnTarget } from './completionReturnTarget'

const user = { personId: 8, role: 'quality' }
const report = { incident_id: 9, report: { code: '13', batch: '851' } }
it.each(['/qa/monitoring', '/qa/monitoring/history'])('작성 완료 후 %s의 해당 배치 일탈 완료 영역에 복귀한다', path => {
  const to = completionReturnTarget({ to: { path, query: { span: '0', code: '13', batch: '851' } } }, report, user)
  expect(to.path).toBe(path)
  expect(to.query.span).toBe('0')
  expect(to.state.qaServerWorkflowFocus).toEqual({ personId: 8, role: 'quality', incidentId: 9, code: '13', batch: '851', stage: 'complete' })
})
it('목록 복귀와 조회·권한 실패 분기는 바꾸지 않는다', () => {
  const to = { path: '/qa/reports', query: { offset: '50' } }
  expect(completionReturnTarget({ to }, report, user)).toBe(to)
  const dashboard = { path: '/qa/monitoring', query: {} }
  expect(completionReturnTarget({ to: dashboard }, null, user)).toBe(dashboard)
  expect(completionReturnTarget({ to: dashboard }, report, { ...user, role: 'process' })).toBe(dashboard)
})
