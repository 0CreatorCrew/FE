<script setup>
// 불러오기가 실패했을 때 스켈레톤 자리에 보이는 안내. 받은 오류의 코드에 맞춰 글과 단추가 바뀐다(oops.js).
// 좁은 자리(알림 센터, 검토 의견)는 plain으로 얼굴 없이 한 줄만 쓴다
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import OopsFace from './OopsFace.vue'
import { ACT, LABEL, oopsFor } from '../oops'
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
  <p v-if="plain" class="loadfail" role="alert">{{ tip.line }}<button type="button" class="btn small" @click="act">{{ LABEL[tip.act] }}</button></p>
  <div v-else class="loadfail" role="alert">
    <OopsFace :code="tip.code" :line="tip.line" :face="64"><button type="button" class="btn small" @click="act">{{ LABEL[tip.act] }}</button></OopsFace>
  </div>
</template>

<style scoped>
.loadfail { margin: 0; display: flex; align-items: center; justify-content: center; gap: var(--space-16); min-height: 160px; padding: var(--space-24); border-radius: var(--radius-24); background: var(--surface-card); font-size: var(--font-15); color: var(--text-secondary); }
</style>
