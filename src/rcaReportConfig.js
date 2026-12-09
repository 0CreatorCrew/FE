// 결과 조회·기존 batch 보고서 모드와 분리한다. 실제 사건 보고서만 연결한다.
export const REAL_RCA_REPORT = import.meta.env.VITE_RCA_REPORT_API === 'real'
