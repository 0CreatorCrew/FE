import { REAL_AUTH } from './authConfig'

// 보고서 목록·요약만 선택한다. 본문과 다른 업무 API 모드에는 영향을 주지 않는다.
export const REAL_REPORT_QUERY = import.meta.env.VITE_REPORT_QUERY_MODE !== 'mock'

// 목록 화면에서만 구독한다. mock 인증으로 보호 스트림을 열지 않는다.
export const REAL_REPORT_EVENTS = REAL_AUTH && REAL_REPORT_QUERY
