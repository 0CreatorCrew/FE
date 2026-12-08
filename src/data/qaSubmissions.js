// QA가 바로 열람하는 초기 R1 자료와 과거 검토 복원용 원본을 분리한다.
// 이 ID는 초기 mock 제출 건의 로컬 식별자이며 분석 실행 번호나 실제 제출 이력이 아니다.
import { incidentReport, rcaReport } from './reports'
import { rca } from './rca'
import { batchCase } from './batchCase'
import { initialRcaScenario, legacyRcaScenario } from './qaRcaScenario'

export const legacyQaSubmissions = [
  {
    id: 'mock-rca-851',
    source: 'initial-mock',
    report: rcaReport[851],
    incident: incidentReport[851],
    evidence: null,
    // 동일 사건으로 명시적으로 묶은 초기 분석 자료. 실제 실행 번호·기준 시각이 있는 근거 연결과는 다르다.
    analysis: { code: rca[851].code, batch: rca[851].batch, result: batchCase[851].result, causes: rca[851].causes },
  },
]

// 보관된 간략 R1 사본의 호환 검증용이다. API 신규 목록은 아래 완전한 PDF 양식만 사용한다.
export const legacyR1QaSubmissions = legacyQaSubmissions.map(legacyRcaScenario)
export const qaSubmissions = legacyQaSubmissions.map(initialRcaScenario)
