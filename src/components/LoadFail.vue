<script setup>
// 불러오기가 실패했을 때 스켈레톤 자리에 보이는 안내. 받은 오류의 코드에 맞춰 글과 단추가 바뀐다(oops.js).
// 화면을 못 보여 주는 실패(500번대, 서버에 닿지 못함, 403, 404)는 얼굴과 함께 본문에 남기고,
// 잠깐 그런 실패(401, 408, 429, 그 밖의 400번대)는 까닭을 토스트로 알리고 본문에는 한 줄과 단추만 둔다.
// 좁은 자리(알림 센터, 검토 의견)는 plain으로 언제나 한 줄만 쓴다
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import OopsFace from './OopsFace.vue'
import { ACT, LABEL, PLAIN, WHERE, oopsFor } from '../oops'
import { toast } from '../toast'
import { LOGIN_PATH, role, roleInfo } from '../role'

const props = defineProps({
  error: { type: null, default: null }, // 잡은 오류. 없으면 보통 안내
  plain: { type: Boolean, default: false },
})
const emit = defineEmits(['retry'])
const route = useRoute()
const router = useRouter()
const start = computed(() => roleInfo(role.value)?.start ?? '/')
const tip = computed(() => {
  const found = oopsFor(props.error, globalThis.navigator?.onLine !== false)
  // 이미 첫 화면에 있으면 "첫 화면으로"가 아무 일도 하지 않는다. 그때는 다시 불러오기를 준다
  return found.act === ACT.HOME && route.path === start.value ? { ...found, act: ACT.RETRY } : found
})
const brief = computed(() => tip.value.where === WHERE.TOAST)
// 토스트가 사라진 뒤에도 단추가 왜 "다시 로그인"인지 알 수 있게, 로그인이 풀린 경우만 까닭을 본문에도 남긴다
const line = computed(() => (brief.value && tip.value.act !== ACT.LOGIN ? PLAIN : tip.value.line))
// 본문 한 줄이 이미 같은 글이면(401, 표에 없는 400번대) 토스트로 한 번 더 말하지 않는다
watch(() => props.error, () => { if (brief.value && tip.value.line !== line.value) toast.once('fail', tip.value.line) }, { immediate: true })
function act() {
  if (tip.value.act === ACT.HOME) return router.push(start.value)
  if (tip.value.act !== ACT.LOGIN) return emit('retry')
  try {
    role.clear()
  } catch {
    /* 지우지 못해도 로그인 화면으로 보낸다 */
  }
  router.replace(LOGIN_PATH)
}
</script>

<template>
  <p v-if="plain || brief" class="loadfail" role="alert">{{ line }}<button type="button" class="btn small" @click="act">{{ LABEL[tip.act] }}</button></p>
  <div v-else class="loadfail" role="alert">
    <OopsFace :code="tip.code" :line="tip.line" :face="64"><button type="button" class="btn small" @click="act">{{ LABEL[tip.act] }}</button></OopsFace>
  </div>
</template>

<style scoped>
.loadfail { margin: 0; display: flex; align-items: center; justify-content: center; gap: var(--space-16); min-height: 160px; padding: var(--space-24); border-radius: var(--radius-24); background: var(--surface-card); font-size: var(--font-15); color: var(--text-secondary); }
</style>
