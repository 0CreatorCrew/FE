import { RCA_REVISION_STATUS } from './status'
import { submissionKey } from './submissions'

export const QA_REVIEW = { PENDING: 'pending', APPROVED: 'approved', CHANGES: 'changes-requested' }
const KEY = 'yield-qa-reviews'
const copy = (value) => JSON.parse(JSON.stringify(value))
export const reviewKey = (identity) => JSON.stringify([...JSON.parse(submissionKey(identity)), identity.submission])
export const reviewLabel = (review, resubmitted = false) =>
  ({ [QA_REVIEW.PENDING]: resubmitted ? RCA_REVISION_STATUS.REVIEW : '품질 담당자 검토 중', [QA_REVIEW.APPROVED]: '품질 담당자 승인 완료', [QA_REVIEW.CHANGES]: '품질 담당자 보완 요청' })[review?.status ?? QA_REVIEW.PENDING]

export function validateReviewAction(status, comment) {
  if (typeof comment !== 'string') throw new Error('검토 의견을 확인해 주세요')
  if (![QA_REVIEW.APPROVED, QA_REVIEW.CHANGES].includes(status)) throw new Error('검토 처리 종류를 확인해 주세요')
  if (status === QA_REVIEW.CHANGES && !comment.trim()) throw new Error('보완 요청 사유를 입력해 주세요')
}

function readItems(storage) {
  const items = JSON.parse(storage.getItem(KEY) || '{}')
  const valid =
    items &&
    !Array.isArray(items) &&
    typeof items === 'object' &&
    Object.entries(items).every(([key, review]) => {
      const identity = JSON.parse(key)
      return (
        Array.isArray(identity) &&
        identity.length === 4 &&
        identity.every((v) => typeof v === 'string' && v) &&
        typeof review?.comment === 'string' &&
        Object.values(QA_REVIEW).includes(review.status)
      )
    })
  if (!valid) throw new Error('품질 담당자 검토 저장소를 읽지 못했습니다')
  return items
}

export function createReviewStore(storage) {
  const get = (identity, fallback = { comment: '', status: QA_REVIEW.PENDING }) => copy(readItems(storage)[reviewKey(identity)] ?? fallback)
  function write(identity, comment, status, source, decidedAt) {
    if (typeof comment !== 'string') throw new Error('검토 의견을 확인해 주세요')
    const items = readItems(storage),
      key = reviewKey(identity)
    if (items[key] && items[key].status !== QA_REVIEW.PENDING) throw new Error('이미 처리된 제출 건입니다. 새로고침해 결과를 확인해 주세요')
    const snapshot = items[key]?.source ?? source
    items[key] = { comment, status, ...(Number.isFinite(decidedAt) ? { decidedAt } : {}), ...(snapshot ? { source: copy(snapshot) } : {}) }
    storage.setItem(KEY, JSON.stringify(items))
    return copy(items[key])
  }
  return {
    get,
    saveComment: (identity, comment, source) => write(identity, comment, QA_REVIEW.PENDING, source),
    decide(identity, comment, status, source, decidedAt) {
      validateReviewAction(status, comment)
      return write(identity, comment, status, source, decidedAt)
    },
    reset: () => storage.removeItem(KEY),
  }
}

// 입력 저장을 순서대로 처리해 이전 응답이 나중 입력이나 최종 검토를 덮지 않게 한다.
function createCommentWriter(state, identity, save, isCurrent) {
  let savedComment = state.comment,
    writing = null
  function flush() {
    if (writing) return writing
    state.saving = true
    writing = (async () => {
      while (isCurrent() && state.comment !== savedComment) {
        const comment = state.comment
        await save(identity, comment)
        savedComment = comment
      }
    })()
      .catch((e) => {
        if (isCurrent()) state.error = e.message || '의견을 저장하지 못했습니다'
        throw e
      })
      .finally(() => {
        writing = null
        if (isCurrent()) state.saving = false
      })
    return writing
  }
  return flush
}

async function performReview(state, identity, decide, flush, status, notify, isCurrent) {
  if (!isCurrent() || state.processing || state.status !== QA_REVIEW.PENDING) return false
  state.processing = true
  state.error = ''
  try {
    validateReviewAction(status, state.comment)
    await flush()
    if (!isCurrent()) return false
    const result = await decide(identity, state.comment, status)
    if (!isCurrent()) return false
    state.status = result.status
    notify?.(
      'ok',
      status === QA_REVIEW.APPROVED
        ? `Batch ${identity.batch} RCA 보고서를 승인했습니다`
        : `Batch ${identity.batch} RCA 보고서의 보완을 요청했습니다`,
    )
    if (result.capaStartError) notify?.('fail', `RCA 승인은 완료됐습니다. CAPA 시작 실패: ${result.capaStartError}. 대시보드에서 다시 시도해 주세요`)
    return true
  } catch (e) {
    if (!isCurrent()) return false
    state.error = e.message || '검토 결과를 저장하지 못했습니다'
    notify?.('fail', state.error)
    return false
  } finally {
    if (isCurrent()) state.processing = false
  }
}

export function createReviewActions(state, identity, save, decide, notify, isCurrent = () => true) {
  const flush = createCommentWriter(state, identity, save, isCurrent)
  function edit(comment) {
    if (!isCurrent() || state.processing || state.status !== QA_REVIEW.PENDING) return
    state.comment = comment
    state.error = ''
    void flush().catch(() => {})
  }
  return { edit, perform: (status) => performReview(state, identity, decide, flush, status, notify, isCurrent) }
}
