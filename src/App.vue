<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Toast from './components/Toast.vue'
import { toast } from './toast'
import { clock } from './clock'

const route = useRoute()
const menu = computed(() => route.meta.menu)
const index = computed(() => Math.max(0, ['monitoring', 'reports', 'rca'].indexOf(menu.value)))
// 물방울이 옮겨 가는 동안만 늘어나는 움직임을 건다
const moving = ref(false)
watch(index, () => {
  moving.value = false
  requestAnimationFrame(() => {
    moving.value = true
  })
})
const router = useRouter()
function resetAll() {
  router.push('/monitoring')
  toast.show('ok', '처음 상태로 되돌렸습니다')
}
</script>

<template>
  <div class="shell">
    <aside class="side">
      <div class="brand"><i aria-hidden="true"></i>SK AX</div>
      <p class="service"><span>수율 분석</span><b>AI Agent</b></p>
      <p class="when"><time class="num">{{ clock.date }}</time><b class="num">{{ clock.time }}</b></p>
      <nav>
        <span v-if="menu" class="blob" :class="{ moving }" :style="{ '--i': index }" aria-hidden="true" @animationend="moving = false"></span>
        <RouterLink to="/monitoring" :class="{ on: menu === 'monitoring' }">
          <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M1 1v16h16" /><path d="M4 12l4-5 3 3 5-6" /></svg>
          수율 대시보드
        </RouterLink>
        <RouterLink to="/reports" :class="{ on: menu === 'reports' }">
          <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 1h8l4 4v12H3z" /><path d="M6 9h6M6 12h6" /></svg>
          보고서 관리
        </RouterLink>
        <RouterLink to="/rca" :class="{ on: menu === 'rca' }">
          <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="7" cy="7" r="5.5" /><path d="M11.5 11.5L17 17" /></svg>
          RCA 분석
        </RouterLink>
      </nav>
      <div class="me">
        <div class="who">
          <span class="avatar">유</span>
          <div><b>유경모</b><small>공정 엔지니어</small></div>
        </div>
        <button type="button" @click="resetAll">
          <svg width="17" height="16" viewBox="0 0 17 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 1H1v14h5M5 8h11M12 4l4 4-4 4" /></svg>
          로그아웃
        </button>
      </div>
    </aside>

    <div class="main">
      <RouterView :key="route.path" />
    </div>

    <Toast />
  </div>
</template>
