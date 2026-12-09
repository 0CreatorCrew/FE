const SPANS = ['0', '3', '6', '12']
const DAY = /^\d{4}-\d{2}-\d{2}$/
export function readYieldSelection(query = {}) {
  const from = typeof query.from === 'string' && DAY.test(query.from) ? query.from : ''
  const to = typeof query.to === 'string' && DAY.test(query.to) ? query.to : ''
  const span = SPANS.includes(query.span) ? Number(query.span) : query.span === 'custom' || from || to ? null : 3
  return { from, to, span }
}
export const yieldSelectionQuery = ({ from, to, span }) => ({ from: from || undefined, to: to || undefined, span: span == null ? 'custom' : String(span) })
