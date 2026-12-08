// Code 13 / Batch 851의 표시 자료. 제공된 교육용 RCA·CAPA 문서 내용을 사용하며 저장된 제출본은 변경하지 않는다.
import { pdfRcaReport } from './reportPdf'
import { RCA_PDF_FORM_VERSION } from '../reportFields'
import { monitoringCharts, plotSymbols } from './qaCapaMonitoring'

export const CAPA_MOCK_DURATION = 12000
const similar = {
  kind: 'capa',
  cases: [
    {
      no: 720,
      comparison: true,
      causes: [
        { id: 'R1', title: '타정압 저하', text: '설정값 · 교정 이력 확인' },
        { id: 'R2', title: '과립 수분 저하', text: '과립 건조 조건 · 수분 확인' },
      ],
      actions: { CA: '타정압 설정값 · 교정 이력 확인', PA: '설정 확인 절차 보완 · 작업자 교육' },
    },
    { no: 684 },
    { no: 563 },
  ],
}
export const capaPlan = {
  root: {
    id: 'R1',
    title: '개방 대기 중 혼합분말 흡습',
    description: '상대습도 58%인 타정실에서 혼합분말이 25분간 개방 대기하며 흡습해 금형 배출 직후 치핑이 증가했고, 양품 수량이 감소했다.',
    whys: [
      '치핑 5,200정을 선별하면서 수율이 하한에 미달했다.',
      '모서리 손상은 금형 배출 직후 확인됐으며 배출력이 상승한 구간에 집중됐다.',
      '재현시험에서 투입 전 수분이 높은 개방 조건의 배출력과 치핑률이 높았다.',
      '개방 대기 중 수분이 0.6%p 증가했고 밀폐 조건에서는 0.1%p 증가했다.',
      '당시 제조지시와 작업 절차는 개방·밀폐 대기를 모두 허용했다.',
    ].map(q => ({ q, confirmed: true })),
    evidence: [
      ['개방 대기', '25분 · 분말 수분 3.0% → 3.6%'],
      ['최대 배출력', '230 N · 정상 비교 배치 155 N'],
      ['치핑 폐기', '5,200정 · 20~50분 4,600정'],
    ],
  },
  progress: [{ id: 'R1', title: '개방 대기 중 혼합분말 흡습', text: '개방·밀폐 재현시험과 조치 근거 확인' }],
  steps: ['승인된 RCA 결과 확인', '관련 문서 및 유사 사례 확인', '원인별 조치안 분석', '조치안 근거 정리'],
  monitoring: {
    code: 13,
    batch: 851,
    causes: [],
    result: {
      cards: [],
      reference: { charts: monitoringCharts, symbols: plotSymbols },
      similar: { kind: 'capa', cases: similar.cases.map(({ no, comparison }) => ({ no, comparison })) },
    },
  },
  similar,
  actions: [
    {
      id: 'CA',
      actionId: 'ACT-001',
      label: 'CA · 시정조치',
      summary: '동일 품목의 분말을 혼합 직후 승인 용기에 밀폐해 대기·이송하고, 투입 직전 개방과 노출시간을 기록한다.',
      content:
        '동일 품목의 분말을 혼합 직후 승인 용기에 밀폐해 대기·이송한다.\n호퍼와 연결구가 준비되면 투입 직전에 개방하고, 용기와 밀폐·개방·투입 시각 및 총 개방 노출시간을 배치 제조기록에 남긴다.',
      scope: '제품 13 혼합 완료부터 타정기 투입까지.',
      reason:
        '동일 혼합분말을 상대습도 58%에서 25분간 대기시킨 재현시험에서, 초기 수분은 두 조건 모두 3.0%였다. 개방 조건은 투입 전 수분 3.6%, 최대 배출력 228 N, 치핑 50/1,000정(5.0%)이었고, 밀폐 조건은 3.1%, 153 N, 6/1,000정(0.6%)이었다. 이 차이를 근거로 개방 노출을 줄인다.',
    },
    {
      id: 'PA',
      actionId: 'ACT-002',
      label: 'PA · 예방조치',
      summary: '밀폐 이송이 승인된 유사 직접타정 품목에서 생산 전에 용기·연결구를 준비하고, 투입 준비가 끝날 때까지 밀폐한다.',
      content: '동일 일탈 이력이 없고 밀폐 이송이 승인된 유사 직접타정 품목에서 생산 전에 용기·연결구를 준비하고 투입 준비가 끝날 때까지 밀폐한다.',
      scope: '밀폐 대기·이송이 이미 허용된 유사 직접타정 품목.',
      reason:
        '기존 제조지시와 작업 절차는 개방 대기와 밀폐 대기·이송을 모두 허용했다. 이미 허용된 밀폐 방식을 유사 품목에 사전 적용해 개방 노출과 흡습을 예방한다.',
    },
  ],
  documents: [
    {
      id: 'instruction',
      label: '제조지시서 · 분말 대기·이송 절차 확인',
      title: '제조지시서 · 분말 대기·이송 절차',
      location: '대기·이송 방식',
      quote: '해당 품목의 제조지시와 작업 절차는 개방 대기와 밀폐 대기·이송을 모두 허용한다.',
      startSection: 5,
      sections: ['목적', '적용 범위', '책임', '혼합분말 대기', '대기·이송 방식', '투입 준비', '시각·노출 기록', '관련 문서'].map((title, index) => ({
        no: index + 1,
        title,
        body:
          index === 4
            ? [
                {
                  title: '시나리오 설정 · 대기 및 이송',
                  text: '해당 품목은 개방 대기와 밀폐 대기·이송을 모두 허용하는 것으로 설정함.\n실제 제조지시서의 문서번호와 원문은 별도 확인이 필요합니다.',
                },
                { title: '시정조치 · 밀폐 대기·이송', text: '승인된 밀폐 용기에 혼합분말을 보관·이송하고, 타정기 투입 직전에 개방합니다.', highlight: true },
                { title: '기록 확인', text: '사용 용기와 밀폐·개방·투입 시각, 총 개방 노출시간의 기록을 확인합니다.' },
              ]
            : [],
      })),
    },
    {
      id: 'kgmp',
      label: '관련 기준 확인 (KGMP)',
      title: '의약품 제조 및 품질관리에 관한 규정 · 제2024-87호',
      location: '[별표 17] 4.7 다. 5) · PDF 311쪽',
      quote: '5) 모든 공정 중 관리에 대한 지시사항과 공정 중 관리 기준 (나. 4) 예상수율 허용한도 포함)',
      startSection: 4,
      sections: ['별표 17 완제의약품 제조', '4 문서화', '4.7 표준제조처방서 및 제조지시서', '다. 제조지시서'].map((title, index) => ({
        no: index + 1,
        title,
        body:
          index === 3
            ? [
                {
                  title: '4.7 표준제조처방서 및 제조지시서',
                  text: '가. 제품 및 제조단위 크기별로 서면으로 작성하고 승인한 표준제조처방서 및 제조지시서가 있어야 한다.\n\n나. 표준제조처방서는 다음 사항을 포함하여야 한다.\n1) 제품명과 제품의 규격서와 관련된 제품 코드\n2) 제형, 함량, 제조단위 크기에 대한 설명\n3) 사용하는 모든 출발물질의 목록과 양에 대한 상세 사항 및 완제품에 잔류하지 않는 모든 물질에 대한 설명\n4) 완제품 및 해당되는 경우 반제품의 예상수율 허용한도\n\n다. 제조지시서는 다음 사항을 포함하여야 한다.\n1) 공정을 수행하는 장소와 사용하는 주요 기계에 대한 기술\n2) 세척, 조립, 교정, 멸균 등 중요 기계의 사용을 준비하는 방법 또는 그 방법에 대한 참조\n3) 기계와 작업구역에 지시된 공정에 필요하지 않은 이전 제품, 문서 또는 원자재가 없는지와 기계가 사용하기에 깨끗하고 적합한지에 대한 확인',
                },
                { text: '4) 상세한 단계별 공정 지시사항(예: 원자재 점검, 전처리, 원자재 투입 순서, 시간, 온도 등 중요 공정 변수)', highlight: true },
                { text: '5) 모든 공정 중 관리에 대한 지시사항과 공정 중 관리 기준' },
              ]
            : [],
      })),
    },
  ],
}

capaPlan.documentRefs = { source: '제공된 교육용 RCA·CAPA 문서', incident: 'INC-2026-1122', rca: 'RCA-SIM-02', capa: 'CAPA-001', version: 'v1.0' }
capaPlan.causes = [
  { ...capaPlan.root, reference: { document: capaPlan.documentRefs.rca, version: capaPlan.documentRefs.version, id: capaPlan.root.id }, actions: capaPlan.actions, documents: capaPlan.documents, similar },
]

// 현재 문서의 실제 원인만 연결한다. 이전 차트의 수치·도형은 보존하되 근거가 확인되지 않은 원인 배지는 붙이지 않는다.
capaPlan.monitoring.result.cards = capaPlan.causes.map((cause) => ({ id: cause.id, name: cause.title, sub: cause.description }))
capaPlan.monitoring.result.causeHeading = '확정 근본원인 (RCA)'
capaPlan.monitoring.result.reference.charts = monitoringCharts.map((chart) => ({ ...chart, tags: [] }))

// CAPA 응답의 읽기 전용 참고 본문이다. 승인된 제출본(source.report)을 교체하거나 저장하지 않는다.
export function capaRcaPreview(original) {
  return {
    ...original,
    startSection: 4,
    followingSections: { 4: [6] },
    sections: [
      { no: 1, name: '조사 기본정보', rows: [{ k: '참고 문서', v: '제공된 교육용 RCA·CAPA 문서 · INC-2026-1122 · RCA-SIM-02 · CAPA-001 · v1.0' }] },
      { no: 2, name: '관찰된 문제 및 조사 결과', rows: [] },
      { no: 3, name: '특성요인도 및 6M 조사', rows: [] },
      {
        no: 4,
        name: '채택된 근본원인 및 근거',
        filled: true,
        rows: [
          { k: 'R1 근본원인', v: capaPlan.root.title },
          { k: '원인 내용', v: capaPlan.root.description },
          { k: '재현시험 조건', v: '동일 혼합분말 · 상대습도 58% · 25분 대기 · 동일 타정 설정 · 초기 수분 두 조건 모두 3.0%' },
          { k: '재현시험 · 개방 대기', v: '분말 수분 3.0% → 3.6% · 최대 배출력 228 N · 치핑 50/1,000정(5.0%)' },
          { k: '재현시험 · 밀폐 대기', v: '분말 수분 3.0% → 3.1% · 최대 배출력 153 N · 치핑 6/1,000정(0.6%)' },
          { k: '배치 관측값', v: 'Batch 851 최대 배출력 230 N · 치핑 폐기 5,200정 · 20~50분 4,600정' },
          { k: 'R2', v: '문서에 원인 미기재 · 연결된 조치 자료 없음' },
        ],
      },
      { no: 5, name: '5 Why 분석 경로', filled: true, rows: capaPlan.causes.flatMap(cause => (cause.whys ?? []).map((why, i) => ({ k: `${cause.id} ${i + 1}차 분석`, v: why.q }))) },
      {
        no: 6,
        name: '조사 한계 및 추가 확인',
        filled: true,
        rows: [
          { k: '작업실 습도', v: '58% · 승인 범위 40~60% 이내' },
          { k: '타정 조건', v: '예압·본압축력·타정 속도는 승인 범위 내' },
          { k: '설비·설정 기록', v: '일탈 구간 설정 변경·설비 고장 기록 미확인' },
        ],
      },
    ],
  }
}

export function planForRequest(request) {
  const { report, analysis } = request ?? {}
  if (!sameScenario(report) || !analysis || String(analysis.code) !== String(report.code) || String(analysis.batch) !== String(report.batch)) return null
  const rows = report.sections.flatMap(section => section.rows)
  const causes = (analysis.causes ?? []).filter(cause => cause?.id && !cause.placeholder).map(cause => {
    const linked = capaPlan.causes.find(item => sameReference(item.reference, cause.reference))
    const row = rows.find(item => sameReference(item.cause, cause.reference))
    const unchanged = cause.reportRows?.length && cause.reportRows.every(original => rows.some(item => item.k === original.k && item.v === original.v))
    // 연결 표식과 승인 스냅샷을 함께 검사한다. 원인 본문이 수정됐으면 기존 조치를 재사용하지 않는다.
    return linked && unchanged && (report.rcaFormVersion === RCA_PDF_FORM_VERSION ? row?.v === cause.title && cause.title === linked.description : row?.v === cause.short) && cause.short === linked.title
      ? { ...linked, id: cause.id }
      : { id: cause.id, title: cause.short ?? cause.title, missing: true, actions: [], documents: [] }
  })
  if (!causes.some(cause => !cause.missing)) return null
  return { ...capaPlan, causes, progress: causes.map(cause => ({ ...capaPlan.progress.find(item => item.id === cause.id), id: cause.id, title: cause.title, missing: cause.missing })), rcaPreview: report }
}

export function capaPlanMatches(request, plan) {
  const expected = planForRequest(request), saved = plan?.causes
  return !!expected && Array.isArray(saved) && saved.length === expected.causes.length && expected.causes.every(cause => {
    const found = saved.find(item => item.id === cause.id)
    return !!found && found.title === cause.title && (cause.missing ? found.missing === true : sameReference(found.reference, cause.reference))
  })
}

const sameScenario = report => String(report?.code) === String(capaPlan.monitoring.code) && String(report?.batch) === String(capaPlan.monitoring.batch)
const sameReference = (a, b) => !!a && !!b && a.document === b.document && a.version === b.version && a.id === b.id

// 신규 공정 mock만 같은 제공 문서에서 생성한다. 과거 제출본·초안·분석 원본에는 쓰지 않는다.
export function processRcaScenario(report, analysis, batchCase) {
  if (!sameScenario(report) || !analysis || !batchCase) return null
  const six = scenarioSix(batchCase.six)
  const body = scenarioReport(report, six)
  const reportRows = body.sections.find(section => section.no === 4).rows.map(({ k, v }) => ({ k, v }))
  const causes = capaPlan.causes.map(cause => ({ id: cause.id, reference: cause.reference, reportRows, m: '방법', short: cause.title, title: cause.description, whys: structuredClone(cause.whys ?? []) }))
  const result = { ...batchCase.result, cards: capaPlan.causes.map(cause => ({ id: cause.id, name: cause.title, sub: cause.description })), causeHeading: '확정 근본원인 (RCA)', trend: batchCase.result.trend.map(item => ({ ...item, tags: [] })) }
  const snapshot = { code: report.code, batch: report.batch, causes, result }
  const legacyReport = { ...body, analysis: snapshot }, pdfReport = pdfRcaReport(legacyReport)
  return {
    report: pdfReport, legacyReport,
    analysis: { ...analysis, causes: pdfReport.analysis.causes, hypotheses: six.map(item => ({ m: item.m, name: item.v, value: item.sub, ...(item.tone === 'cause' ? { result: item.result } : {}) })) },
    batchCase: { ...batchCase, six, result, reportIdentity: { code: report.code, batch: report.batch, docNo: report.docNo } },
  }
}

function scenarioSix(original) {
  const supplied = {
    자재: { v: '혼합분말', sub: '재현시험 초기 수분 3.0%', result: 'R1', tone: 'cause' },
    방법: { v: '개방 대기 25분', sub: '개방·밀폐 대기 재현시험 비교', result: 'R1', tone: 'cause' },
    환경: { v: '상대습도 58%', sub: '승인 범위 40~60% 이내', result: 'R1', tone: 'cause' },
  }
  return original.map(item => ({ ...item, ...(item.result.startsWith('R') ? { result: '관측 자료', tone: 'plain' } : {}), ...supplied[item.m] }))
}

function scenarioReport(original, six) {
  const source = capaRcaPreview(original)
  const sections = source.sections.map(section => {
    if ([1, 2].includes(section.no)) return original.sections.find(item => item.no === section.no)
    if (section.no === 3) return { ...section, filled: true, rows: six.map(item => ({ k: item.m, v: `${item.v}. ${item.sub}. ${item.result}`, kind: 'record' })) }
    if (section.no !== 4) return section
    return { ...section, rows: section.rows.filter(row => row.k !== 'R2').map(row => {
      const cause = capaPlan.causes.find(item => row.k === `${item.id} 근본원인`)
      return cause ? { ...row, cause: cause.reference } : row
    }) }
  })
  return { ...original, sections, unconfirmed: sections.filter(section => !section.rows.length || section.filled === false).length }
}
