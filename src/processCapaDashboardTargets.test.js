import { expect, it } from 'vitest'
import { processCapaDashboardTargets } from './processCapaDashboardTargets'
import { yieldCapaTarget } from './yieldDocumentTargets'
import { planData } from '../tools/fixtures/capaPlanWrite'
import { INCIDENT_STATUS } from './incidentQuery'
it.each(['/monitoring','/monitoring/history'])('%s 실제 공정 목적지·문서 존재·권한을 보존한다', path => {
  const report = planData(), user = { personId: 7, role: 'process' }, route = { path, query: { code: '0013', batch: '851' } }
  report.status = INCIDENT_STATUS.CLOSED
  report.documents = [{ kind: 'completion', available: true, document_no: 'CR-29' }]
  const card = { code: '0013', no: '851', capa: report }, to = yieldCapaTarget(card, route, user)
  const targets = processCapaDashboardTargets(report, to, user, route)
  expect(targets.report).toBe(to); expect(targets.evaluation.path).toBe('/reports/incidents/29/evaluation'); expect(targets.completion.query.docNo).toBe('CR-29')
  expect(targets.completion.state.processCapaOrigin.returnTo).toEqual({ path, query: route.query })
  report.documents = []; expect(processCapaDashboardTargets(report, to, user, route).completion).toBeNull()
  expect(processCapaDashboardTargets(report, to, { ...user, personId: 8 }, route)).toEqual({})
})
