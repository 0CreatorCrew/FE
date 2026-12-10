import { expect, it, vi } from 'vitest'
import { loadYieldCapa, yieldCapaGroups } from './yieldCapaCard'
import { yieldCapaTarget, yieldWorkflowFocusMatches } from './yieldDocumentTargets'
const card = () => ({ code: '13', no: '851', incident: { incident_id: 3, status: 'CAPA 진행 중' }, workflow: { stages: [{ id: 'capa', state: 'current' }] }, glance: { y: 94.002, limit: 95 } })
const report = () => ({ incident_id: 3, capa_id: 2, capa_no: 'CAPA-851', status: 'CAPA 진행 중', report: { code: '13', batch: '851' } })
it('현재 카드의 사건으로 전용 CAPA GET을 호출하고 수율·선택 정보를 보존한다', async () => {
  const c = card(), api = { capaReport: vi.fn().mockResolvedValue(report()) }, signal = new AbortController().signal
  const joined = await loadYieldCapa(api, c, signal, true)
  expect(api.capaReport).toHaveBeenCalledWith(3, { signal }); expect(joined.capa.capa_id).toBe(2); expect(joined.glance).toBe(c.glance)
})
it.each([{ incident_id: 851 }, { report: { code: '17', batch: '717' } }, { status: '완료' }])('사건·제품·배치·상태가 다른 CAPA %j를 섞지 않는다', async wrong => {
  const c = await loadYieldCapa({ capaReport: async () => ({ ...report(), ...wrong }) }, card(), undefined, true)
  expect(c.capa).toBeNull(); expect(c.capaError.message).toContain('일치하지')
})
it('미지원 모드·이전 단계에는 mock 대체나 불필요한 업무 GET이 없다', async () => {
  const api = { capaReport: vi.fn() }; await loadYieldCapa(api, card(), undefined, false)
  const c = { ...card(), workflow: null }; expect(await loadYieldCapa(api, c, undefined, true)).toBe(c)
  expect(api.capaReport).not.toHaveBeenCalled()
})
it('CAPA 오류는 부분 실패로 보이고 취소·인증 오류는 상위 요청으로 전달한다', async () => {
  const api = { capaReport: vi.fn().mockRejectedValue({ status: 404 }) }
  expect((await loadYieldCapa(api, card(), undefined, true)).capaError.status).toBe(404)
  api.capaReport.mockRejectedValue({ status: 401 }); await expect(loadYieldCapa(api, card(), undefined, true)).rejects.toMatchObject({ status: 401 })
  const controller = new AbortController(); api.capaReport.mockImplementation(async () => { controller.abort(); return report() })
  await expect(loadYieldCapa(api, card(), controller.signal, true)).rejects.toMatchObject({ name: 'AbortError' })
})
it.each([['process', false, '/reports/incidents/3/capa'], ['quality', true, '/qa/capa/incidents/3/report']])('역할 %s 문서 연결은 실제 사건 ID와 복귀 query를 보존한다', (role, quality, path) => {
  const c = { ...card(), capa: report() }, route = { path: quality ? '/qa/monitoring/history' : '/monitoring', query: { code: '13', batch: '851', span: '0', cause: 'R1', analysis: '1' } }
  const target = yieldCapaTarget(c, route, { personId: 7, role }, quality)
  expect(target.path).toBe(path)
  const origin = quality ? target.state.qaReportOrigin : target.state.processCapaOrigin.returnTo
  expect(origin.query).toEqual(route.query); expect(origin.query).not.toBe(route.query)
  expect(yieldCapaTarget(c, route, { personId: 7, role: quality ? 'process' : 'quality' }, quality)).toBeNull()
})

it('실제 원인·조치 ID만 기존 요약 카드에 묶으며 다른 원인의 조치를 섞지 않는다', () => {
  const data = { sections: { plan: { root_causes: [{ label: 'R2', cause_desc: '서버 원인' }], actions: [
    { cause_label: 'R2', action_type: '시정조치', action_id: 'CA-R2-01', action_desc: '서버 CA' },
    { cause_label: 'R2', action_type: '예방조치', action_id: 'PA-R2-01', action_desc: '서버 PA' },
    { cause_label: 'R1', action_type: '시정조치', action_id: 'CA-R1-01', action_desc: '다른 원인' },
  ] } } }
  const [cause] = yieldCapaGroups(data)
  expect(cause.id).toBe('R2'); expect(cause.groups.flatMap(g => g.actions.map(a => a.key))).toEqual(['CA-R2-01', 'PA-R2-01'])
})

it('D CAPA 포커스는 로딩 중 보존하고 다른 계정·사건·배치에는 일반 스크롤을 막지 않는다', () => {
  const focus = { personId: 8, role: 'quality', incidentId: 3, code: '13', batch: '851', stage: 'capa' }, owner = { personId: 8, role: 'quality' }, selection = { code: '13', batch: '851' }
  expect(yieldWorkflowFocusMatches(focus, owner, selection, null)).toBe(true)
  expect(yieldWorkflowFocusMatches(focus, owner, selection, 3)).toBe(true)
  expect(yieldWorkflowFocusMatches(focus, owner, selection, 1)).toBe(false)
  expect(yieldWorkflowFocusMatches(focus, { ...owner, personId: 7 }, selection, 3)).toBe(false)
  expect(yieldWorkflowFocusMatches(focus, owner, { ...selection, batch: '717' }, 3)).toBe(false)
})

 it('보고서 생성 전 404는 작성 중에만 대기로 처리하고 다른 단계의 오류는 유지한다', async () => {
  const api = { capaReport: vi.fn().mockRejectedValue({ status: 404 }) }
  const writing = card()
  writing.incident.status = 'CAPA 보고서 작성 중'
  const pending = await loadYieldCapa(api, writing, undefined, true)
  expect(pending.capaPending).toBe(true)
  expect(pending.capaError).toBeNull()
  expect((await loadYieldCapa(api, card(), undefined, true)).capaError.status).toBe(404)
  api.capaReport.mockResolvedValue({ ...report(), status: writing.incident.status })
  const ready = await loadYieldCapa(api, writing, undefined, true)
  expect(ready.capa).not.toBeNull()
  expect(ready.capaPending).toBeUndefined()
})
