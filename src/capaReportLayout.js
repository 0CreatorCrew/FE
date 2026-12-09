import { reportRowDisplayValue, reportTableDisplayRows } from './reportDatePresentation'
import { FIELD_REVIEW, policyRowReview, policyCellReview } from './reportFieldPolicy'
import { capaTableRowStates } from './capaReportPresentation'

export const CAPA_REPORT_ITEMS = [
  { no: 1, name: 'CAPA 조치 계획', labels: ['CAPA 번호', 'CAPA 책임자', '발생 보고서 번호', '조치 ID', '계획 버전', '작성일', 'RCA 번호', '조치 유형', '연계 원인 / 위험', '조치 내용', '적용 범위', '조치 담당자', '완료기한'] },
  { no: 2, name: '실행 추적 및 이행 확인', labels: ['진행 상태', '상태 갱신일', '실제 완료일', '실행 증빙 참조', '비고'] },
  { no: 3, name: '유효성 평가 및 종결', labels: ['평가 진행일시', '평가 지표 / 방법', '관찰 범위 / 데이터', '관찰기간 / 주기', '사전 합격기준', '평가 결과 / 증빙', '유효성 판정', '평가일', '판정 근거'] },
]
const ALIASES = { '발생보고서': '발생 보고서 번호', '발생보고서 번호': '발생 보고서 번호', '승인 RCA': 'RCA 번호',
  '수율 하한': '사전 합격기준', '평가 근거 요약': '판정 근거', '종합 판정': '유효성 판정',
  '정상 비교 배치': '관찰 범위 / 데이터', '정상 비교 수율': '관찰 범위 / 데이터', '조치 적용 배치': '진행 상태' }
const FIELDS = { 'capa.linkedCause': '연계 원인 / 위험', 'capa.action': '조치 내용', 'capa.scope': '적용 범위',
  'capa.note': '비고', 'capa.method': '평가 지표 / 방법', 'capa.observation': '관찰 범위 / 데이터', 'capa.period': '관찰기간 / 주기',
  'capa.criteria': '사전 합격기준', 'capa.decision': '유효성 판정', 'capa.reason': '판정 근거' }
const FALLBACK = { 1: '조치 내용', 2: '비고', 3: '판정 근거' }
function destination(row, section, report) {
  if (report.capaPlanOnly && row.planLabel) return row.planLabel
  if (section === 2 && row.causeId) return '진행 상태'
  if (row.k.endsWith(' 조치 ID')) return '조치 ID'
  if (row.k.endsWith(' 조치 유형')) return '조치 유형'
  if (row.k.endsWith(' 적용 범위')) return '적용 범위'
  if (row.k.endsWith(' 조치 계획') || row.k.endsWith(' 즉시조치')) return '조치 내용'
  if (row.k.endsWith(' 근본원인')) return '연계 원인 / 위험'
  return ALIASES[row.k] ?? FIELDS[row.fieldId] ?? row.k
}
function tableDestination(table, section) {
  if (section === 1) return '조치 내용'
  if (table.actionColumn >= 0) return '실행 증빙 참조'
  if (table.title === '동일 유지 조건') return '관찰 범위 / 데이터'
  return section === 3 || table.title === '변동 항목' ? '평가 결과 / 증빙' : '비고'
}
function identityRecord(report, row) {
  return row.k === '제품' && row.v === `Code ${report.code}` || row.k === '사건 배치' && row.v === `Batch ${report.batch}` ||
    row.k === '제품 / 사건 배치' && row.v === `Code ${report.code}, Batch ${report.batch}`
}
// 평가 의견과 보고서 검토 의견은 판정 근거가 아니다. 기존 저장값은 별도로 보존한다.
export function capaReasonRow(report) {
  const rows = report?.sections.find(section => section.no === 3)?.rows ?? []
  return rows.find(row => row.k === '판정 근거') ?? rows.find(row => row.k === '평가 근거 요약')
}
// 저장 자료는 그대로 참조하고 표시 항목만 27개로 분류한다. 비교·증빙도 원래 위치 식별자를 유지한다.
export function capaReportLayout(report) {
  if (!report) return []
  const sections = CAPA_REPORT_ITEMS.map(section => ({ no: section.no, name: section.name, items: section.labels.map(label => ({ label, entries: [] })) }))
  const items = new Map(sections.flatMap(section => section.items.map(item => [item.label, item])))
  const allRows = report.sections.flatMap(section => section.rows), reason = capaReasonRow(report)
  const number = allRows.find(row => row.k === 'CAPA 번호'), version = allRows.find(row => row.k === '계획 버전')
  for (const section of report.sections) {
    for (const [index, row] of section.rows.entries()) {
      const combined = row.k === 'CAPA 번호 / 계획 버전' && number && version && row.v === `${number.v} / ${version.v}`
      if (combined || identityRecord(report, row)) continue
      const identity = ['제품', '사건 배치', '제품 / 사건 배치', 'CAPA 번호 / 계획 버전'].includes(row.k)
      const label = identity ? 'CAPA 번호' : destination(row, section.no, report)
      const item = items.get(label) ?? items.get(FALLBACK[section.no])
      if (item.label === '판정 근거' && row !== reason) continue
      const caption = item.label === '판정 근거' ? item.label : ['발생보고서', '발생보고서 번호', '승인 RCA', '수율 하한'].includes(row.k) ? item.label : row.label ?? row.k
      item.entries.push({ kind: 'row', section: section.no, index, key: row.k, causeId: item.label === '판정 근거' ? undefined : row.causeId, label: caption, row })
    }
    for (const [index, table] of (section.tables ?? []).entries()) items.get(tableDestination(table, section.no)).entries.push({ kind: 'table', section: section.no, index, table })
  }
  return sections
}
export function capaItemReview(item, report, policy, scope) {
  if (!item.entries.length) return FIELD_REVIEW.NEEDED
  const filled = item.entries.every(entry => {
    if (entry.kind === 'table') {
      const states = entry.table.rows.map((row, ri) => row.map((_, ci) => policyCellReview(report, entry.section, entry.index, ri, ci, policy, scope)))
      return entry.table.rows.length > 0 && capaTableRowStates(entry.table, states).every(state => state === FIELD_REVIEW.FILLED)
    }
    const row = entry.row, required = row.kind !== 'record' || !!row.first?.trim() || !!row.editedFrom?.trim()
    return policyRowReview(row, entry.section, policy, scope) === FIELD_REVIEW.FILLED && !(required && !row.v.trim())
  })
  return filled ? FIELD_REVIEW.FILLED : FIELD_REVIEW.NEEDED
}
export function capaContentBlocks(entries) {
  const blocks = []
  for (const entry of entries) {
    if (entry.kind !== 'row' || !entry.causeId) { blocks.push({ kind: entry.kind, entry }); continue }
    let block = blocks.at(-1)
    if (block?.kind !== 'causes') { block = { kind: 'causes', entries: [] }; blocks.push(block) }
    block.entries.push(entry)
  }
  for (const block of blocks.filter(item => item.kind === 'causes')) block.entries = block.entries.map((entry, index, list) => {
    let end = index + 1
    while (end < list.length && list[end].causeId === entry.causeId) end++
    const first = index === 0 || list[index - 1].causeId !== entry.causeId
    const prefix = entry.label.startsWith(entry.causeId + ' ') ? entry.causeId.length + 1 : 0
    return { ...entry, detailLabel: entry.label.slice(prefix), groupLabel: first ? entry.causeId : null, rowSpan: first ? end - index : 0 }
  })
  return blocks
}
export function capaReportRaw(report, notice = report.notice) {
  const lines = [`# ${report.title}`, [(report.displayDocNo ?? report.docNo), `Code ${report.code}`, `Batch ${report.batch}`].filter(Boolean).join(', '), '']
  if (notice) lines.push(`> ${notice}`, '')
  for (const section of capaReportLayout(report)) {
    lines.push(`## ${section.no}. ${section.name}`, '', '| 항목 | 내용 |', '| --- | --- |')
    for (const item of section.items) {
      const content = []
      for (const entry of item.entries) {
        if (entry.kind === 'row') content.push(`${entry.label === item.label ? '' : entry.label + ': '}${reportRowDisplayValue(entry.row)}`)
        else {
          if (entry.table.title) content.push(entry.table.title)
          content.push(entry.table.columns.join(' | '))
          for (const cells of reportTableDisplayRows(entry.table)) content.push(cells.map(cell => cell && typeof cell === 'object' ? `${cell.text ?? '기록 보기'}${cell.documentId ? ' [' + cell.documentId + (cell.section ? ':' + cell.section : '') + ']' : ''}` : String(cell ?? '')).join(' | '))
        }
      }
      lines.push(`| ${item.label} | ${content.join('\n    ')} |`)
    }
    lines.push('')
  }
  return lines
}
