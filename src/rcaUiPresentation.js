import { causeLabels, RCA_RUN_STATUS } from './rcaReadContract'

// 항목 자신의 판정을 확인한다. 같은 라벨의 다른 가설과 합치지 않는다.
export function confirmedRcaItems(items, reviewField) {
  return items.filter(item => causeLabels([item.id]).length > 0 && item[reviewField] === '채택')
}

// 표시 방식만 고른다. 값·단위와 서버 판정은 변환하지 않는다.
export function rcaCauseValueKind(value) {
  if (value == null) return 'missing'
  const text = String(value)
  return text.length <= 12 && (typeof value === 'number' || /^[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(text)) ? 'number' : 'text'
}

export function rcaStepGroups(snapshot, names = []) {
  const groups = new Map()
  for (const step of snapshot.steps) {
    if (!groups.has(step.stage)) groups.set(step.stage, { stage: step.stage, steps: [] })
    groups.get(step.stage).steps.push(step)
  }
  if (snapshot.run.status === RCA_RUN_STATUS.RUNNING && !groups.has(snapshot.stage)) groups.set(snapshot.stage, { stage: snapshot.stage, steps: [] })
  return [...groups.values()].map(group => ({ ...group,
    label: group.stage === snapshot.stage ? snapshot.stage_label : names[group.stage - 1]?.name ?? `단계 ${group.stage}`,
    current: snapshot.run.status === RCA_RUN_STATUS.RUNNING && group.stage === snapshot.stage,
  }))
}
