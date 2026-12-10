export function capaEvidenceIdentity(result, evidence) {
  if (!Number.isSafeInteger(result?.incident_id) || result.incident_id <= 0 || !result.evidence?.some(item => item.ref === evidence?.ref && item.kind === evidence.kind)) throw new Error('현재 사건의 근거 자료가 아닙니다')
  if (evidence.kind === 'rca_report' && evidence.ref === `rca:${result.incident_id}`) return { kind: 'rca', incidentId: result.incident_id, code: result.product_code, batch: result.batch_no }
  const match = /^br_step:([^:]+):([1-9]\d*)(:loss)?$/.exec(evidence.ref ?? '')
  if (match && ['batch_record','loss_record'].includes(evidence.kind) && (evidence.kind === 'loss_record') === !!match[3]) return { kind: 'batch', code: result.product_code, batch: match[1], step: Number(match[2]) }
  throw new Error('이 근거의 원문 조회 계약을 확인하지 못했습니다')
}

export function capaEvidenceDocument(result, evidence) {
  let identity = {}
  try { identity = capaEvidenceIdentity(result, evidence) } catch { /* 조회 오류는 개별 LoadFail에서 표시한다. */ }
  const point = result.yield_chart?.find(row => row.batch_no === identity.batch)
  const rows = [{ label: '대상 사건', value: `Code ${result.product_code}, Batch ${result.batch_no}` },
    { label: 'CAPA 문서', value: result.capa_no }, { label: '대상 배치', value: identity.batch ?? result.batch_no }]
  const values = evidence.kind === 'batch_record' && point ? [{ label: '수율 (%)', value: point.yield_pct ?? '기록 없음' }, { label: '수율 하한 (%)', value: point.yield_lower_limit ?? '기록 없음' }] : []
  return { id: evidence.ref, title: evidence.label,
    subtitle: `Code ${result.product_code}, Batch ${identity.batch ?? result.batch_no} / ${result.capa_no}`,
    sections: [{ no: 1, title: '조치 정보', body: [{ rows }] },
      { no: 2, title: evidence.label, body: [...(values.length ? [{ rows: values }] : []),
        ...(evidence.detail ? [{ rows: [{ label: '기록 내용', value: evidence.detail }] }] : [])] }] }
}
