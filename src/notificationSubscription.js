import { shallowRef } from 'vue'
import { ApiError } from './http'
import { NotificationStreamError } from './notificationFrames'

const RETRY_MIN_MS = 1000, RETRY_MAX_MS = 30000, RETRY_DEFAULT_MS = 3000
const retryable = error => error instanceof ApiError && (error.status === 0 || error.status === 408 || error.status === 429 || error.status >= 500)
export const notificationRetry = (value, failures = 0) => Math.min(RETRY_MAX_MS, Math.max(RETRY_MIN_MS, value) * 2 ** Math.min(failures, 5))

export function createNotificationSubscription(transport, requests, { received = () => {} } = {}) {
  const error = shallowRef(null)
  const context = { transport, requests, received, error, job: null, cursor: null, retry: RETRY_DEFAULT_MS, failures: 0 }
  return {
    get error() { return error.value },
    start: () => start(context),
    pause: () => {
      const job = context.job
      context.job = null
      clearTimeout(job?.timer)
      job?.controller.abort()
    },
    reset: () => {
      const job = context.job
      context.job = null
      clearTimeout(job?.timer)
      job?.controller.abort()
      Object.assign(context, { cursor: null, retry: RETRY_DEFAULT_MS, failures: 0 })
      error.value = null
    },
  }
}

function start(context) {
  if (context.job || context.requests.personId === null) return
  const job = { controller: new AbortController(), timer: null }
  context.job = job
  void connect(context, job)
}

const current = (context, job) => context.job === job && !job.controller.signal.aborted

async function connect(context, job) {
  if (!current(context, job)) return
  try {
    if (context.cursor === null) {
      const page = await context.requests.load()
      if (!current(context, job)) return
      if (!page) throw context.requests.error || new NotificationStreamError()
      // 목록 뒤에 생긴 알림은 after_id로 회수한다. ID의 연속성이나 시각 순서를 가정하지 않는다.
      context.cursor = Math.max(0, ...page.items.map(item => item.id))
    }
    if (!current(context, job)) return
    await context.transport.notificationEvents(handlers(context, job), { afterId: context.cursor, signal: job.controller.signal })
    if (current(context, job)) throw new ApiError(0, '알림 연결이 끊겨 다시 연결합니다', '')
  } catch (error) {
    if (!current(context, job)) return
    context.error.value = error
    if (retryable(error)) job.timer = setTimeout(() => { job.timer = null; void connect(context, job) }, notificationRetry(context.retry, context.failures++))
    else context.job = null
  }
}

function handlers(context, job) {
  return {
    onOpen: () => {
      if (!current(context, job)) return
      context.error.value = null
      void context.requests.reconcile()
    },
    onRetry: value => { if (current(context, job)) context.retry = notificationRetry(value) },
    onEvent: event => {
      if (!current(context, job)) return
      if (event.notification.recipientId !== context.requests.personId) throw new NotificationStreamError('다른 사용자의 알림 응답입니다')
      if (event.notification.id <= context.cursor) return
      if (context.requests.receiveNotification(event)) {
        context.cursor = event.notification.id
        context.failures = 0
        context.received(context.requests.items.find(item => item.id === event.notification.id))
      }
    },
  }
}
