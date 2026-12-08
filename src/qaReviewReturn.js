import { isNavigationFailure, NavigationFailureType } from 'vue-router'
import { QA_REVIEW } from './reviews'

function reviewTarget(status, target) {
  const destination = JSON.parse(JSON.stringify(target))
  if (status === QA_REVIEW.APPROVED && destination.query) {
    const query = destination.query
    destination.state = { ...destination.state, qaCapaFocus: { code: query.code, batch: query.batch, docNo: query.capaRcaDoc, submission: query.submission } }
  }
  return destination
}
// 저장 성공과 화면 이동은 따로 보관한다. 복귀 재시도는 검토 요청을 다시 보내지 않는다.
export function createReviewReturn(actions, state, navigate, isCurrent = () => true) {
  let savedTarget = null
  async function retry() {
    if (!isCurrent() || !savedTarget || state.returning) return false
    state.returning = true
    state.error = ''
    state.failure = null
    try {
      const failure = await navigate(savedTarget)
      if (isNavigationFailure(failure) && !isNavigationFailure(failure, NavigationFailureType.duplicated)) throw failure
      return true
    } catch (error) {
      if (isCurrent()) { state.failure = error; state.error = '검토 결과는 저장됐지만 업무 화면으로 돌아가지 못했습니다.' }
      return false
    } finally { if (isCurrent()) state.returning = false }
  }
  async function perform(status, target) {
    if (!isCurrent() || !actions || state.processing || savedTarget) return false
    const destination = reviewTarget(status, target)
    state.processing = true
    try {
      if (!(await actions.perform(status)) || !isCurrent()) return false
      savedTarget = destination
      state.saved = true
      return await retry()
    } finally { if (isCurrent()) state.processing = false }
  }
  return { perform, retry }
}
export function reviewAndReturn(actions, status, target, navigate) {
  return createReviewReturn(actions, {}, navigate).perform(status, target)
}
