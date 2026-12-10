export function capaCauseCandidate(label, report, rca, card) {
  if (!report || !rca || rca.incident_id !== report.incident_id || rca.rca_no !== report.sections?.plan?.rca_no ||
    !rca.rca_no || String(rca.batch) !== report.report?.batch || rca.focus?.product_code != null && String(rca.focus.product_code) !== report.report?.code) return null
  if (rca.focus?.product_code == null && (!card?.real || card.incident?.incident_id !== report.incident_id || card.code !== report.report?.code || card.no !== report.report?.batch)) return null
  const candidates = rca.cards?.filter(card => card.label === label)
  if (candidates?.length !== 1) return null
  return candidates[0]
}

export function capaCauseHeading(label, report, rca, card) {
  const candidate = capaCauseCandidate(label, report, rca, card)
  return typeof candidate?.title === 'string' ? candidate.title : ''
}
