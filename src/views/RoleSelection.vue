<script setup>
import BubbleButton from '../components/BubbleButton.vue'
import { onBeforeUnmount, ref } from 'vue'
import { isNavigationFailure, useRouter } from 'vue-router'
import { auth, AUTH_STATE } from '../auth'
import { useLoad } from '../api'
import LoadFail from '../components/LoadFail.vue'
import { roleInfo } from '../role'

const router = useRouter()
const username = ref(''), password = ref('')
const error = ref(''), submitting = ref(false)
const { loading } = useLoad(() => auth.ensure(), { sk: false })
const retrySession = () => auth.ensure(true)
let active = true
onBeforeUnmount(() => { active = false; password.value = '' })

async function submit() {
  if (submitting.value || auth.pending || auth.reloading) return
  error.value = ''
  if (!username.value.trim() || !password.value) {
    error.value = '아이디와 비밀번호를 입력해 주세요.'
    return
  }
  submitting.value = true
  try {
    const result = await auth.login({ username: username.value, password: password.value })
    if (!active || !result) return
    const failure = await router.replace(roleInfo(result.role).start)
    if (isNavigationFailure(failure)) error.value = '화면을 열지 못했습니다. 다시 로그인해 주세요.'
  } catch (cause) {
    if (active) error.value = cause.message || '로그인하지 못했습니다. 다시 시도해 주세요.'
  } finally {
    password.value = ''
    submitting.value = false
  }
}
</script>

<template>
  <main class="rselect">
    <section class="card rselect-card" aria-labelledby="rselect-title">
      <div class="brand"><i aria-hidden="true"></i>SK AX</div>
      <h1 id="rselect-title">로그인</h1>
      <p v-if="loading || auth.status === AUTH_STATE.CHECKING" class="rselect-status" role="status">로그인 상태 확인 중</p>
      <LoadFail v-else-if="auth.status === AUTH_STATE.ERROR" @retry="retrySession" />
      <form v-if="!loading" class="rselect-form" novalidate :aria-busy="submitting" @submit.prevent="submit">
        <div class="rselect-field">
          <label for="rselect-username">아이디</label>
          <input id="rselect-username" v-model="username" name="username" type="text" autocomplete="username" required :disabled="submitting || auth.pending || auth.reloading" :aria-describedby="error || auth.error ? 'rselect-error' : undefined">
        </div>
        <div class="rselect-field">
          <label for="rselect-password">비밀번호</label>
          <input id="rselect-password" v-model="password" name="password" type="password" autocomplete="current-password" required :disabled="submitting || auth.pending || auth.reloading" :aria-describedby="error || auth.error ? 'rselect-error' : undefined">
        </div>
        <p v-if="error || auth.error" id="rselect-error" class="rselect-error" role="alert">{{ error || auth.error }}</p>
        <BubbleButton type="submit" :disabled="submitting || auth.pending || auth.reloading">{{ submitting ? '로그인 중' : '로그인' }}</BubbleButton>
      </form>
    </section>
  </main>
</template>

<style scoped>
.rselect { flex: 1; display: grid; place-items: center; padding: var(--space-24); }
.rselect-card { width: 100%; max-width: 480px; display: grid; gap: var(--space-24); padding: var(--space-24); border-radius: var(--radius-24); }
.rselect-card h1 { font-size: var(--font-24); color: var(--text-primary); }
.rselect-status { min-height: var(--btn-h-lg); color: var(--text-primary); font-size: var(--font-14); }
.rselect-form { display: grid; gap: var(--space-16); }
.rselect-field { display: grid; gap: var(--space-8); color: var(--text-primary); font-size: var(--font-14); }
.rselect-field input { width: 100%; min-width: 0; height: var(--btn-h-lg); padding: 0 var(--space-12); border: 1px solid var(--border-control); border-radius: var(--radius-12); background: var(--surface-card); color: var(--text-primary); font-size: var(--font-16); }
.rselect-field input:focus-visible { outline: 2px solid var(--action-primary); outline-offset: 2px; }
.rselect-error { color: var(--status-danger-strong); font-size: var(--font-14); }
</style>
