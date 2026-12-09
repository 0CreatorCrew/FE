const modes = new Set((import.meta.env.VITE_API_REAL ?? '').split(',').map(value => value.trim()))
export const REAL_INCIDENT_REPORT = ['all', 'incidentReport', 'saveIncidentReport'].some(name => modes.has(name))
export const INCIDENT_APPROVAL_UNAVAILABLE = '발생보고서 승인과 RCA 분석 시작은 후속 연결 범위입니다.'
