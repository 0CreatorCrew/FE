import { afterEach, expect, it, vi } from 'vitest'
import { CAPA_REPORT_STORAGE_KEY } from './qaCapaReport'
import { COMPLETION_REPORT_STORAGE_KEY } from './qaCompletionReport'
import { REPORT_START_STORAGE_KEY } from './reportStarts'

const scoped = (owner, key) => `yield-user:${owner}:${key}`
const form = draft => ({ report: structuredClone(draft.report), revision: draft.revision })
let at
function setup() {
  vi.stubEnv('VITE_AUTH_MODE', 'real'); vi.stubEnv('VITE_API_REAL', '')
  at = 1000; vi.spyOn(Date, 'now').mockImplementation(() => at)
  const old = { kind: 'capa', key: 'unowned', documentId: 'unowned', docNo: null, sourceStamp: '0123456789abcdef', startedAt: 1 }
  const values = new Map([[REPORT_START_STORAGE_KEY, JSON.stringify({ [JSON.stringify(['capa', old.key])]: old })],
    [CAPA_REPORT_STORAGE_KEY, '소유자 없는 CAPA 본문'], [COMPLETION_REPORT_STORAGE_KEY, '소유자 없는 완료 본문']])
  vi.stubGlobal('sessionStorage', { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) })
  vi.stubGlobal('fetch', vi.fn(() => { throw new Error('업무 API는 mock이어야 합니다') }))
  return values
}
async function documentFor(values, owner) {
  values.set('yield-auth-business-owner', String(owner)); vi.resetModules()
  const [{ api }, { role }, { reportListChanges }, { capaIdentity }, { QA_REVIEW }, { qaReportListRows }] = await Promise.all([
    import('./api'), import('./role'), import('./reportListChanges'), import('./qaCapa'), import('./reviews'), import('./qaReportListPresentation'),
  ])
  role.login('quality')
  return { api, reportListChanges, capaIdentity, QA_REVIEW, qaReportListRows }
}
async function prepare(first, kind) {
  const { api } = first, request = (await api.qaSubmissions())[0], identity = first.capaIdentity(request)
  await api.decideQaReview(identity, 'RCA 승인 의견', first.QA_REVIEW.APPROVED)
  const running = await api.qaCapa(identity); at += 12001
  await api.approveQaCapa(identity, running.runId); at += 3000
  const record = await api.qaCapaResult(identity, running.runId), scope = [identity, record.runId, record.actionResult.id]
  const evaluation = await api.qaCapaEvaluation(...scope)
  const completed = await api.completeQaCapaEvaluation(...scope, { ...evaluation, decision: 'observe', opinion: '완료 평가 의견', opinionEdited: true })
  scope.push(completed.revision)
  if (kind === 'completion') {
    const capa = await api.completeQaCapaReport(...scope, form(await api.qaCapaReport(...scope)))
    scope.push(capa.revision)
  }
  return scope
}
async function listed(document, kind) {
  const groups = await document.api.qaReports()
  const target = groups.flatMap(group => group.documents).find(item => item.kind === kind && item.current)
  return document.qaReportListRows(groups, {}).flatMap(row => row.documents).find(item => item.id === target.id)
}
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.resetModules() })

it.each([
  ['capa', 'beginQaCapaReport', 'qaCapaReport', 'saveQaCapaReport', CAPA_REPORT_STORAGE_KEY],
  ['completion', 'beginQaCompletionReport', 'qaCompletionReport', 'saveQaCompletionReport', COMPLETION_REPORT_STORAGE_KEY],
])('%s 작성 시작·늦은 저장·목록 갱신과 재로그인 복원은 사용자 영역을 넘지 않는다', async (kind, begin, read, save, bodyKey) => {
  const values = setup(), originals = new Map(values), first = await documentFor(values, 7)
  const scope = await prepare(first, kind), draft = await first.api[read](...scope)
  // 같은 자료를 볼 수 있는 두 사용자를 독립된 메모리 fixture로 준비한다. 실제 저장본을 이전하는 코드는 아니다.
  for (const [key, value] of [...values]) if (key.startsWith('yield-user:7:')) values.set(key.replace('yield-user:7:', 'yield-user:8:'), value)
  expect(values.has(scoped(7, bodyKey))).toBe(false)
  const previous = first.reportListChanges.version.value
  let settled = false
  const lateStart = first.api[begin](...scope).then(value => { settled = true; return value })
  expect(settled).toBe(false)
  const second = await documentFor(values, 8)
  expect((await lateStart).created).toBe(true)
  expect(first.reportListChanges.version.value).toBe(previous + 1)
  expect(second.reportListChanges.version.value).toBe(0)
  expect(values.has(scoped(7, bodyKey))).toBe(false)
  expect(values.has(scoped(8, REPORT_START_STORAGE_KEY))).toBe(false)
  const records = Object.values(JSON.parse(values.get(scoped(7, REPORT_START_STORAGE_KEY))))
  expect(records).toHaveLength(1)
  expect(records[0]).toMatchObject({ kind, documentId: draft.report.id })
  expect(records[0]).not.toHaveProperty('report')
  expect(records[0]).not.toHaveProperty('source')
  expect((await listed(second, kind)).status).toBeNull()
  expect((await second.api[read](...scope)).revision).toBe(0)

  const restored = await documentFor(values, 7)
  expect((await listed(restored, kind)).status).toBe('작성 중')
  expect((await restored.api[read](...scope)).revision).toBe(0)
  const restoredVersion = restored.reportListChanges.version.value
  expect((await restored.api[begin](...scope)).created).toBe(false)
  expect(restored.reportListChanges.version.value).toBe(restoredVersion)

  const lateSave = restored.api[save](...scope, form(draft))
  const current = await documentFor(values, 8)
  expect((await lateSave).revision).toBe(1)
  expect(restored.reportListChanges.version.value).toBe(restoredVersion + 1)
  expect(current.reportListChanges.version.value).toBe(0)
  expect(values.has(scoped(8, bodyKey))).toBe(false)
  expect((await listed(current, kind)).status).toBeNull()
  expect((await current.api[read](...scope)).revision).toBe(0)
  expect((await current.api[begin](...scope)).created).toBe(true)
  expect(current.reportListChanges.version.value).toBe(1)
  expect(values.has(scoped(8, bodyKey))).toBe(false)

  const savedAgain = await documentFor(values, 7)
  expect((await savedAgain.api[read](...scope)).revision).toBe(1)
  expect((await listed(savedAgain, kind)).status).toBe('작성 중')
  for (const [key, value] of originals) expect(values.get(key)).toBe(value)
  expect(fetch).not.toHaveBeenCalled()
}, 20000)
