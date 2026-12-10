import { reportRowDisplayValue } from './reportDatePresentation'
import { RCA_FIELD } from './reportFields'

const empty = '기록 없음'
export const COMPLETION_PDF_TITLE = '완료 보고서'
export const COMPLETION_PDF_SECTIONS = ['발생 및 보고 정보', '발생 및 수율 상세 내용', '근본원인 조사 결과 (RCA)', '조치 및 효과 확인', 'QA 검토 및 종결 상태']
const information = ['발생 일시', '최초 발견 일시', '보고 일시', '보고자', '대상 제품', '배치 번호', '발생 공정', '설비명 (번호)', '발생 유형', '관할 부서']
const detail = ['대상 수율', '비교 배치 / 평균 수율', '수율 차이', '현장 점검 결과', '발생 내용 상세']
const fieldOf = row => row.sourceRef?.field ?? row.k
const item = (section, row) => ({ section, key: row.k, row, label: fieldOf(row) })
const find = (report, no, field) => (report.sections.find(s => s.no === no)?.rows ?? []).filter(r => r.k === field || fieldOf(r) === field).map(r => item(no, r))
function entry(k, parts, fallback = empty) {
  return { k, parts: parts.length ? parts : [{ value: fallback }], v: parts.length ? parts.map(p => parts.length > 1 ? `${p.label}: ${reportRowDisplayValue(p.row)}` : reportRowDisplayValue(p.row)).join('\n') : fallback }
}
function sourceValue(capa, key, fallback) {
  return capa?.source?.source?.incident?.sections.flatMap(s => s.rows).find(row => row.k === key)?.v ?? fallback
}
function basicRows(report, capa) {
  return information.map(key => entry(key, find(report, 1, key), key === '대상 제품'
    ? sourceValue(capa, key, `Code ${report.code}`) : key === '배치 번호' ? sourceValue(capa, key, String(report.batch)) : empty))
}
function rootRows(report) {
  const rows = report.sections.find(s => s.no === 3)?.rows ?? []
  const roots = rows.filter(row => fieldOf(row) === '근본 원인 추적' || [4, 5].includes(row.sourceRef?.section))
  const evidence = rows.filter(row => fieldOf(row) === '데이터/기록 근거' || row.fieldId === RCA_FIELD.RECORDS ||
    ['상세 조사 기록 및 검증 근거', '재현시험 조건', '재현시험 · 개방 대기', '재현시험 · 밀폐 대기', '배치 관측값', '확인된 사실', '작업실 습도', '타정 조건', '설비·설정 기록'].includes(fieldOf(row)))
  return [entry('근본 원인 추적', roots.map(row => item(3, row))), entry('데이터/기록 근거', evidence.map(row => item(3, row)))]
}
function actionRows(report) {
  const rows = report.sections.find(s => s.no === 4)?.rows ?? []
  const actions = rows.filter(row => row.sourceRef || ['시정 및 예방조치 (CAPA)', '시정 및 예방조치 내용'].includes(row.k))
    .filter(row => row.k !== 'RCA 조사 결론' && !['조치 확인일', '조치 완료일', '실제 완료일', '최종 처분 상태', '제품 처분 상태'].includes(fieldOf(row)))
  const disposition = [...find(report, 4, '최종 처분 상태'), ...find(report, 4, '제품 처분 상태'), ...find(report, 2, '제품 처분 상태')]
  return [entry('시정 및 예방조치 (CAPA)', actions.map(row => item(4, row))), entry('조치 확인일', find(report, 4, '조치 확인일')),
    ...(report.completionQaOnly ? [] : [entry('최종 처분 상태', disposition.slice(0, 1))])]
}
// 표시만 PDF 항목에 맞춘다. 각 부분은 원래 절·키·행을 가리켜 저장본과 권한을 보존한다.
export function completionReportPresentation(report, capa) {
  if (!report) return null
  const rows = [basicRows(report, capa), detail.map(key => entry(key, find(report, 2, key))), rootRows(report), actionRows(report),
    [...(report.completionQaOnly ? [entry('최종 처분 상태', find(report, 5, '최종 처분 상태'))] : []),
      entry('QA 검토 의견 및 종결 승인', [...find(report, 5, 'QA 검토 의견 및 종결 승인'), ...find(report, 5, 'QA 최종 검토 의견')].slice(0, 1))]]
  return rows.map((items, index) => ({ no: index + 1, name: COMPLETION_PDF_SECTIONS[index], rows: items }))
}
export function completionVisibleFields(report, capa) {
  return new Set(completionReportPresentation(report, capa)?.flatMap(s => s.rows.flatMap(row => row.parts.filter(p => p.row).map(p => JSON.stringify([p.section, p.key])))))
}
export function completionFieldSection(sections, no, key) {
  return sections?.find(s => s.rows.some(row => row.parts.some(p => p.section === no && p.key === key)))?.no ?? no
}
export function completionReportRaw(sections, title) {
  return [`# ${title}`, '', ...(sections ?? []).flatMap(s => [`## ${s.no}. ${s.name}`, '', '| 항목 | 내용 |', '| --- | --- |', ...s.rows.map(row => `| ${row.k} | ${row.v} |`), ''])]
}
