// 계획 승인(조치 시작)과 평가 완료 후 보고서 열람 단계를 구분한다.
export const capaReportVisible = report => !!report?.real && ['완료보고서 작성 중', '완료'].includes(report.status) && !!report.sections?.plan?.approved_date && !!report.sections.plan.approver
