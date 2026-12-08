import { createRevisionStore, createRevisionRunner, revisionIdentity, revisionNotices, assertCurrentRevision, revisionStatus, REVISION_AGENT } from './rcaRevision'
import { RCA_REVISION_STATUS } from './status'
import { submissionKey } from './submissions'
import { ROLE, role } from './role'
import { newRequestId } from './http'
import { QA_REVIEW, reviewKey, reviewLabel } from './reviews'

const RECEIPTS = 'yield-rca-revision-notices'
const FRONT_CLOSED = 'yield-rca-revision-front-closed'
export function createRcaRevisionApi({ storage, requests, readReport, submissions, generate }) {
  const store = () => createRevisionStore(storage())
  const receipts = (key = RECEIPTS) => {
    const value = JSON.parse(storage().getItem(key) || '{}')
    if (!value || Array.isArray(value) || typeof value !== 'object' || !Object.values(value).every(v => v === true)) throw new Error('보완 알림 확인 기록을 읽지 못했습니다')
    return value
  }
  async function source(identity, current = false) {
    const history = await requests(true)
    const request = history.find(s => s.id === identity.submission && submissionKey(s.report) === submissionKey(identity))
    if (!request) throw new Error('보완 대상 제출본이 없습니다')
    if (current) {
      const latest = (await requests()).find(s => submissionKey(s.report) === submissionKey(identity))
      assertCurrentRevision(request, latest, role.value)
    }
    return request
  }
  const runner = createRevisionRunner({
    reserve: identity => store().reserve(identity), complete: (r, patches) => store().complete(r, patches), fail: (r, e) => store().fail(r, e),
  }, generate, identity => source(identity, true))
  return {
    async processRcaAccess(batch) {
      return (await requests()).some(s => String(s.report.batch) === String(batch) && (s.source === 'local-submission' || s.review.status === QA_REVIEW.CHANGES))
    },
    async processRcaReport(batch, query = {}) {
      const latest = (await requests()).find(s => String(s.report.batch) === String(batch))
      const explicit = typeof query.revision === 'string'
      if (explicit && (typeof query.code !== 'string' || typeof query.docNo !== 'string')) throw new Error('보완 요청의 제품과 문서 정보를 확인해 주세요')
      const request = explicit ? await source({ code: query.code, batch, docNo: query.docNo, submission: query.revision }) : latest
      if (request?.review.status !== QA_REVIEW.CHANGES) {
        if (explicit) throw new Error('이 제출본에는 보완 요청이 없습니다')
        return { report: await readReport(batch), revision: null, locked: latest?.source === 'local-submission', status: latest?.source === 'local-submission' ? reviewLabel(latest.review, !!latest.parentSubmission) : undefined }
      }
      const record = runner.receive(store().ensure(request))
      const locked = !latest || latest.id !== request.id || submissionKey(latest.report) !== submissionKey(request.report)
      const child = locked ? (await requests(true)).find(s => s.parentSubmission === request.id && submissionKey(s.report) === submissionKey(request.report)) : null
      return { report: child?.report ?? record.report, revision: record, locked }
    },
    async runRcaRevision(identity) {
      const request = await source(identity, true)
      runner.receive(store().ensure(request))
      return runner.run(identity)
    },
    async saveRcaRevision(identity, report, version, touched = []) {
      await source(identity, true)
      return store().save(identity, report, version, touched)
    },
    async resubmitRcaRevision(identity, report, version) {
      const request = await source(identity, true), current = store().get(identity)
      if (current?.agent.status === REVISION_AGENT.RUNNING) throw new Error('Agent 보완이 끝난 뒤에 보내 주세요')
      const body = store().prepare(identity, report, version)
      return submissions().resubmit(request, body, newRequestId())
    },
    async rcaRevisionNotices() { return revisionNotices(await requests(), receipts(), request => { const record = store().get(revisionIdentity(request)); return record ? revisionStatus(record) : RCA_REVISION_STATUS.NEEDED }, receipts(FRONT_CLOSED)) },
    async closeRcaRevisionNotice(identity) {
      if (role.value !== ROLE.PROCESS) throw new Error('공정 엔지니어 알림입니다')
      await source(identity)
      storage().setItem(FRONT_CLOSED, JSON.stringify({ ...receipts(FRONT_CLOSED), [reviewKey(identity)]: true }))
      return true
    },
    async readRcaRevisionNotice(identity) {
      if (role.value !== ROLE.PROCESS) throw new Error('공정 엔지니어 알림입니다')
      await source(identity)
      storage().setItem(RECEIPTS, JSON.stringify({ ...receipts(), [reviewKey(identity)]: true }))
      return true
    },
    resetRcaRevisions() { store().reset(); storage().removeItem(RECEIPTS); storage().removeItem(FRONT_CLOSED) },
  }
}
