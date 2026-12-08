import { reportListStatusOptions } from './reportListStatus'

const INCIDENT_TYPES = ['수율 일탈', '이상 추세']

export function reportListFilterOptions(products, { statusKey = 'status', productPrefix = 'Code ' } = {}) {
  return [
    { key: 'type', label: '사건 유형', cols: 1, values: INCIDENT_TYPES.map(value => ({ value, label: value })) },
    { key: 'code', label: '제품', cols: 3, values: products.map(code => ({ value: `${productPrefix}${code}`, label: `Code ${code}` })) },
    { key: statusKey, label: '상태', cols: 3, values: reportListStatusOptions() },
  ]
}
