// 제출본은 초안과 별도로 보관한다. 저장소는 api.js가 넘기므로 순수 자료 처리와 저장 실패를 따로 검증할 수 있다.
const copy = (value) => JSON.parse(JSON.stringify(value))
const KEY = 'yield-rca-submissions'
export const submissionKey = ({ code, batch, docNo }) => JSON.stringify([String(code), String(batch), docNo])
export const submissionPath = (s) => `/qa/reports/${s.report.code}/${s.report.batch}/${encodeURIComponent(s.report.docNo)}/${encodeURIComponent(s.id)}`

// 초기 자료를 저장소에 쓰지 않는다. 같은 문서는 사용자가 보관한 전송 당시 본문이 우선이다.
export function mergeSubmissions(initial, saved) {
  const byDocument = new Map(initial.map((s) => [submissionKey(s.report), s]))
  for (const s of saved) byDocument.set(submissionKey(s.report), s)
  return copy([...byDocument.values()])
}

export function findSubmission(items, identity) {
  return copy(items.find((s) => submissionKey(s.report) === submissionKey(identity) && s.id === identity.submission) ?? null)
}

function validReport(report) {
  return Boolean(
    report?.code &&
    report.batch &&
    typeof report.docNo === 'string' &&
    report.docNo &&
    Array.isArray(report.sections) &&
    report.sections.length &&
    report.sections.every((s) => Array.isArray(s?.rows) && s.rows.every((r) => typeof r?.k === 'string' && ['string', 'number'].includes(typeof r.v))),
  )
}

function readItems(storage) {
  const items = JSON.parse(storage.getItem(KEY) || '{}')
  const valid =
    items &&
    !Array.isArray(items) &&
    typeof items === 'object' &&
    Object.entries(items).every(
      ([key, s]) => typeof s?.id === 'string' && s.id && validReport(s.report) && key === submissionKey(s.report) && (!s.incident || validReport(s.incident)),
    )
  if (!valid) throw new Error('제출본 저장소를 읽지 못했습니다')
  return items
}

export function createSubmissionStore(storage) {
  return {
    save(report, incident, id) {
      if (!validReport(report)) throw new Error('제출할 보고서 정보가 없습니다')
      const items = readItems(storage),
        key = submissionKey(report)
      if (items[key]) return copy(items[key]) // 재제출은 이번 범위 밖이며 같은 문서의 중복 전송은 기존 제출 건을 돌려준다
      const sameCase = incident && String(incident.code) === String(report.code) && String(incident.batch) === String(report.batch)
      const { analysis, ...body } = report
      if (analysis && (String(analysis.code) !== String(report.code) || String(analysis.batch) !== String(report.batch))) throw new Error('제출본과 분석의 제품·배치가 일치하지 않습니다')
      const saved = { id, source: 'local-submission', report: copy(body), incident: sameCase ? copy(incident) : null, evidence: null, ...(analysis ? { analysis: copy(analysis) } : {}) }
      items[key] = saved
      storage.setItem(KEY, JSON.stringify(items)) // 실패하면 메모리나 전송 완료 상태도 바꾸지 않는다
      return copy(saved)
    },
    get(identity) {
      const saved = readItems(storage)[submissionKey(identity)]
      return saved && saved.id === identity.submission ? copy(saved) : null
    },
    list() {
      return copy(Object.values(readItems(storage)))
    },
    reset() {
      storage.removeItem(KEY)
    },
  }
}

export async function saveAndMarkSent(report, save, state) {
  const submitted = await save(copy(report))
  state.sent = true
  return submitted
}
