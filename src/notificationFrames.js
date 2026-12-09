import { createSseFrames } from './sseFrames'

export class NotificationStreamError extends Error {
  constructor(message = '알림 실시간 응답 형식을 확인해 주세요') {
    super(message)
    this.name = 'NotificationStreamError'
  }
}

export const createNotificationFrames = () => createSseFrames(() => new NotificationStreamError())
