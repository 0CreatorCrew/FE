// 보고서 목록·요약만 선택한다. 본문과 다른 업무 API 모드에는 영향을 주지 않는다.
export const REAL_REPORT_QUERY = import.meta.env.VITE_REPORT_QUERY_MODE !== 'mock'
