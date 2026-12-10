import { expect, it } from 'vitest'
import { qaCapaDashboardIdentity, qaCapaDashboardPhase, readQaCapaDashboard, qaCapaDashboardTargets } from './qaCapaDashboard'
import { rawPlan, planData, approvedRaw } from '../tools/fixtures/capaPlanWrite'
import { capaIncidentBack } from './capaFinalReportNavigation'
const user = { personId: 8, role: 'quality' }, identity = { incidentId: 29, code: '0013', batch: '851' }
const card = (status = 'CAPA 보고서 작성 중', available = true) => ({ real: true, code: '0013', no: '851', incident: { incident_id: 29, status }, workflow: { incident_id: 29, batch_no: '851', status, documents: [{ kind: 'capa', document_no: 'CAPA-plan-fixture', available }] } })
it('실제 lifecycle과 동일 사건의 CAPA 원인·조치 ID·본문을 매핑한다', () => {
  const raw = rawPlan(), before = structuredClone(raw), server = planData(raw)
  const mapped = readQaCapaDashboard(server, identity)
  expect(mapped.causes.map(c => c.id)).toEqual(['R4', 'R7'])
  expect(mapped.causes[0].groups.flatMap(g => g.actions.map(a => a.id))).toEqual(['CA-R4-01', 'PA-R4-01'])
  expect(mapped.causes[1].groups[0].actions).toEqual([{ id: 'CA-R7-01', content: 'CA-R7-01 조치' }])
  expect(raw).toEqual(before)
})
it.each([null, { data: card(), loading: true }, { data: card(), error: new Error('실제 오류') }, { data: card(), current: false }, { data: { ...card(), no: '717' } }])('로딩/다른 배치/실패에서는 이전 본문을 받지 않는다: %j', state => {
  expect(qaCapaDashboardIdentity(state, { code: '0013', batch: '851' }, user)).toBeNull()
})
it('QA 역할·사건과 lifecycle의 일치를 확인하며 추정 ID를 만들지 않는다', () => {
  expect(qaCapaDashboardIdentity({ data: card() }, {}, user)).toMatchObject(identity)
  expect(qaCapaDashboardIdentity({ data: card() }, {}, { ...user, role: 'process' })).toBeNull()
  expect(qaCapaDashboardIdentity({ data: { ...card(), workflow: { incident_id: 30, batch_no: '851' } } }, {}, user)).toBeNull()
  expect(() => readQaCapaDashboard(planData(), { ...identity, incidentId: 1 })).toThrow('사건')
})
it('정상 선행·계획 작성·문서 미확인·생성 완료를 구분하고 실행 로그를 만들지 않는다', () => {
  expect(qaCapaDashboardPhase(card('RCA 보고서 검토 중', false))).toBe('waiting')
  expect(qaCapaDashboardPhase(card('CAPA 보고서 작성 중', false))).toBe('writing')
  expect(qaCapaDashboardPhase(card('CAPA 진행 중', false))).toBe('missing')
  expect(qaCapaDashboardPhase(card(), planData())).toBe('ready')
})
it('실제 문서 경로·계획/평가 단계를 분리하고 기존 C 복귀 검증을 통과한다', () => {
  const route = { path: '/qa/monitoring/history', query: { code: '0013', batch: '851', span: 'all', filter: ['a','b'], noChoice: undefined } }
  const plan = planData(), targets = qaCapaDashboardTargets(plan, identity, user, route)
  expect(targets.report.path).toBe('/qa/capa/incidents/29/report')
  expect(targets.evaluation).toBeNull(); expect(targets.completion).toBeNull()
  expect(capaIncidentBack(plan, {}, targets.report.state, user).to).toEqual({ path: route.path, query: { code: '0013', batch: '851', span: 'all', filter: ['a','b'] } })
  expect(capaIncidentBack(plan, {}, targets.report.state, { ...user, personId: 7 }).to.path).toBe('/qa/reports')
  const approved = planData(approvedRaw()); approved.documents = [{ kind: 'completion', available: true, document_no: 'CR-fixture' }]
  const next = qaCapaDashboardTargets(approved, identity, user, route)
  expect(next.evaluation.path).toBe('/qa/capa/incidents/29/evaluation')
  expect(next.completion).toMatchObject({ path: '/qa/capa/incidents/29/completion', query: { docNo: 'CR-fixture' } })
})
