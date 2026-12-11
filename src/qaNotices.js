import { QA_REVIEW, reviewKey, reviewLabel } from './reviews'
import { submissionPath } from './submissions'
import { INCIDENT_KIND } from './status'
import { hasCapaResult, capaEvaluationPath } from './qaCapaResult'

export const QA_NOTICE_ACTION = { CLOSE: 'close-front', READ: 'read' }
export const QA_NOTICE_TITLE = 'RCA 보고서 검토 요청'
export const QA_NOTICE_TEXT = '공정 엔지니어가 제출한 RCA 보고서를 확인해 주세요.'
const KEY = 'yield-qa-notices'
export const qaNoticeKey = identity => identity.runId && identity.resultId
  ? JSON.stringify([...JSON.parse(reviewKey(identity)), 'capa-result', identity.runId, identity.resultId]) : reviewKey(identity)

export function createQaNoticeStore(storage) {
  function read() {
    const items = JSON.parse(storage.getItem(KEY) || '{}')
    if (
      !items ||
      Array.isArray(items) ||
      typeof items !== 'object' ||
      !Object.entries(items).every(([key, v]) => {
        const identity = JSON.parse(key)
        return (
          Array.isArray(identity) &&
          (identity.length === 4 || (identity.length === 7 && identity[4] === 'capa-result')) &&
          identity.every((part) => typeof part === 'string' && part) &&
          typeof v?.read === 'boolean' &&
          typeof v?.frontClosed === 'boolean'
        )
      })
    )
      throw new Error('알림 확인 기록을 읽지 못했습니다')
    return items
  }
  return {
    list: read,
    mark(identity, action) {
      if (!Object.values(QA_NOTICE_ACTION).includes(action)) throw new Error('알림 확인 동작을 확인해 주세요')
      const items = read(),
        key = qaNoticeKey(identity)
      const receipt = { read: items[key]?.read || action === QA_NOTICE_ACTION.READ, frontClosed: true }
      storage.setItem(KEY, JSON.stringify({ ...items, [key]: receipt }))
      return receipt
    },
    reset: () => storage.removeItem(KEY),
  }
}

export function capaResultNoticeItems(records, receipts, incidents = []) {
  return records.filter(hasCapaResult).map(record => {
    const result = record.actionResult
    const identity = { ...record.identity, runId: record.runId, resultId: result.id }
    const id = qaNoticeKey(identity), receipt = receipts[id]
    const incident = incidents.find(n => String(n.code) === String(identity.code) && String(n.batch) === String(identity.batch))
    return {
      id, identity, code: identity.code, batch: identity.batch, docNo: identity.docNo,
      kind: Object.values(INCIDENT_KIND).includes(incident?.kind) ? incident.kind : null,
      pending: true, frontPurpose: 'report',
      title: 'CAPA 조치 결과 도착',
      text: `Batch ${identity.batch}의 CAPA 조치 결과가 도착했습니다. 유효성 평가를 진행해 주세요.`,
      more: [`Code ${identity.code}, Batch ${identity.batch}`, identity.docNo],
      action: '유효성 평가', frontAction: '유효성 평가',
      to: capaEvaluationPath(identity, identity.runId),
      read: receipt?.read ?? false, frontClosed: receipt?.frontClosed ?? false, unread: !receipt?.read,
    }
  })
}

// 유효한 제출본 목록을 받은 뒤에만 호출한다. 초기 mock 우선순위는 기존 제출본 API가 정한다.
export function qaNoticeItems(requests, receipts, incidents = []) {
  return requests.map((s) => {
    const identity = { code: s.report.code, batch: s.report.batch, docNo: s.report.docNo, submission: s.id }
    const id = reviewKey(identity),
      receipt = receipts[id]
    const incident = incidents.find((n) => String(n.code) === String(identity.code) && String(n.batch) === String(identity.batch))
    const kind = Object.values(INCIDENT_KIND).includes(incident?.kind) ? incident.kind : null
    const pending = s.review.status === QA_REVIEW.PENDING
    return {
      id,
      identity,
      code: identity.code,
      batch: identity.batch,
      docNo: identity.docNo,
      kind,
      reviewStatus: s.review.status,
      frontPurpose: pending ? 'review' : 'report',
      title: s.parentSubmission ? 'RCA 보고서 재검토 요청' : QA_NOTICE_TITLE,
      text: QA_NOTICE_TEXT,
      more: [`Code ${identity.code}, Batch ${identity.batch}`, identity.docNo, reviewLabel(s.review, !!s.parentSubmission)],
      action: 'RCA 보고서 보기',
      to: submissionPath(s),
      read: receipt?.read ?? false,
      frontClosed: !pending || (receipt?.frontClosed ?? false),
      unread: pending && !receipt?.read,
    }
  })
}
