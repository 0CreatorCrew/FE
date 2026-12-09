import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { editReportRow } from './reportReview'
import { createReportDraftSourceStore } from './reportDraftSource'
import { incidentReport } from './data/reports'
import { INCIDENT_STORAGE_KEY } from './incidentReport'
import { ROLE, ROLE_STORAGE_KEY } from './role'

let values, storage
const target = report => report.sections.find(s => s.no === 4).rows.find(r => r.k === '초기 원인 추정 및 공정 영향')
const edit = (report, value) => editReportRow(target(report), value, true)
beforeEach(() => {
  vi.resetModules()
  values = new Map([[ROLE_STORAGE_KEY, ROLE.PROCESS], ['unrelated-user-key', '보존']])
  storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) }
  vi.stubGlobal('sessionStorage', storage)
})
afterEach(() => vi.unstubAllGlobals())

it('실제 API의 목차 4 저장·재조회·대시보드 승인·재진입이 같은 본문과 승인 상태를 사용한다', async () => {
  const { api } = await import('./api'), { flow } = await import('./flow')
  const report = await api.incidentReport(851), original = JSON.stringify(report.sections)
  edit(report, '보존할 제품 품질 영향 의견')
  const saved = await api.saveIncidentReport(report)
  expect(saved.incidentApproved).toBe(false)
  expect(flow.confirmed).toBe(false)
  const reopened = await api.incidentReport(851)
  expect(target(reopened).v).toBe('보존할 제품 품질 영향 의견')
  const approved = await api.approveIncidentReport(reopened)
  expect(approved.incidentApproved).toBe(true)
  expect(flow.confirmed).toBe(true)
  expect(target(approved).v).toBe(target(saved).v)
  expect(JSON.stringify(approved.sections)).not.toBe(original)
  const before = new Map(values)
  vi.resetModules()
  const reloadedApi = (await import('./api')).api
  const reloaded = await reloadedApi.incidentReport(851)
  expect(reloaded).toEqual(approved)
  expect(values).toEqual(before)
  edit(reloaded, '승인 후 변조')
  await expect(reloadedApi.saveIncidentReport(reloaded)).rejects.toThrow('읽기 전용')
  expect(values.get('unrelated-user-key')).toBe('보존')
}, 15000)
it('API는 잠긴 행·다른 사건·구성 변조와 오래된 저장·중복 승인을 거부한다', async () => {
  const { api } = await import('./api')
  const report = await api.incidentReport(851), before = new Map(values)
  const forged = structuredClone(report); forged.sections[0].rows[0].v += ' 변경'
  await expect(api.saveIncidentReport(forged)).rejects.toThrow('잠긴')
  const wrongCase = structuredClone(report); wrongCase.code = 17
  await expect(api.approveIncidentReport(wrongCase)).rejects.toThrow('잠긴')
  expect(values).toEqual(before)
  await expect(api.rememberReportSource(forged)).rejects.toThrow('전용 저장')
  const approved = await api.approveIncidentReport(report)
  await expect(api.saveIncidentReport(report)).rejects.toThrow('버전')
  await expect(api.approveIncidentReport(approved)).rejects.toThrow('읽기 전용')
}, 15000)
it('승인 저장 실패 시 승인 완료와 공통 흐름을 바꾸지 않고 수정 사본으로 재시도한다', async () => {
  const { api } = await import('./api'), { flow } = await import('./flow')
  const report = await api.incidentReport(851); edit(report, '실패해도 보존할 입력')
  const saved = await api.saveIncidentReport(report), before = new Map(values)
  storage.setItem = () => { throw new Error('탭 저장 실패') }
  await expect(api.approveIncidentReport(saved)).rejects.toThrow('탭 저장 실패')
  expect(flow.confirmed).toBe(false)
  expect(values).toEqual(before)
  expect((await api.incidentReport(851)).incidentApproved).toBe(false)
  expect(target(saved).v).toBe('실패해도 보존할 입력')
  storage.setItem = (key, value) => values.set(key, value)
  expect((await api.approveIncidentReport(saved)).incidentApproved).toBe(true)
}, 15000)
it('품질 담당자는 승인 전후 직접 저장과 승인 API를 실행할 수 없다', async () => {
  values.set(ROLE_STORAGE_KEY, ROLE.QUALITY)
  const { api } = await import('./api')
  const report = await api.incidentReport(851); edit(report, 'QA 변조')
  await expect(api.saveIncidentReport(report)).rejects.toThrow('권한')
  await expect(api.approveIncidentReport(report)).rejects.toThrow('권한')
  expect(values.has(INCIDENT_STORAGE_KEY)).toBe(false)
}, 10000)
it('현재 PDF와 다른 기존 승인 원문은 재조회와 승인 시도에서도 재생성하거나 덮어쓰지 않는다', async () => {
  const source = structuredClone(incidentReport[851]); target(source).v = '과거 승인 당시 원문'
  createReportDraftSourceStore(storage).remember(source)
  values.set('yield-rca-flow', JSON.stringify({ confirmed: true }))
  const before = new Map(values), { api } = await import('./api')
  const result = await api.incidentReport(851)
  expect(result.sections).toEqual(source.sections)
  expect(result.docNo).toBe(source.docNo)
  expect(result.incidentApproved).toBe(true)
  await expect(api.approveIncidentReport(result)).rejects.toThrow('읽기 전용')
  expect(values).toEqual(before)
}, 10000)
it('기존 탭 초안은 목차 4만 이어받고 잠긴 항목의 과거 임의 변경을 새 보고서에 적용하지 않는다', async () => {
  const original = incidentReport[851]
  values.set('yield-rca-drafts', JSON.stringify({ [original.docNo + '|초기 원인 추정 및 공정 영향']: '이전 작업 중인 영향 의견', [original.docNo + '|보고자']: '잠긴 보고자 변조' }))
  const before = new Map(values), { api } = await import('./api'), report = await api.incidentReport(851)
  expect(target(report).v).toBe('이전 작업 중인 영향 의견')
  expect(report.sections[0].rows.find(r => r.k === '보고자').v).not.toBe('잠긴 보고자 변조')
  expect(values).toEqual(before)
}, 10000)
it('승인한 목차 4 본문은 이후 RCA 제출 사본에도 그대로 포함된다', async () => {
  const { api } = await import('./api'), { flow } = await import('./flow')
  const incident = await api.incidentReport(851); edit(incident, '승인 사본의 제품 품질 영향')
  await api.approveIncidentReport(incident)
  flow.analysed = true
  const rca = await api.rcaReport(851), submitted = await api.submitRcaReport(rca)
  expect(target(submitted.incident).v).toBe('승인 사본의 제품 품질 영향')
  expect(target(await api.incidentReport(851)).v).toBe(target(submitted.incident).v)
}, 15000)
it('real 저장·승인은 mock 원본을 거부하고 mock 승인 상태를 바꾸지 않는다', async () => {
  vi.stubEnv('VITE_API_REAL', 'saveIncidentReport,approveIncidentReport')
  try {
    const { api } = await import('./api'), { flow } = await import('./flow')
    await expect(api.saveIncidentReport(incidentReport[851])).rejects.toThrow('실제 서버 조회 원본')
    await expect(api.approveIncidentReport(incidentReport[851])).rejects.toThrow('최초 발생보고서 승인 권한')
    expect(flow.confirmed).toBe(false)
  } finally { vi.unstubAllEnvs() }
})

it('공통 흐름 키가 남지 않아도 대시보드의 사건별 승인 표시는 승인 사본에서 복원한다', async () => {
  const { api } = await import('./api')
  await api.approveIncidentReport(await api.incidentReport(851))
  values.delete('yield-rca-flow')
  vi.resetModules()
  const reloaded = (await import('./api')).api, { incidentIsApproved } = await import('./incidentReport')
  const batch = await reloaded.batchCase(851)
  expect(incidentIsApproved(batch.incidentIdentity)).toBe(true)
  expect((await reloaded.incidentReport(851)).incidentApproved).toBe(true)
}, 10000)
