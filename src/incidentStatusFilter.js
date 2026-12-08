import { reportListFilterOptions } from './reportListFilterOptions'
import { reportListStatusValue } from './reportListStatus'
import { INCIDENT_STATUS as S } from './incidentQuery'

const SERVER_STATUSES = {
  [S.REVIEW]: [S.REVIEW], [S.RCA_RUNNING]: [S.RCA_RUNNING],
  [S.RCA_REVIEW]: [S.RCA_WRITING, S.RCA_REVIEW], [S.CAPA_RUNNING]: [S.CAPA_RUNNING],
  [S.CAPA_WRITING]: [S.CAPA_WRITING], [S.COMPLETION]: [S.COMPLETION], [S.CLOSED]: [S.CLOSED],
}
export function incidentStatusFilter() {
  const filter = reportListFilterOptions([]).find(option => option.key === 'status')
  return { ...filter, values: filter.values.filter(option => Object.hasOwn(SERVER_STATUSES, option.value)) }
}
export function incidentFilterChange({ key, values }) {
  if (key !== 'status') return { [key]: [...values] }
  const statuses = values.map(reportListStatusValue).flatMap(value => Object.hasOwn(SERVER_STATUSES, value) ? SERVER_STATUSES[value] : [])
  return { status: [...new Set(statuses)] }
}
// 카드가 지정한 서버 상태 부분집합은 실제 요청에 보존하고 필터 표시에서만 같은 업무 항목으로 묶는다.
export function incidentFilterValues(query) {
  return { ...query, status: incidentStatusFilter().values.map(option => option.value)
    .filter(value => SERVER_STATUSES[value].some(status => query.status.includes(status))) }
}
