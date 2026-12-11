import { CAPA_STATE, capaIdentity } from './qaCapa'
import { reviewKey } from './reviews'
import { hasCapaResult } from './qaCapaResult'
import { isCapaEvaluationCompleted } from './qaCapaEvaluation'

// 참고 문서 표시와 보관된 실행 계획을 분리해 저장 자료를 소급 변경하지 않는다.
export const capaDisplayPlan = (record) => record?.referencePlan ?? record?.plan
// 승인 RCA 열람은 계획의 참고 문서가 아니라 해당 제출 당시 본문을 우선한다.
export const capaRcaReport = (record) => record?.source?.report ?? capaDisplayPlan(record)?.rcaPreview
// 두 화면은 요청 시작이 아니라 저장된 업무 상태로 버튼 표시를 결정한다.
export function capaApprovalButton(state) {
  const status = state.record?.status, active = status === CAPA_STATE.ACTIVE, received = hasCapaResult(state.record)
  const completed = isCapaEvaluationCompleted(state.record)
  return {
    visible: !completed && (status === CAPA_STATE.READY || active),
    label: completed ? '' : received ? '유효성 평가' : active ? '조치 중' : '승인하기',
    primary: !completed && (status === CAPA_STATE.READY || received),
    disabled: completed || (!received && status !== CAPA_STATE.READY) || !!state.processing || !!state.loading || !!state.error,
  }
}
export function capaCauses(record) {
  const plan = capaDisplayPlan(record)
  const causes = Array.isArray(plan?.causes)
    ? plan.causes
    : plan?.root
      ? [{ ...plan.root, actions: plan.actions ?? [], documents: plan.documents ?? [], similar: plan.similar }]
      : []
  // CAPA 자료 부족(missing)은 실제 원인을 지울 이유가 아니다. 명시적인 빈 양식 자리만 제외한다.
  return causes.filter((cause) => cause?.id && cause.placeholder !== true)
}
export function selectedCapaCause(record, selected) {
  const causes = capaCauses(record)
  return selected == null ? (causes[0] ?? null) : (causes.find((c) => c.id === selected) ?? null)
}
// id는 기존 CA/PA 유형, actionId는 개별 조치 식별자다. 원인에 연결된 조치 안에서만 묶는다.
export function capaActionGroups(cause) {
  return ['CA', 'PA'].map((type) => ({
    type,
    actions: (cause?.actions ?? []).filter((action) => action.id === type).map((action) => ({ ...action, key: action.actionId ?? action.id })),
  })).filter((group) => group.actions.length)
}
export function expandedCapaCauses(record, value) {
  const ids = value === '1' ? ['R1'] : typeof value === 'string' ? value.split(',') : []
  return capaCauses(record)
    .filter((c) => ids.includes(c.id))
    .map((c) => c.id)
}
export function selectCapaCauseQuery(query, id) {
  return { ...query, capaCause: id, capaSimilar: undefined, capaSimilarShut: undefined, capaDoc: undefined, capaDocSection: undefined, capaPreview: undefined }
}
export function toggleCapaCauseQuery(record, query, id) {
  if (!capaCauses(record).some((c) => c.id === id)) return query
  const expanded = expandedCapaCauses(record, query.capaRoot)
  const next = expanded.includes(id) ? expanded.filter((value) => value !== id) : [...expanded, id]
  return { ...query, capaRoot: next.join(',') || undefined }
}

const parseEvidenceQuery = (value) => {
  try { return typeof value === 'string' ? JSON.parse(value) : null } catch { return null }
}

export function capaEvidenceState(record, query = {}) {
  const cause = selectedCapaCause(record, query.capaCause)
  const scope = record?.identity && cause ? JSON.stringify([record.real ? [record.incidentId, record.identity.code, record.identity.batch, record.identity.docNo] : reviewKey(record.identity), cause.id]) : null
  const documents = cause?.documents ?? []
  // 기존 id는 문서 종류로도 쓰인다. 같은 문서를 인용한 별도 근거는 위치·발췌로 구분한다.
  const items = documents.map((doc) => ({
    ...doc,
    key: documents.filter((item) => item.id === doc.id).length === 1 ? doc.id : JSON.stringify([doc.id, doc.location, doc.quote, doc.label]),
  }))
  const expanded = parseEvidenceQuery(query.capaDoc), preview = parseEvidenceQuery(query.capaPreview)
  return {
    scope,
    items,
    expanded: scope && expanded?.scope === scope && Array.isArray(expanded.keys) ? items.filter((item) => expanded.keys.includes(item.key)).map((item) => item.key) : [],
    preview: scope && preview?.scope === scope ? items.find((item) => item.key === preview.key) : undefined,
  }
}

export function toggleCapaEvidenceQuery(record, query, key) {
  const state = capaEvidenceState(record, query)
  if (!state.scope || !state.items.some((item) => item.key === key)) return query
  const keys = state.expanded.includes(key) ? state.expanded.filter((id) => id !== key) : [...state.expanded, key]
  return { ...query, capaDoc: keys.length ? JSON.stringify({ scope: state.scope, keys }) : undefined }
}

export function capaDocumentSection(document, selected) {
  const sections = document?.sections ?? []
  return sections.find((section, index) => String(section.no ?? index) === selected) ?? sections.find(section => section.no === 1) ?? sections[0]
}

export function previewCapaEvidenceQuery(record, query, key) {
  const state = capaEvidenceState(record, query)
  if (!state.scope || !state.items.some((item) => item.key === key)) return query
  return { ...query, capaPreview: JSON.stringify({ scope: state.scope, key }), capaDocSection: state.preview?.key === key ? query.capaDocSection : state.items.find(item => item.key === key)?.startSection?.toString() }
}
export function hasStartedCapa(request, record) {
  return !!request && !!record?.identity && Object.values(CAPA_STATE).includes(record.status) && reviewKey(capaIdentity(request)) === reviewKey(record.identity)
}
export function preservedCapaCause(record, id) {
  const stored = record?.plan?.causes ?? record?.plan?.progress ?? []
  const old = stored.find((c) => c.id === id && !c.missing)
  const analysis = record?.source?.analysis?.result?.cards?.find((c) => c.id === id)
  return [
    ...(old && record.referencePlan ? [{ source: '보관된 CAPA 계획의 이전 표시 자료', text: old.title ?? old.name }] : []),
    ...(analysis ? [{ source: '제출 당시 분석 스냅샷', text: analysis.name ?? analysis.title }] : []),
  ].filter((item) => item.text)
}
