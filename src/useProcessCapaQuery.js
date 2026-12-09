import { computed, ref, watch } from 'vue'
import { auth } from './auth'
import { api } from './api'
import { ROLE } from './role'
import { useCapaQueryLoad } from './useCapaQuery'
import { processCapaReference, matchProcessCapaDocument, processCapaBack, processCapaDashboard } from './capaProcessQuery'

const READERS = { capa: 'capaReport', effectiveness: 'capaEffectiveness', completion: 'completionReport' }
export function useProcessCapaQuery(route, kind) {
  const process = computed(() => route.meta.processCapaQuery === kind)
  const turn = ref(0)
  const scope = computed(() => {
    if (!process.value || auth.user?.role !== ROLE.PROCESS || auth.status !== 'ready' || auth.recoverable || auth.pending || auth.reloading) return ''
    const owner = [auth.user.personId, auth.user.role, auth.version()]
    try {
      const target = processCapaReference(route, window.history.state ?? {}, auth.user.personId, kind)
      return JSON.stringify([target.id, target.code, target.batch, target.docNo, ...owner])
    } catch { return JSON.stringify(['invalid', String(route.params.incidentId), ...owner]) }
  })
  watch(scope, () => { turn.value++ }, { flush: 'sync' })
  const reference = computed(() => {
    if (!scope.value) return null
    try { return processCapaReference(route, window.history.state ?? {}, auth.user.personId, kind) }
    catch { return null }
  })
  const load = useCapaQueryLoad(computed(() => scope.value ? [scope.value, turn.value] : null), async signal => {
    const target = processCapaReference(route, window.history.state ?? {}, auth.user.personId, kind)
    return matchProcessCapaDocument(await api[READERS[kind]](target.id, { signal }), target)
  })
  return { ...load, process, back: computed(() => processCapaBack(load.data.value, reference.value)),
    dashboard: computed(() => processCapaDashboard(load.data.value, route.query)),
    form: computed(() => ({ ...load.data.value?.evaluation, reason: '공정 엔지니어는 읽기 전용으로 조회합니다.' })),
    readOnly: computed(() => true), inputLocked: computed(() => true), saveDisabled: computed(() => true), approveDisabled: computed(() => true),
    edit: () => false, save: () => false, complete: () => false }
}
