export const REAL_RCA_READ = import.meta.env.VITE_RCA_READ_API === 'real'
export const RCA_CATEGORIES = [
  { id: 'material', name: '자재' }, { id: 'method', name: '방법' },
  { id: 'measurement', name: '측정' }, { id: 'machine', name: '설비' },
  { id: 'man', name: '인력' }, { id: 'environment', name: '환경' },
]
export const RCA_RUN_STATUS = { RUNNING: 'running', DONE: 'done', FAILED: 'failed', CANCELLED: 'cancelled' }
export const RCA_REVIEW = ['채택', '보류', '기각', '미확인']
export const RCA_CONFIRMATION = ['확인', '추정']
export const RCA_SOURCE_SYSTEMS = ['MES', 'LIMS', 'QMS', '설비 이력', '기타']
export const RCA_CELL_STATUS = ['대기', '5 Why 중', '5 Why 끝', '수율과 견주는 중', '겹치는지 확인 중', '결과']
export const causeLabels = values => values.filter(value => /^R\d+$/.test(value))
export function rcaIncidentId(value) {
  if (!/^[1-9]\d*$/.test(String(value)) || !Number.isSafeInteger(Number(value))) throw new Error('사건 식별자를 확인해 주세요.')
  return Number(value)
}
export function rcaCategory(id) {
  const category = RCA_CATEGORIES.find(item => item.id === id)
  if (!category) throw new Error('6M 범주를 확인해 주세요.')
  return category
}
export const rcaResultPath = (id, quality = false) => `${quality ? '/qa' : ''}/rca/incidents/${rcaIncidentId(id)}`
export const rcaEvidencePath = (id, tab, quality = false) => `${rcaResultPath(id, quality)}/sources/${rcaCategory(tab).id}`
export function rcaResultNotice(result) {
  if (result?.run?.status === RCA_RUN_STATUS.RUNNING) return 'RCA 분석이 진행 중입니다. 분석이 끝난 뒤 다시 불러와 주세요.'
  if (result?.run?.status === RCA_RUN_STATUS.FAILED) return '최근 RCA 분석이 실패했습니다. 완료 결과로 표시할 수 없습니다.'
  if (result?.run?.status === RCA_RUN_STATUS.CANCELLED) return '최근 RCA 분석이 취소됐습니다. 완료 결과로 표시할 수 없습니다.'
  return ''
}
