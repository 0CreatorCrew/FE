<script setup>
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { role, roleInfo, ROLE_OPTIONS } from '../role'

const router = useRouter()
const error = ref(''), selecting = ref(false)
async function choose(value) {
  if (selecting.value) return
  selecting.value = true
  error.value = ''
  try {
    role.choose(value)
    await router.replace(roleInfo(value).start)
  } catch {
    error.value = '역할을 선택하지 못했습니다. 탭 저장소 사용 설정을 확인한 뒤 다시 시도해 주세요.'
  } finally { selecting.value = false }
}
</script>

<template>
  <main class="rselect">
    <section class="card rselect-card" aria-labelledby="rselect-title">
      <div class="brand"><i aria-hidden="true"></i>SK AX</div>
      <h1 id="rselect-title">사용자 역할 선택</h1>
      <div class="rselect-options" role="group" aria-labelledby="rselect-title">
        <button v-for="option in ROLE_OPTIONS" :key="option.value" class="btn btn-lg" type="button" :disabled="selecting" @click="choose(option.value)">{{ option.label }}</button>
      </div>
      <p v-if="error" class="rselect-error" role="alert">{{ error }}</p>
    </section>
  </main>
</template>

<style scoped>
.rselect { flex: 1; display: grid; place-items: center; padding: var(--space-24); }
.rselect-card { width: 100%; max-width: 480px; display: grid; gap: var(--space-24); padding: var(--space-24); }
.rselect-card h1 { font-size: var(--font-24); color: var(--text-primary); }
.rselect-options { display: grid; gap: var(--space-12); }
.rselect-error { color: var(--status-danger-strong); font-size: var(--font-14); }
</style>
