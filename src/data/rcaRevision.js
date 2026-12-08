import { FIELD, reportFieldPolicy, rowPolicyField } from '../reportFieldPolicy'
import { ROLE } from '../role'

// 실제 모델 호출 전까지 원문을 인용하는 로컬 수정안이다. 의견은 사실이나 새 근거로 취급하지 않는다.
export function mockRcaRevision(request, report) {
  const policy = reportFieldPolicy(report, ROLE.PROCESS, 'rca')
  const fields = report.sections.flatMap(s => s.rows.filter(row => rowPolicyField(policy, s.no, row.k)).map(row => ({ section: s.no, row })))
  const comment = request.review.comment
  const target = fields.find(item => comment.includes(item.row.k))
    ?? fields.find(item => rowPolicyField(policy, item.section, item.row.k) === (/근거|기록|검증/.test(comment) ? FIELD.RECORDS : FIELD.LIMITS))
    ?? fields.at(-1)
  if (!target) return []
  const refs = request.report.sections.flatMap(s => s.rows.filter(row => String(row.v).trim() && row.k !== target.row.k && (s.no === 2 || s.no === 4)).map(row => ({ section: s.no, key: row.k, value: row.v }))).slice(0, 2)
  if (!refs.length) return []
  return [{ section: target.section, key: target.row.k,
    value: `${target.row.v}\n\n검토 의견: ${comment}\n연결된 본문에서 확인한 내용:\n${refs.map(ref => `${ref.key}: ${ref.value}`).join('\n')}`,
    refs }]
}
