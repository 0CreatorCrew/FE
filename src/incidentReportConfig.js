const modes = new Set((import.meta.env.VITE_API_REAL ?? '').split(',').map(value => value.trim()))
export const REAL_INCIDENT_REPORT = ['all', 'incidentReport', 'saveIncidentReport'].some(name => modes.has(name))
// 대시보드에서는 저장·권한 재확인을 거치는 상세 보고서에서만 승인한다.
export const INCIDENT_APPROVAL_UNAVAILABLE = '발생보고서를 열어 최신 권한과 저장 상태를 확인한 뒤 승인해 주세요.'
