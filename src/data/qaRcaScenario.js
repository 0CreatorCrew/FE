import { pdfRequest } from './reportPdf'
// 옛 간략 사본은 저장 자료의 호환 확인용으로 보존한다. 신규 초안은 아래 PDF 양식을 사용한다.
const root = {
  id: 'R1',
  title: '개방 대기 중 혼합분말 흡습',
  description: '상대습도 58%인 타정실에서 혼합분말이 25분간 개방 대기하며 흡습해 금형 배출 직후 치핑이 증가했고, 양품 수량이 감소했다.',
  reference: { document: 'RCA-SIM-02', version: 'v1.0', id: 'R1' },
}
const evidence = [
  { k: 'R1 근본원인', v: root.title, cause: root.reference },
  { k: '원인 내용', v: root.description },
  { k: '재현시험 조건', v: '동일 혼합분말 · 상대습도 58% · 25분 대기 · 동일 타정 설정 · 초기 수분 두 조건 모두 3.0%' },
  { k: '재현시험 · 개방 대기', v: '분말 수분 3.0% → 3.6% · 최대 배출력 228 N · 치핑 50/1,000정(5.0%)' },
  { k: '재현시험 · 밀폐 대기', v: '분말 수분 3.0% → 3.1% · 최대 배출력 153 N · 치핑 6/1,000정(0.6%)' },
  { k: '배치 관측값', v: 'Batch 851 최대 배출력 230 N · 치핑 폐기 5,200정 · 20~50분 4,600정' },
]
const six = [
  { k: '자재', v: '혼합분말. 재현시험 초기 수분 3.0%. R1', kind: 'record' },
  { k: '방법', v: '개방 대기 25분. 개방·밀폐 대기 재현시험 비교. R1', kind: 'record' },
  { k: '환경', v: '상대습도 58%. 승인 범위 40~60% 이내. R1', kind: 'record' },
]
const limits = [
  { k: '작업실 습도', v: '58% · 승인 범위 40~60% 이내' },
  { k: '타정 조건', v: '예압·본압축력·타정 속도는 승인 범위 내' },
  { k: '설비·설정 기록', v: '일탈 구간 설정 변경·설비 고장 기록 미확인' },
]
const whyPath = [
  '치핑 5,200정을 선별하면서 수율이 하한에 미달했다.',
  '모서리 손상은 금형 배출 직후 확인됐으며 배출력이 상승한 구간에 집중됐다.',
  '재현시험에서 투입 전 수분이 높은 개방 조건의 배출력과 치핑률이 높았다.',
  '개방 대기 중 수분이 0.6%p 증가했고 밀폐 조건에서는 0.1%p 증가했다.',
  '당시 제조지시와 작업 절차는 개방·밀폐 대기를 모두 허용했다.',
]
export function legacyRcaScenario(request) {
  const original = request.report
  if (String(original.code) !== '13' || String(original.batch) !== '851') return request
  const sections = [
    ...original.sections.filter(section => [1, 2].includes(section.no)),
    { no: 3, name: '특성요인도 및 6M 조사', filled: true, rows: six },
    { no: 4, name: '채택된 근본원인 및 근거', filled: true, rows: evidence },
    { no: 5, name: '5 Why 분석 경로', filled: true, rows: whyPath.map((text, i) => ({ k: `${i + 1}차 분석`, v: text })) },
    { no: 6, name: '조사 한계 및 추가 확인', filled: true, rows: limits },
  ]
  const cause = { id: root.id, short: root.title, title: root.description, reference: root.reference, reportRows: evidence.map(({ k, v }) => ({ k, v })), whys: whyPath.map(q => ({ q, confirmed: true })) }
  // 공정 mock의 인자 추이는 재사용하되 이전 로트·셋업 원인 배지는 붙이지 않는다.
  const trend = request.analysis.result.trend.map(item => ({ ...item, tags: [] }))
  return structuredClone({
    ...request,
    report: { ...original, startSection: 4, sections, unconfirmed: sections.filter(section => !section.rows.length || section.filled === false).length },
    analysis: { code: original.code, batch: original.batch, causes: [cause], result: { ...request.analysis.result, cards: [{ id: root.id, name: root.title, sub: root.description }], trend, similar: null } },
  })
}

export function initialRcaScenario(request) {
  return String(request.report.code) === '13' && String(request.report.batch) === '851' ? pdfRequest(legacyRcaScenario(request)) : request
}
