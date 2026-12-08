import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import { ROLE, role } from './role'
import { QA_REVIEW, reviewKey } from './reviews'
import { REVISION_AGENT, revisionIdentity, revisionFieldKey } from './rcaRevision'
import { selectProcessAlarm, alarmTarget } from './alarm'
import { editReportRow } from './reportReview'
import { reportListChanges } from './reportListChanges'
import { processReportGroups, processReportListRows } from './processReportList'
import { qaNoticeKey } from './qaNotices'

let values, storage
beforeEach(() => {
  values = new Map()
  storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) }
  vi.stubGlobal('sessionStorage', storage)
  role.value = ROLE.PROCESS
})
afterEach(() => vi.unstubAllGlobals())
it('QA 보완 요청부터 공정 알림·저장·재제출·새 QA 검토까지 같은 사건과 본문을 보존한다', async () => {
  const { api } = await import('./api')
  const request = (await api.qaSubmissions())[0], identity = revisionIdentity(request)
  role.value = ROLE.QUALITY
  await expect(api.decideQaReview(identity, '  ', QA_REVIEW.CHANGES)).rejects.toThrow('사유')
  await api.decideQaReview(identity, '기존 기록의 검증 근거를 정리해 주세요', QA_REVIEW.CHANGES)
  const original = await api.qaSubmission(identity)
  role.value = ROLE.PROCESS
  let notices = (await api.notifications()).filter(n => n.revision)
  expect(notices).toHaveLength(1)
  expect(notices[0].identity).toEqual(identity)
  const target = notices[0].to
  await api.readRcaRevisionNotice(identity)
  notices = await api.rcaRevisionNotices()
  expect(notices[0].unread).toBe(false)
  expect((await api.qaSubmission(identity)).review.status).toBe(QA_REVIEW.CHANGES)
  const listBefore = await api.reportList(), context = { search: String(identity.batch), sort: 'batch', direction: 'asc' }
  const listDocument = processReportListRows(processReportGroups(listBefore.rows), context).flatMap(r => r.documents).find(d => d.id === identity.docNo)
  expect(listDocument.action.to).toMatchObject({ path: target.path, query: target.query })
  expect(listDocument.status).toBe('작성 중')
  const envelope = await api.processRcaReport(identity.batch, target.query)
  expect(envelope.revision.source.report).toEqual(original.report)
  expect(envelope.locked).toBe(false)
  const generated = await api.runRcaRevision(identity)
  expect(generated.agent.status).toBe(REVISION_AGENT.SUCCEEDED)
  expect((await api.runRcaRevision(identity)).agent.attempt).toBe(1)
  const form = structuredClone(generated.report), row = form.sections[2].rows.find(r => r.fieldId === 'rca.records')
  editReportRow(row, '공정 엔지니어가 확인한 기존 기록의 검증 근거', true)
  const touched = [revisionFieldKey(3, row.k)]
  const beforeSave = reportListChanges.version.value
  const saved = await api.saveRcaRevision(identity, form, generated.version, touched)
  expect(reportListChanges.version.value).toBe(beforeSave + 1)
  const restored = await api.processRcaReport(identity.batch, target.query)
  expect(restored.report).toEqual(saved.report)
  expect((await api.qaSubmission(identity)).report).toEqual(original.report)
  role.value = ROLE.QUALITY
  await expect(api.saveRcaRevision(identity, form, saved.version, touched)).rejects.toThrow('공정 엔지니어')
  role.value = ROLE.PROCESS
  const beforeSubmit = reportListChanges.version.value
  const sent = await api.resubmitRcaRevision(identity, saved.report, saved.version, [])
  expect(reportListChanges.version.value).toBe(beforeSubmit + 1)
  const qaGroup = (await api.qaReports()).find(group => group.identity.submission === sent.id)
  expect(qaGroup).toMatchObject({ status: '재검토 중', rcaPending: true })
  expect(qaGroup.documents.find(doc => doc.kind === 'rca').status).toBe('재검토 중')
  const submittedText = sent.report.sections[2].rows.find(r => r.k === row.k).v
  row.v = '제출 후 수정'
  expect(submittedText).toBe('공정 엔지니어가 확인한 기존 기록의 검증 근거')
  expect(sent.parentSubmission).toBe(request.id)
  expect(sent.version).toBe(2)
  const latest = (await api.qaSubmissions())[0]
  expect(latest.id).toBe(sent.id)
  expect(latest.report).toEqual(sent.report)
  expect(latest.analysis).toEqual(original.analysis)
  expect(latest.review.status).toBe(QA_REVIEW.PENDING)
  expect(await api.qaSubmission(identity)).toEqual(original)
  expect((await api.processRcaReport(identity.batch, target.query)).locked).toBe(true)
  await expect(api.saveRcaRevision(identity, saved.report, saved.version)).rejects.toThrow('최신 제출본')
  const qaNotices = await api.qaNotifications()
  expect(qaNotices.find(n => n.identity.submission === sent.id).id).toBe(qaNoticeKey(revisionIdentity(sent)))
  expect(qaNotices.find(n => n.identity.submission === sent.id).unread).toBe(true)
  expect((await api.reportList()).rows.find(r => r.id === sent.report.docNo).status).toBe('재검토 중')
  expect((await api.batchCase(identity.batch)).rcaWorkflow.status).toBe('재검토 중')
  role.value = ROLE.QUALITY
  await api.decideQaReview(revisionIdentity(sent), '새 제출본의 추가 보완 의견', QA_REVIEW.CHANGES)
  expect((await api.qaSubmission(identity)).review.comment).toBe(original.review.comment)
  role.value = ROLE.PROCESS
  const next = await api.processRcaReport(identity.batch)
  expect(reviewKey(next.revision.identity)).not.toBe(reviewKey(identity))
  expect(next.revision.agent.status).toBe(REVISION_AGENT.IDLE)
  expect(next.revision.source.report).toEqual(sent.report)
  const finalSubmission = await api.resubmitRcaRevision(next.revision.identity, next.report, next.revision.version)
  role.value = ROLE.QUALITY
  expect((await api.decideQaReview(revisionIdentity(finalSubmission), '', QA_REVIEW.APPROVED)).status).toBe(QA_REVIEW.APPROVED)
  const capa = await api.qaCapa(revisionIdentity(finalSubmission))
  expect(capa.identity.submission).toBe(finalSubmission.id)
  expect(capa.source.report).toEqual(finalSubmission.report)
  expect((await api.qaSubmission(identity)).report).toEqual(original.report)
}, 30000)
it('같은 origin의 QA 로그아웃·공정 로그인 후 승인된 사건의 전면 보완 알림과 수정 초안을 연결한다', async () => {
  const { api } = await import('./api')
  role.login(ROLE.QUALITY)
  const request = (await api.qaSubmissions())[0], identity = revisionIdentity(request)
  await api.decideQaReview(identity, '전면 알림에서 연결할 검토 의견', QA_REVIEW.CHANGES)
  const savedReview = values.get('yield-qa-reviews')
  role.clear(); role.login(ROLE.PROCESS)
  expect(values.get('yield-qa-reviews')).toBe(savedReview)
  const notices = await api.notifications(), front = selectProcessAlarm(notices, true, new Set())
  expect(front).toMatchObject({ revision: true, title: 'RCA 보고서 보완 요청', frontClosed: false, unread: true })
  expect(front.identity).toEqual(identity)
  expect(front.time).not.toBe('')
  const target = alarmTarget(front, false, {}, {})
  const draft = await api.processRcaReport(identity.batch, target.query)
  expect(draft.locked).toBe(false)
  expect(draft.revision.identity).toEqual(identity)
  expect(draft.revision.source.review.comment).toBe(front.text)
  expect((await api.processRcaReport(identity.batch)).revision.identity).toEqual(identity)
  await api.closeRcaRevisionNotice(identity)
  const afterClose = await api.notifications()
  expect(selectProcessAlarm(afterClose, true, new Set())).toBeNull()
  expect(afterClose.find(n => n.id === front.id)).toMatchObject({ frontClosed: true, unread: true, to: target })
}, 15000)
it('실서버 미지원 기능은 mock 성공으로 대체하지 않는다', async () => {
  vi.resetModules()
  vi.stubEnv('VITE_API_REAL', 'rcaReport,decideQaReview')
  try {
    const { api } = await import('./api')
    const identity = { code: 13, batch: 851, docNo: 'RCA-2021-0122-851', submission: 'missing' }
    await expect(api.processRcaReport(851, { revision: 'missing' })).rejects.toThrow('실제 서버 연결')
    await expect(api.runRcaRevision(identity)).rejects.toThrow('실제 서버 연결')
    await expect(api.resubmitRcaRevision(identity, {}, 0)).rejects.toThrow('실제 서버 연결')
    expect(values.size).toBe(0)
  } finally { vi.unstubAllEnvs(); vi.resetModules() }
})

it('실제 인증의 보완 초안·의견·알림 확인은 사용자별로 격리하고 기존 mock 저장본을 보존한다', async () => {
  vi.stubEnv('VITE_AUTH_MODE', 'real'); vi.resetModules()
  values.set('yield-auth-business-owner', '7')
  values.set('yield-rca-revisions', '기존 mock 초안')
  try {
    const first = await import('./api'), firstRole = (await import('./role')).role
    firstRole.login(ROLE.QUALITY)
    const request = (await first.api.qaSubmissions())[0], identity = revisionIdentity(request)
    await first.api.decideQaReview(identity, '사용자 7의 검토 의견', QA_REVIEW.CHANGES)
    firstRole.login(ROLE.PROCESS)
    const draft = await first.api.processRcaReport(identity.batch)
    await first.api.readRcaRevisionNotice(identity)
    await first.api.closeRcaRevisionNotice(identity)
    for (const key of ['yield-qa-reviews', 'yield-rca-revisions', 'yield-rca-revision-notices', 'yield-rca-revision-front-closed']) {
      expect(values.has(`yield-user:7:${key}`)).toBe(true)
    }
    values.set('yield-auth-business-owner', '8'); vi.resetModules()
    const next = await import('./api')
    ;(await import('./role')).role.login(ROLE.PROCESS)
    expect((await next.api.notifications()).filter(n => n.revision)).toEqual([])
    expect((await next.api.processRcaReport(identity.batch)).revision).toBeNull()
    await first.api.saveRcaRevision(identity, draft.report, draft.revision.version)
    expect(values.has('yield-user:8:yield-rca-revisions')).toBe(false)
    expect(values.get('yield-rca-revisions')).toBe('기존 mock 초안')
    expect(values.get('yield-user:7:yield-qa-reviews')).toContain('사용자 7의 검토 의견')
  } finally { vi.unstubAllEnvs(); vi.resetModules() }
}, 15000)
