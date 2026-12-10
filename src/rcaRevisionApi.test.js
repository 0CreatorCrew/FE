import { beforeEach, expect, it, vi } from 'vitest'
import { mockRcaRevision } from './data/rcaRevision'
import { createRcaRevisionApi } from './rcaRevisionApi'
import { qaSubmissions } from './data/qaSubmissions'
import { createSubmissionStore } from './submissions'
import { createRevisionStore, revisionIdentity, REVISION_AGENT } from './rcaRevision'
import { QA_REVIEW } from './reviews'
import { ROLE, role } from './role'
import { editReportRow } from './reportReview'

let values, storage, submissions, revisions, request, identity, port, delay, deny
beforeEach(() => {
  role.value = ROLE.PROCESS
  values = new Map(); deny = ''
  storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => { if (deny === key) throw new Error('저장 실패'); values.set(key, value) }, removeItem: key => values.delete(key) }
  submissions = createSubmissionStore(storage); revisions = createRevisionStore(storage)
  request = { ...structuredClone(qaSubmissions[0]), review: { status: QA_REVIEW.CHANGES, comment: '근거를 정리해 주세요' } }
  identity = revisionIdentity(request)
  delay = vi.fn().mockResolvedValue(undefined)
  port = createRcaRevisionApi({ storage: () => storage, submissions: () => submissions, readReport: () => request.report, generate: async (source, report) => { await delay(); return mockRcaRevision(source, report) },
    requests: async (history) => submissions.list().length ? [...submissions.list().map(s => ({ ...s, review: { status: QA_REVIEW.PENDING, comment: '' } })), ...(history ? submissions.history() : [])] : [request] })
})
it('저장·재제출 실패는 입력과 초안 버전을 유지해 같은 내용으로 재시도한다', async () => {
  const opened = await port.processRcaReport(851), form = structuredClone(opened.report)
  const row = form.sections[2].rows.find(r => r.fieldId === 'rca.records')
  editReportRow(row, '재제출 버튼을 누른 본문', true)
  const before = new Map(values)
  deny = 'yield-rca-submissions'
  await expect(port.resubmitRcaRevision(identity, form, opened.revision.version)).rejects.toThrow('저장 실패')
  expect(values).toEqual(before)
  expect(row.v).toBe('재제출 버튼을 누른 본문')
  deny = ''
  const sent = await port.resubmitRcaRevision(identity, form, opened.revision.version)
  const restored = await port.processRcaReport(851, { code: '13', docNo: identity.docNo, revision: identity.submission })
  expect(restored.locked).toBe(true)
  expect(restored.report).toEqual(sent.report)
  expect(submissions.get(identity).report).toEqual(request.report)
  expect((await port.processRcaReport(851)).locked).toBe(true)
})
it('API 실패를 성공으로 바꾸지 않으며 재진입은 실패한 Agent를 자동 재실행하지 않는다', async () => {
  await port.processRcaReport(851)
  delay.mockRejectedValueOnce(new Error('Agent 응답 실패'))
  const failed = await port.runRcaRevision(identity)
  expect(failed.agent.status).toBe(REVISION_AGENT.FAILED)
  expect((await port.processRcaReport(851)).revision.agent.status).toBe(REVISION_AGENT.FAILED)
  expect(delay).toHaveBeenCalledTimes(1)
  const done = await port.runRcaRevision(identity)
  expect(done.agent.status).toBe(REVISION_AGENT.SUCCEEDED)
  expect(done.agent.attempt).toBe(2)
  expect(submissions.list()).toEqual([])
})
it('다른 사건·역할·승인본은 수정하거나 새 보완 실행으로 만들지 않는다', async () => {
  await expect(port.processRcaReport(851, { code: '23', docNo: identity.docNo, revision: identity.submission })).rejects.toThrow('제출본')
  await expect(port.processRcaReport(851, { revision: identity.submission })).rejects.toThrow('제품과 문서')
  role.value = ROLE.QUALITY
  await expect(port.runRcaRevision(identity)).rejects.toThrow('공정 엔지니어')
  expect(revisions.get(identity)).toBeNull()
  request.review.status = QA_REVIEW.APPROVED
  role.value = ROLE.PROCESS
  await expect(port.runRcaRevision(identity)).rejects.toThrow('보완 요청')
  expect((await port.processRcaReport(851)).revision).toBeNull()
  expect(values.size).toBe(0)
})

it('팝업 닫음과 읽음을 별도로 보존하고 다음 제출본의 보완 요청은 새로 알린다', async () => {
  const first = (await port.rcaRevisionNotices())[0]
  expect(first).toMatchObject({ frontClosed: false, unread: true })
  await port.closeRcaRevisionNotice(identity)
  expect((await port.rcaRevisionNotices())[0]).toMatchObject({ frontClosed: true, unread: true, read: false })
  expect(request.review.status).toBe(QA_REVIEW.CHANGES)
  expect(revisions.get(identity)).toBeNull()
  request.id = 'second-submission'
  const second = (await port.rcaRevisionNotices())[0]
  expect(second.id).not.toBe(first.id)
  expect(second).toMatchObject({ frontClosed: false, unread: true })
  await port.readRcaRevisionNotice(second.identity)
  expect((await port.rcaRevisionNotices())[0]).toMatchObject({ frontClosed: true, read: true, unread: false })
})
