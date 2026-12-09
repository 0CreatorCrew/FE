import { reportListFilterOptions } from './reportListFilterOptions'
import { reportListStatusLabel } from './reportListStatus'
import { INCIDENT_DISPLAY_STATUSES } from './incidentQuery'

export function incidentStatusFilter() {
  const filter = reportListFilterOptions([]).find(option => option.key === 'status')
  return { ...filter, values: filter.values.filter(option => Object.hasOwn(INCIDENT_DISPLAY_STATUSES, option.label)) }
}
export function incidentFilterChange({ key, values }) {
  if (key !== 'status') return { [key]: [...values] }
  const statuses = values.map(reportListStatusLabel).filter(value => Object.hasOwn(INCIDENT_DISPLAY_STATUSES, value))
  return { display_status: [...new Set(statuses)], status: [] }
}
// 카드가 지정한 서버 상태 부분집합은 실제 요청에 보존하고 필터 표시에서만 같은 업무 항목으로 묶는다.
export function incidentFilterValues(query) {
  return { ...query, status: incidentStatusFilter().values.map(option => option.value)
    .filter(value => query.display_status.includes(reportListStatusLabel(value)) ||
      INCIDENT_DISPLAY_STATUSES[reportListStatusLabel(value)].some(status => query.status.includes(status))) }
}
