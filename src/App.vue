<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import NotificationCenter from './components/NotificationCenter.vue'
import Toast from './components/Toast.vue'
import Alarm from './components/Alarm.vue'
import { alarm } from './alarm'
import RcaHistory from './components/RcaHistory.vue'
import { agent } from './agent'
import { runs } from './runs'
import { capa } from './capa'
import { drafts } from './drafts'
import { toast } from './toast'
import { flow } from './flow'
import { clock } from './clock'
import { notify } from './notify'
import { similar } from './similar'
import { api } from './api'

const route = useRoute()
const qa = computed(() => Boolean(route.meta.qa))
const menu = computed(() => route.meta.menu)
// 사이트를 열면 처음 들어온 수율 일탈을 화면 한가운데에 크게 알린다
if (!qa.value) alarm.arm()
const index = computed(() => Math.max(0, ['monitoring', 'reports', 'rca'].indexOf(menu.value)))
// 물방울이 옮겨 가는 동안만 늘어나는 움직임을 건다
const moving = ref(false)
watch(index, () => { moving.value = false; requestAnimationFrame(() => { moving.value = true }) })
const router = useRouter()
// 처음으로 되돌린다: 도는 분석과 분석 기록, CAPA 요청, 승인, 지운 알림, 닫은 알림 창, 고른 유사 사례, 펼친 배치 카드까지
const fresh = ref(0)
// 수율 대시보드는 탭을 옮겨도 그대로 두고, 그 밖의 화면은 주소의 모양이나 배치 번호가 바뀌면 새로 만든다(탭만 바뀔 때는 그대로)
const viewKey = computed(() => {
  if (menu.value === 'monitoring') return (qa.value ? 'qa-' : '') + 'monitoring' + fresh.value
  return qa.value ? route.path + fresh.value : (route.matched[0]?.path ?? route.path) + (route.params.batch ?? '')
})
function resetAll() {
  try { api.resetQaSubmissions() } catch { return toast.show('fail', '제출본 저장소를 비우지 못했습니다') }
  agent.stop()
  runs.reset()
  runs.load() // 옆 메뉴의 분석 기록은 다시 만들어지지 않으므로 여기서 다시 받는다
  capa.reset()
  drafts.reset()
  flow.reset()
  Object.assign(similar, { no: null, shut: false })
  notify.loaded = false // 알림을 다시 받게 한 뒤에 알림 창을 다시 건다
  alarm.reset()
  fresh.value++ // 수율 대시보드를 새로 그려 펼친 카드와 고른 제품을 비운다
  router.push(qa.value ? '/qa/reports' : '/monitoring')
  toast.show('ok', '처음 상태로 되돌렸습니다')
}
</script>

<template>
  <div class="shell" :class="{ 'app-qa': qa }">
    <aside class="side">
      <div class="brand"><i aria-hidden="true"></i>SK AX</div>
      <p class="service"><span>수율 분석</span><b>AI Agent</b></p>
      <p class="when"><time class="num">{{ clock.date }}</time><b class="num">{{ clock.time }}</b></p>
      <nav>
        <span v-if="menu" class="blob" :class="{ moving }" :style="{ '--i': index }" aria-hidden="true" @animationend="moving = false"></span>
        <RouterLink :to="qa ? '/qa/monitoring' : '/monitoring'" :class="{ on: menu === 'monitoring' }">
          <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M1 1v16h16" /><path d="M4 12l4-5 3 3 5-6" /></svg>
          수율 대시보드
          <span v-if="!qa && !flow.confirmed && menu !== 'monitoring'" class="dot" aria-label="할 일 있음"></span>
        </RouterLink>
        <RouterLink :to="qa ? '/qa/reports' : '/reports'" :class="{ on: menu === 'reports' }">
          <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 1h8l4 4v12H3z" /><path d="M6 9h6M6 12h6" /></svg>
          보고서 관리
          <span v-if="!qa && flow.analysed && !flow.sent && menu !== 'reports'" class="dot" aria-label="할 일 있음"></span>
        </RouterLink>
        <RouterLink v-if="!qa" to="/rca" :class="{ on: menu === 'rca' }">
          <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="7" cy="7" r="5.5" /><path d="M11.5 11.5L17 17" /></svg>
          RCA 분석
        </RouterLink>
        <span v-if="qa" class="app-qa-unavailable" aria-disabled="true"><svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="7" cy="7" r="5.5" /><path d="M11.5 11.5L17 17" /></svg>CAPA 분석</span>
      </nav>
      <!-- RCA 분석 메뉴 아래: 분석이 있는 배치가 한 줄씩. 어느 화면에서나 보인다 -->
      <RcaHistory v-if="!qa" :batch="menu === 'rca' && route.params.batch ? Number(route.params.batch) : null" />
      <div class="me">
        <div class="who">
          <span class="avatar">{{ qa ? 'Q' : '유' }}</span>
          <div><b>{{ qa ? 'QA 담당자' : '유경모' }}</b><small>{{ qa ? '품질보증팀' : '공정 엔지니어' }}</small></div>
        </div>
        <button type="button" @click="resetAll">
          <svg width="17" height="16" viewBox="0 0 17 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 1H1v14h5M5 8h11M12 4l4 4-4 4" /></svg>
          로그아웃
        </button>
      </div>
    </aside>

    <div class="main">
      <RouterView :key="viewKey" />
    </div>

    <NotificationCenter v-if="!qa" />
    <Toast />
    <Alarm v-if="!qa" />
  </div>
</template>

<style scoped>
.app-qa-unavailable { gap: var(--space-12); display: flex; align-items: center; height: var(--btn-h-lg); padding: 0 var(--space-16); color: var(--text-secondary); font-size: var(--font-17); }
</style>
