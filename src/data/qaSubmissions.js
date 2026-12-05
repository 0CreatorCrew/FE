// QA가 바로 열람할 수 있는 초기 검토 요청. 문서 내용은 기존 Batch 851 자료를 재사용한다.
// 이 ID는 초기 mock 제출 건의 로컬 식별자이며 분석 실행 번호나 실제 제출 이력이 아니다.
import { incidentReport, rcaReport } from './reports'
import { rca } from './rca'
import { batchCase } from './batchCase'

export const qaSubmissions = [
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
