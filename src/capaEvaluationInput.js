import { requireCapaIncident } from './capaQueryData'

const PREFIX = 'yield-capa-evaluation-input:'
// 실제 저장 완료 자료가 아니라 인증 재로딩을 견디기 위한 사용자별 미저장 입력이다.
export function createEvaluationInputStore(storage, prefix = PREFIX) {
  const key = id => prefix + requireCapaIncident(id)
  return {
    get: id => JSON.parse(storage.getItem(key(id)) || 'null'),
    keep: (id, record) => record ? storage.setItem(key(id), JSON.stringify(record)) : storage.removeItem(key(id)),
  }
}
