export class ReportStreamError extends Error {
  constructor() { super('보고서 목록 변경 응답 형식을 확인해 주세요'); this.name = 'ReportStreamError' }
}
export function readReportSignal(frame) {
  let body
  try { body = JSON.parse(frame.data) } catch { throw new ReportStreamError() }
  if (frame.event !== 'incidents' || body?.type !== 'incidents') throw new ReportStreamError()
  // 본문·id는 반환하지 않는다. 현재 조건의 GET이 유일한 목록·요약 자료다.
}
