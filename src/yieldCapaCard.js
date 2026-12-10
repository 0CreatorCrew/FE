const modes = new Set((import.meta.env.VITE_API_REAL ?? '').split(',').map(value => value.trim()))
export const REAL_YIELD_CAPA = modes.has('capaReport')
export async function loadYieldCapa(api, card, signal, enabled = REAL_YIELD_CAPA) {
  if (!card) return null
  const stage = card.workflow?.stages?.find(item => item.id === 'capa')
  const id = card.incident?.incident_id
  if (!Number.isSafeInteger(id) || !['current', 'done'].includes(stage?.state)) return card
  const joined = { ...card, capa: null, capaError: null, capaExpected: true }
  if (!enabled) return { ...joined, capaNotice: '실제 CAPA 조회 설정을 확인해 주세요.' }
  try {
    const data = await api.capaReport(id, { signal })
    signal?.throwIfAborted()
    if (data.incident_id !== id || data.report.code !== card.code || data.report.batch !== card.no || data.status !== card.incident.status)
      throw new Error('선택한 배치·사건과 CAPA 보고서 상태가 일치하지 않습니다. 다시 불러와 주세요.')
    joined.capa = data
  } catch (error) {
    if (signal?.aborted || error.status === 401) throw error
    if (error.status === 404 && (card.workflow?.status ?? card.incident.status) === 'CAPA 보고서 작성 중') joined.capaPending = true
    else joined.capaError = error
  }
  return joined
}

export function yieldCapaGroups(data) {
  return data.sections.plan.root_causes.map(cause => ({
    id: cause.label, title: cause.cause_desc,
    groups: ['시정조치', '예방조치'].map(type => ({ type, actions: data.sections.plan.actions
      .filter(action => action.cause_label === cause.label && action.action_type === type)
      .map(action => ({ key: action.action_id, content: action.action_desc })) })).filter(group => group.actions.length),
  }))
}
