import { RCA_FIELD, RCA_PDF_FORM_VERSION } from '../reportFields'
import sources from './reportPdfSources.json'
export const PDF_PROFILE = 'product-13-batch-851-pdf-v1'
export const pdfSources = sources
// 문서별 기재를 별도로 보관한다. 빈 질량·일시는 그대로 두며 시스템 승인 상태로 사용하지 않는다.
export const pdfIncident = {
  docNo: 'INC-2026-1122',
  '발생 일시': '2026년 11월 22일 09:00~10:00 (시연)',
  '최초 발견 일시': '2026년 11월 22일 09:35 외관 이상 발견, 10:10 하한 미달 확인 (가상)',
  '보고 일시': '2026년 11월 22일 10:20 (가상)', '보고자': '김민준, 공정 엔지니어 (가명)',
  '대상 제품': '제품 13', '배치 번호': '851 (시연 로그 식별자 SIM-02)',
  '발생 공정': '타정 공정 — 금형 배출 직후, 이송부 접촉 전', '설비명 (번호)': '회전식 타정기 설비 A (시연 번호 TBL-A-01)',
  '발생 유형': '[ ] 수율 이상 [X] 수율 일탈', '관할 부서': '공정팀 (공정 엔지니어)',
  '대상 수율': '93.8% (SIM-02 수량 기준 타정 수율)', '비교 배치 / 평균 수율': '직전 기준 배치 SIM-01 1개, 98.4%',
  '수율 차이': '직전 배치 대비 −4.6%p, 시연 하한 대비 −1.2%p',
  '현장 점검 결과': '금형 배출 직후 정제 모서리 깨짐(치핑)을 확인했다. 시연 조사 기록상 예압·본압축력·타정 속도는 승인 범위 안이었다. 조사 구간에 설정 변경이나 설비 고장 기록은 없었다.',
  '발생 내용 상세': '타정 시작 후 20~50분에 최대 배출력 230 N을 기록했다(SIM-01 최대 155 N). 치핑 폐기는 해당 구간 4,600정, 구간 밖 600정으로 총 5,200정이었다. 기타 폐기는 1,000정이었다.',
  '투입 질량': '', '회수 질량': '',
  '공정 경계': '타정 개시부터 외관 선별 및 양품·폐기 집계까지. 기준 수량은 선별 전 생산 99,000정과 기타 폐기 1,000정을 합한 100,000정이다. 양품은 99,000 − 5,200 = 93,800정이며, 수율은 93,800 ÷ 100,000 × 100 = 93.8%다.',
  '적용 허용범위': '수량 기준 타정 수율 하한 95.0% (시연)', '수율 허용범위 판정': '[ ] 허용범위 내 [X] 하한 미달 [ ] 상한 초과 [ ] 판정 대기',
  '초기 원인 추정 및 공정 영향': '확인된 영향은 모서리 치핑과 양품 감소다. 시연 기록상 작업실은 22 °C, 상대습도 58%(승인 범위 40~60%)였다. 25분 개방 대기 중 혼합분말 수분이 3.0%에서 3.6%로 상승해 흡습을 조사 가설로 등록했다. QA는 선별 수량과 추가 품질시험 결과를 검토해 처분을 결정한다.',
  '초기 조치 내용': '20~50분 생산분을 우선 식별·보류하고, 구간 밖 치핑 600정이 확인된 생산분까지 외관·선별 기록을 대조해 배치 전체를 격리했다(가상 이행 기록). 후속 배치 SIM-03에는 기존 승인된 밀폐 대기·이송 방식을 적용하고 개방 노출시간을 제조기록에 남겼다.',
  '담당자': '김민준(공정팀), 이서연(QA) · 가명', '실시 일시': '2026년 11월 22일 09:35 최초 식별, 10:40 격리·수량 대조 완료 (가상)',
  '완료 여부': '[X] 완료 [ ] 진행 중 (시연 초기조치)', '제품 처분 상태': '[X] 출하 보류 및 격리 [ ] 폐기 [ ] 재가공 [ ] 기타',
}
export const pdfRca = {
  docNo: 'RCA-SIM-02', '담당부서': '생산기술팀 / 품질보증팀', '담당자': '김철수 과장(생산기술), 이영희 대리(QA) · 시연 배정',
  '조사 시작일시': '2026-11-22 15:00', '조사 종료일시': '2026-11-25 11:00',
  '대상 제품': '제품 13 · 직접타정 정제', '배치 번호': '851 (시연 로그 식별자 SIM-02)',
  '대상 공정': '혼합분말 대기·공급, 타정, 금형 배출 및 외관 선별', '대상 설비': '회전식 타정기 설비 A (시연 번호 TBL-A-01)',
  '조사 시스템': '□ MES □ LIMS □ QMS □ 설비 이력 시스템 ☑ 기타(모의 설비 로그와 시연 조사 기록)',
  '조사 데이터': '13_simulated.csv의 생산·폐기 계수와 배출력, 시연 외관·환경·수분 조사 및 개방·밀폐 재현시험 기록',
  '조사 기간 및 비교 범위': '11월 22~25일은 시연 조사 일정이다. 모의 로그상 11월 24일 SIM-01과 25일 SIM-02를 비교했다. 28일 SIM-03은 조사 종료 후 효과 확인에 사용했다.',
  '관찰된 문제': '금형 배출 직후, 이송부 접촉 전 정제 모서리 치핑이 확인됐다. 타정 시작 후 20~50분의 최대 배출력은 230 N(SIM-01 최대 155 N)이었다. 이 구간의 치핑 폐기는 4,600정, 그 밖의 구간은 600정이었다.',
  '대상 배치 수율': 'SIM-02 시연 타정 수율 93.8% (하한 95.0%). 실제 배치 851의 원자료 수율은 타정 96.506%, 최종 배치 96.78%다.',
  '비교 배치 평균 수율': '직전 기준 배치 SIM-01 1개, 98.4%. SIM-02는 4.6%p 낮았다.',
  '손실 내역 및 물질수지': '선별 전 생산량 99,000정에서 치핑 5,200정을 제외한 양품은 93,800정이다. 양품 93,800정 + 치핑 폐기 5,200정 + 기타 폐기 1,000정 = 기준 수량 100,000정. 타정 수율은 93,800 ÷ 100,000 × 100 = 93.8%다.',
  '범주 및 표시': '범주: 자재 / 설비 / 방법 / 측정 / 인력 / 환경\n표시: [H] 초기 가설 / [R] 채택된 근본원인\n선: 실선 = 검증 근거 확보 / 점선 = 미검증 연결',
  root: '상대습도 58%인 타정실에서 혼합분말이 25분간 개방 대기하며 흡습해 금형 배출 직후 치핑이 증가했고, 양품 수량이 감소했다.',
  reason: '같은 혼합분말을 상대습도 58%에서 25분간 개방 또는 밀폐 대기시킨 뒤 동일 설정으로 타정했다. 초기 수분은 모두 3.0%였다. 개방 조건의 투입 전 수분은 3.6%, 최대 배출력은 228 N, 치핑은 50/1,000정(5.0%)이었다. 밀폐 조건은 각각 3.1%, 153 N, 6/1,000정(0.6%)이었다.',
  other: '자재는 SIM-01과 로트·배합이 같았다. 예압·본압축력·타정 속도는 승인 범위 안이었고 설정 변경이나 설비 고장 기록은 없었다. 구간별 폐기 수량과 총계는 일치했다. 온도는 22 °C였고 상대습도는 45%에서 58%로 상승했으나 시연 승인 범위 40~60% 안이었다.',
  records: 'INC-2026-1122 발생보고서, 제품 13 모의 로그 13_simulated.csv, RCA-SIM-02 외관 선별 기록과 개방·밀폐 재현시험. 제품 17 배치 717의 모의 사례는 배출력과 외관 검사 시점을 대조하는 데 참고했다.',

  limits: '조건별 1,000정을 검사했으며 상대습도 자체의 독립 효과는 미확인이다. SIM-03에 기존 승인된 밀폐 대기·이송 방식을 적용했다. 온도 22 °C, 상대습도 58%, 대기 25분을 유지하면서 개방 노출을 25분에서 3분으로 줄이자 최대 배출력은 230→155 N, 치핑 폐기는 5,200→700정, 수율은 93.8→98.3%였다. 동일 품목 한 배치의 결과이며 유사 품목 이행은 별도 확인한다.',
}
export const pdfCompletion = {
  docNo: 'INC-2026-1122-RCA',
  '발생 일시': '2026-11-22 09:00~10:00 (시연 일정)', '최초 발견 일시': '2026-11-22 09:35 치핑 발견, 10:10 수율 미달 확인 (가상)',
  '보고 일시': '최초 보고 2026-11-22 10:20 (가상). 후속 효과 관찰 2026-11-28', '보고자': '김민준, 공정 엔지니어 (시연 발생보고자)',
  '발생 공정': '타정 및 외관 선별. 금형 배출 직후, 이송부 접촉 전', '설비명 (번호)': '회전식 타정기 설비 A (시연 번호 TBL-A-01)',
  '관할 부서': '공정팀 / 품질보증팀(QA)', '대상 수율': '93.8% (SIM-02 수량 기준 타정 수율)',
  '비교 배치 / 평균 수율': '직전 기준 배치 SIM-01 1개 / 98.4%', '수율 차이': 'SIM-01 대비 −4.6%p, 시연 하한 95.0% 대비 −1.2%p',
  '현장 점검 결과': '금형 배출 직후 정제 모서리 치핑이 관찰됐다. 20~50분 구간 최대 배출력은 230 N(SIM-01 최대 155 N)이었다. 시연 기록상 가압 조건과 타정 속도는 승인 범위 안이었고, 해당 구간에 설정 변경이나 설비 고장 기록은 없었다.',
  '발생 내용 상세': '선별 전 생산 99,000정 중 치핑 폐기 5,200정(20~50분 4,600정, 그 밖 600정)을 제외한 양품은 93,800정이다. 기준 수량 100,000정은 생산 99,000정과 기타 폐기 1,000정의 합이다. 시연 타정 수율 93.8%는 하한 95.0%에 미달했다. 배치 851 원자료에는 별도로 타정 수율 96.506%, 최종 배치 수율 96.78%가 기록돼 있다.',
  root: '시연 근본원인 R1은 상대습도 58%에서 혼합분말을 25분간 개방 대기하는 동안 발생한 흡습이다. 같은 분말·시간·습도·설정의 재현시험에서 개방/밀폐 순으로 투입 전 수분 3.6%/3.1%, 최대 배출력 228/153 N, 치핑률 5.0%/0.6%(50/1,000정 및 6/1,000정)가 관찰됐다.',
  evidence: '발생보고 INC-2026-1122(1번 탭), 조사보고 RCA-SIM-02(2번 탭), 13_simulated.csv의 생산·폐기·배출력 로그, 시연 외관검사·수분·재현시험 기록.',
  disposition: '[X] 출하 보류 및 격리 (시연 초기조치) [ ] 출하 승인 [ ] 폐기 [ ] 재가공. 최종 처분 대기',
  qa: 'SIM-03 한 배치에서 수율이 시연 하한을 충족했다. SIM-02에 대한 QA의 최종 처분과 종결 승인 기록은 미제공이다. SIM-02 영향 범위와 선별·품질시험 자료를 검토해 처분을 결정하고, 유사 품목 예방조치는 해당 제조기록으로 확인한다.',
  action: `초기조치: 집중 구간과 구간 밖 치핑 생산분을 포함해 배치 전체를 식별·격리했다(가상 이행 기록).
시정조치: SIM-03은 혼합 직후 승인 용기에 밀폐해 대기·이송하고, 호퍼 준비 후 투입 직전에 개방했다. 용기와 밀폐·개방·투입 시각을 기록하는 방식이다.
효과: 온도 22 °C, 상대습도 58%, 총 대기 25분에서 개방 노출은 25→3분, 분말 수분 증가는 0.6→0.1%p, 최대 배출력은 230→155 N, 치핑은 5,200→700정, 수율은 93.8→98.3%로 개선됐다.
예방조치: 밀폐 이송이 승인된 유사 직접타정 품목에 사전 적용할 계획이다. 해당 품목의 제조기록이 없어 이행과 효과는 미평가다.`,
}
export const pdfCapa = {
  owner: '권예리', writtenAt: '', actionOwner: '', deadline: '', updatedAt: '', completedAt: '', evaluatedAt: '',
  evaluationStartedAt: '',
  immediate: '즉시조치: 타정 20~50분 생산분을 우선 보류하고 구간 밖 치핑 600정도 영향 평가에 포함했다(시연).',
  evidence: '발생보고 INC-2026-1122(1번 탭), RCA-SIM-02(2번 탭), 13_simulated.csv의 배치별 배출력·폐기·수율 기록, SIM-03 시연 작업·수분 측정 기록.',
  results: 'SIM-02 → SIM-03: 개방 노출시간 25 → 3분, 분말 수분 증가 0.6 → 0.1%p, 최대 배출력 230 → 155 N, 치핑 폐기 5,200 → 700정. 타정 수율은 93.8%에서 98.3%로 4.5%p 상승해 하한을 충족했다.',
  linkedCause: 'R1. 상대습도 58%에서 혼합분말이 25분간 개방 대기하며 흡습했다. 금형 배출 직후 치핑으로 5,200정을 선별해 SIM-02의 수량 기준 타정 수율이 93.8%로 시연 하한 95.0%에 미달했다.',
  CA: '동일 품목의 분말을 혼합 직후 승인 용기에 밀폐해 대기·이송한다. 호퍼와 연결구가 준비되면 투입 직전에 개방하고, 용기와 밀폐·개방·투입 시각 및 총 개방 노출시간을 배치 제조기록에 남긴다.',
  PA: '동일 일탈 이력이 없고 밀폐 이송이 승인된 유사 직접타정 품목에서 생산 전에 용기·연결구를 준비하고 투입 준비가 끝날 때까지 밀폐한다.',
  caScope: 'CA는 제품 13 혼합 완료부터 타정기 투입까지 적용한다.', paScope: 'PA는 밀폐 대기·이송이 이미 허용된 유사 직접타정 품목에 적용한다.',
  status: '시정조치와 예방조치 모두 이행 확인 완료(교육용 시연). 제품 13 후속 배치 SIM-03에는 승인 용기를 사용한 밀폐 대기·이송을 적용했다. 예방조치 대상 유사 품목 전체에 대해서도 용기·연결구 사전 준비와 투입 직전까지의 밀폐 유지를 확인했다.',
  note: '기존 제조지시와 작업 절차가 개방·밀폐 방식을 모두 허용했다. SIM-03에는 이미 승인된 밀폐 대기·이송 방식을 적용했다.',
  method: '같은 온도·습도·대기시간에서 SIM-02와 SIM-03의 개방 노출시간, 분말 수분 증가, 최대 배출력, 치핑 폐기 및 수량 기준 타정 수율을 비교한다. 시연에서 PA 이행은 대상 품목별 배치 제조기록의 용기·연결구 준비 여부와 개방·투입 시각을 대조해 확인했다.',
  observation: 'SIM-02(11월 25일)와 SIM-03(11월 28일)의 모의 생산 로그 및 시연 조사 기록. 두 배치 모두 22 °C, 상대습도 58%, 총 대기시간 25분.',
  period: 'CA 적용 후 첫 동일 품목 배치 SIM-03 한 건을 관찰했다.',
  criteria: '시연 타정 수율 95.0% 이상. 노출시간·수분·배출력·치핑 수량은 변화 방향을 함께 확인하는 지표다.',
  decision: '시정조치(CA) 유효 · 예방조치(PA) 유효 (교육용 시나리오 판정)',
  reason: 'CA는 SIM-03의 수율 98.3%가 합격기준 95.0%를 충족하고 치핑 폐기가 감소하여 유효로 판정했다. PA는 대상 유사 품목 전체에서 투입 직전까지 밀폐를 유지한 것으로 이행을 확인해 유효로 판정했다. 교육용 시나리오에서 QA는 두 조치의 이행 확인과 유효성 평가를 마치고 CAPA-001을 종결했다.',
}
const copy = value => JSON.parse(JSON.stringify(value))
const profile = (report, type) => ({ ...report, pdfProfile: PDF_PROFILE, pdfSource: { type, ...sources[type] } })
export function pdfIncidentReport(original) {
  const report = profile(copy(original), 'incident'); report.displayDocNo = pdfIncident.docNo
  for (const section of report.sections) for (const row of section.rows) if (Object.hasOwn(pdfIncident, row.k)) row.v = pdfIncident[row.k]
  return report
}
function rcaPdfRow(k, v, fieldId, page, extra = {}) {
  return { k, v, kind: 'record', fieldId, reviewOrigin: 'record', sourceRef: { document: pdfRca.docNo, page, field: k, sourceHash: sources.rca.sha256 }, ...extra }
}
function rcaPdfInformation() {
  return [['담당부서', RCA_FIELD.DEPARTMENT], ['담당자', RCA_FIELD.OWNER], ['조사 시작일시', RCA_FIELD.START], ['조사 종료일시', RCA_FIELD.END],
    ['대상 제품', RCA_FIELD.PRODUCT], ['배치 번호', RCA_FIELD.BATCH], ['대상 공정', RCA_FIELD.PROCESS], ['대상 설비', RCA_FIELD.EQUIPMENT],
    ['조사 시스템', RCA_FIELD.SYSTEM], ['조사 데이터', RCA_FIELD.DATA], ['조사 기간 및 비교 범위', RCA_FIELD.PERIOD]]
    .map(([key, id]) => rcaPdfRow(key, pdfRca[key], id, 1))
}
export function rcaPdfCauseRows(cause) {
  return [rcaPdfRow(`${cause.id} 근본원인`, cause.root, RCA_FIELD.ROOT, 2, { causeId: cause.id, cause: cause.reference }),
    rcaPdfRow(`${cause.id} 채택 이유 및 검증 근거`, cause.reason, RCA_FIELD.REASON, 2, { causeId: cause.id })]
}
function rcaPdfFigure() {
  return { id: 'six-hypothesis-links', label: '6M 특성요인도', beforeRows: true, asset: 'rca-sim02-six', sourceHash: sources.rca.sha256,
    alt: 'SIM-02 수율 일탈 6M 특성요인도. R1 개방 대기 중 흡습은 개방/밀폐 비교시험으로 검증된 실선 연결이다. 인력 설정 변경, 설비 금형·가압 이상, 자재 원료 로트 차이, 측정 선별·집계 오류, 환경 작업실 습도 한계 초과는 미검증 점선 가설이다.',
    nodes: ['인력', '설비', '자재', '방법 R1', '측정', '환경'], links: ['H', 'H', 'H', 'R1 verified', 'H', 'H'] }
}
export function pdfRcaReport(original) {
  if (String(original.code) !== '13' || String(original.batch) !== '851' || original.rcaFormVersion === RCA_PDF_FORM_VERSION) return copy(original)
  const report = profile(copy(original), 'rca'), reference = original.sections.flatMap(s => s.rows).find(r => r.cause?.id === 'R1')?.cause
  if (!reference) return copy(original)
  report.displayDocNo = pdfRca.docNo; report.rcaFormVersion = RCA_PDF_FORM_VERSION
  report.sections = [
    { no: 1, name: '조사 기본정보', filled: true, rows: rcaPdfInformation() },
    { no: 2, name: '관찰된 문제 및 조사 결과', filled: false, rows: [['관찰된 문제', RCA_FIELD.PROBLEM], ['대상 배치 수율', RCA_FIELD.YIELD], ['비교 배치 평균 수율', RCA_FIELD.COMPARISON], ['손실 내역 및 물질수지', RCA_FIELD.BALANCE]].map(([key, id]) => rcaPdfRow(key, pdfRca[key], id, 1)) },
    { no: 3, name: '특성요인도 및 6M 조사', filled: false, figures: [rcaPdfFigure()], rows: [rcaPdfRow('범주 및 표시', pdfRca['범주 및 표시'], RCA_FIELD.LEGEND, 2), rcaPdfRow('기타 가설 검토 결과', pdfRca.other, RCA_FIELD.OTHER, 2), rcaPdfRow('상세 조사 기록 및 검증 근거', pdfRca.records, RCA_FIELD.RECORDS, 2)] },
    { no: 4, name: '채택된 근본원인 및 근거', filled: false, rows: rcaPdfCauseRows({ id: 'R1', reference, root: pdfRca.root, reason: pdfRca.reason }) },
    { ...copy(original.sections.find(s => s.no === 5)), filled: false, rows: original.sections.find(s => s.no === 5).rows.map(row => ({ ...copy(row), fieldId: RCA_FIELD.WHY, causeId: row.causeId ?? 'R1' })) },
    { no: 6, name: '조사 한계 및 추가 확인', filled: false, rows: [rcaPdfRow('조사 한계 및 추가 확인', pdfRca.limits, RCA_FIELD.LIMITS, 3)] },
  ]
  report.unconfirmed = 5
  if (report.analysis) report.analysis = pdfRcaAnalysis(report, report.analysis)
  return report
}
export function pdfRcaAnalysis(report, analysis) {
  return { ...copy(analysis), causes: analysis.causes.map(cause => ({ ...copy(cause), reportRows: report.sections.find(s => s.no === 4).rows.filter(row => row.causeId === cause.id).map(({ k, v }) => ({ k, v })) })) }
}
export function pdfCapaReport(original) {
  const report = profile(copy(original), 'capa')
  for (const section of report.sections) for (const row of section.rows) {
    if (row.actionId && row.k.endsWith(' 조치 계획')) row.v = row.k.includes(' CA') ? pdfCapa.CA : pdfCapa.PA
    if (row.actionId && row.k.endsWith(' 적용 범위')) row.v = row.k.includes(' CA') ? pdfCapa.caScope : pdfCapa.paScope
    if (row.k === '평가 근거 요약') row.v = pdfCapa.reason
    if (row.k === '정상 비교 배치') row.v = '직전 기준 배치 SIM-01 1개'
    if (row.k === '정상 비교 수율') row.v = '98.4%'
    if (row.k === '수율 하한') row.v = pdfCapa.criteria
    if (row.sourceValue !== undefined) row.sourceValue = row.v
  }
  return report
}
export function pdfCompletionReport(original) {
  const report = profile(copy(original), 'completion'); report.docNo = pdfCompletion.docNo
  for (const section of report.sections) for (const row of section.rows) {
    const key = row.k.split(' / ').at(-1)
    if (section.no === 1 && Object.hasOwn(pdfCompletion, row.k)) row.v = pdfCompletion[row.k]
    if (section.no === 1 && row.k === '문서번호') row.v = pdfCompletion.docNo
    if (section.no === 2 && Object.hasOwn(pdfCompletion, key)) row.v = pdfCompletion[key]
    if (section.no === 5 && row.k === 'QA 최종 검토 의견') row.v = pdfCompletion.qa
  }
  return report
}

export function pdfRequest(original) {
  const request = copy(original)
  request.report = pdfRcaReport(request.report)
  request.incident = pdfIncidentReport(request.incident)
  if (request.report.rcaFormVersion === RCA_PDF_FORM_VERSION && request.analysis) request.analysis = pdfRcaAnalysis(request.report, request.analysis)
  return request
}
