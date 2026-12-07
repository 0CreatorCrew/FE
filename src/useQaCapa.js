import { computed, onBeforeUnmount, reactive, watch } from 'vue'
import { api } from './api'
import { role, ROLE } from './role'
import { QA_REVIEW } from './reviews'
import { CAPA_STATE, CAPA_ACTION, capaIdentity, performCapaAction } from './qaCapa'
import { toast } from './toast'
import { qaNotify } from './qaNotify'
import { hasCapaResult } from './qaCapaResult'

export function useQaCapa(request) {
  const state = reactive({ record: null, loading: false, processing: false, error: '' })
  const identity = computed(() => (request.value ? capaIdentity(request.value) : null))
  const enabled = computed(() => role.value === ROLE.QUALITY && request.value?.review?.status === QA_REVIEW.APPROVED)
  let turn = 0,
    operation = 0,
    timer = null
  function schedule() {
    clearTimeout(timer)
    if ([CAPA_STATE.STARTING, CAPA_STATE.RUNNING].includes(state.record?.status)) timer = setTimeout(() => load(false), 700)
    else if (state.record?.status === CAPA_STATE.ACTIVE && !hasCapaResult(state.record)) timer = setTimeout(() => load(false), state.record.mockResultDelivery ? 250 : 30000)
  }
  async function load(clearError = true) {
    clearTimeout(timer)
    const mine = ++turn
    if (!enabled.value) return
    const id = { ...identity.value }
    state.loading = true
    if (clearError) state.error = ''
    try {
      const record = await api.qaCapa(id)
      if (mine !== turn) return
      const arrived = hasCapaResult(record) && record.actionResult.id !== state.record?.actionResult?.id
      state.record = record
      if (arrived) void qaNotify.load()
      schedule()
    } catch (error) {
      if (mine === turn) state.error = error.message || 'CAPA를 불러오지 못했습니다'
    } finally {
      if (mine === turn) state.loading = false
    }
  }
  async function perform(action) {
    if (!enabled.value || state.processing) return false
    const mine = ++turn,
      token = ++operation,
      id = { ...identity.value },
      record = state.record
    clearTimeout(timer)
    state.processing = true
    state.error = ''
    try {
      const result = await performCapaAction(api, id, record, action)
      if (mine !== turn) return false
      state.record = result
      toast.show('ok', action === CAPA_ACTION.APPROVE ? 'CAPA 계획을 승인했습니다' : 'CAPA 분석 요청을 보냈습니다')
      schedule()
      return true
    } catch (error) {
      if (mine === turn) {
        state.error = error.message || 'CAPA 요청에 실패했습니다'
        await load(false)
      }
      return false
    } finally {
      if (token === operation) state.processing = false
    }
  }
  watch(
    [identity, enabled],
    () => {
      ++turn
      ++operation
      clearTimeout(timer)
      Object.assign(state, { record: null, error: '', loading: false, processing: false })
      if (enabled.value) void load()
    },
    { immediate: true },
  )
  onBeforeUnmount(() => {
    ++turn
    ++operation
    clearTimeout(timer)
  })
  return { state, enabled, load, perform }
}
