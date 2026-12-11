<script setup>
import { computed, onMounted, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import NotificationCenter from './components/NotificationCenter.vue'
import Toast from './components/Toast.vue'
import Sk from './components/Sk.vue'
import Alarm from './components/Alarm.vue'
import Ask from './components/Ask.vue'
import { notify } from './notify'
import { alarm } from './alarm'
import { auth, AUTH_STATE, authRouteRedirect } from './auth'
import { qaNotify } from './qaNotify'
import QaNotifications from './components/QaNotifications.vue'
import RcaHistory from './components/RcaHistory.vue'
import { toast } from './toast'
import { crash } from './crash'
import ViewCrash from './components/ViewCrash.vue'
import LoadFail from './components/LoadFail.vue'
import { useAuthRecovery } from './authRecovery'
import { REAL_AUTH } from './authConfig'
import { flow } from './flow'
import { clock } from './clock'
import { role, roleInfo, ROLE, LOGIN_PATH, workspaceVisible } from './role'
import { capaPath, CAPA_MENU_LABEL } from './qaCapa'
import { createAuthenticatedLogout } from './logout'
import { qaViewKey } from './qaReportNavigation'
import { REAL_NOTIFICATIONS } from './notificationConfig'
import { useReportEvents } from './useReportEvents'
import { serverNotifications, useNotificationSession } from './notificationUi'
import SidebarDot from './components/SidebarDot.vue'
import { useSidebarHistory } from './useSidebarHistory'
import logo from './assets/login/sk-ax-logo.png'
import { FACES } from './faces'
import AssetIcon from './components/AssetIcon.vue'
import { welcoming } from './welcome'

const route = useRoute()
const logoutState = reactive({ processing: false, authenticating: false, error: '' })
const selectedRole = computed(() => roleInfo(role.value))
const qa = computed(() => selectedRole.value?.qa ?? false)
const workspace = computed(() => auth.status === AUTH_STATE.READY && (!REAL_AUTH || auth.user?.personId != null)
  && workspaceVisible(role, route) && !auth.pending && !auth.reloading)
const reportListLayout = computed(() => workspace.value && ['/reports', '/qa/reports'].includes(route.path))
const userName = computed(() => auth.user?.name || (auth.user ? '이름 없음' : selectedRole.value?.name))
const menu = computed(() => route.meta.menu)
const qaHistory = useSidebarHistory()
const QA_NOTICE_POLL_MS = 1000
const stopAuthRecovery = useAuthRecovery(auth)
function refreshQaNotices() {
  // 열린 알림을 재조회해 키보드 포커스를 확인 단추로 되돌리지 않는다.
  if (!REAL_NOTIFICATIONS && qaNotify.active && !qaNotify.item && !qaNotify.loading && !qaNotify.processing && !document.hidden) void qaNotify.load()
}
const stopNotifications = REAL_NOTIFICATIONS ? useNotificationSession(auth, serverNotifications, AUTH_STATE.READY) : () => {}
// RCA 제출은 새 알림 대신 사건 상태를 변경한다. 기존 QA 알림의 검토 요청 상태도 갱신한다.
useReportEvents(() => REAL_NOTIFICATIONS && workspace.value && qa.value ? { personId: auth.user?.personId, role: auth.user?.role, version: auth.version() } : null, () => {
  if (workspace.value && qa.value) { void qaHistory.refresh(); if (!serverNotifications.updating) void serverNotifications.load() }
})
let noticeTimer
onMounted(() => {
  window.addEventListener('focus', refreshQaNotices)
  if (!REAL_NOTIFICATIONS) noticeTimer = setInterval(refreshQaNotices, QA_NOTICE_POLL_MS)
})
onBeforeUnmount(() => {
  window.removeEventListener('focus', refreshQaNotices)
  stopAuthRecovery()
  clearInterval(noticeTimer)
  stopNotifications()
})
// 사이트를 열면 처음 들어온 수율 일탈을 화면 한가운데에 크게 알린다
watch(() => role.value, (value) => {
  if (value) logoutState.error = ''
  notify.deactivate()
  if (!value) toast.items = []
}, { immediate: true, flush: 'sync' })
// 실제 사건 조회 위에 다른 mock 사건의 알림과 결과가 겹치지 않게 한다.
watch([() => role.value, () => route.meta.processCapaQuery], ([value, query]) => { alarm.activate(!REAL_NOTIFICATIONS && !query && value === ROLE.PROCESS) }, { immediate: true, flush: 'sync' })
watch([() => role.value, () => route.meta.capaQuery], ([value, query]) => { qaNotify.activate(!REAL_NOTIFICATIONS && !query && value === ROLE.QUALITY) }, { immediate: true, flush: 'sync' })
watch(() => notify.items, items => { if (!REAL_NOTIFICATIONS && role.value === ROLE.PROCESS) alarm.receive(items) })
watch(() => qaNotify.items.map(item => item.id).join(','), () => { if (!REAL_NOTIFICATIONS && workspace.value && qa.value) void qaHistory.refresh() })
const index = computed(() => Math.max(0, ['monitoring', 'reports', qa.value ? 'capa' : 'rca'].indexOf(menu.value)))
const capaMenu = computed(() => {
  if (route.meta.menu === 'capa') return route.fullPath
  const identity = route.params.submission ? route.params : { code: route.query.code, batch: route.query.batch, docNo: route.query.capaRcaDoc, submission: route.query.submission }
  return Object.values(identity).every(Boolean) && identity.docNo && identity.submission ? { path: capaPath(identity), query: route.query } : '/qa/capa'
})
// 물방울이 옮겨 가는 동안만 늘어나는 움직임을 건다
const moving = ref(false)
watch(index, () => { moving.value = false; requestAnimationFrame(() => { moving.value = true }) })
const router = useRouter()
// 수율 대시보드는 탭을 옮겨도 그대로 두고, 그 밖의 화면은 주소의 모양이나 배치 번호가 바뀌면 새로 만든다(탭만 바뀔 때는 그대로)
const viewKey = computed(() => {
  if (route.path === LOGIN_PATH) return LOGIN_PATH
  if (menu.value === 'monitoring') return role.version + '-' + (qa.value ? 'qa-' : '') + 'monitoring'
  return role.version + '-' + (qa.value ? qaViewKey(route) : (route.matched[0]?.path ?? route.path) + (route.params.batch ?? ''))
})
const { logout } = createAuthenticatedLogout(logoutState, role, auth, target => router.replace(target))
watch(() => logoutState.error, message => { if (message && role.value) toast.show('fail', message) })
watch(() => welcoming.value || logoutState.authenticating || logoutState.processing || logoutState.error ? null : authRouteRedirect(auth, role.value, route), redirect => { if (redirect) void router.replace(redirect) })
</script>

<template>
  <div class="shell" :class="{ 'app-qa': qa, 'app-entry': !workspace, 'app-report-list': reportListLayout }">
    <aside v-if="workspace" class="side">
      <div class="brand"><img :src="logo" alt="SK AX" width="81" height="46" /></div>
      <p class="service">수율 분석 AI Agent</p>
      <p class="when"><time class="num">{{ clock.date }}</time><b class="num">{{ clock.time }}</b></p>
      <nav>
        <span v-if="menu" class="blob" :class="{ moving }" :style="{ '--i': index }" aria-hidden="true" @animationend="moving = false"></span>
        <RouterLink :to="qa ? '/qa/monitoring' : '/monitoring'" :class="{ on: menu === 'monitoring' }">
          <AssetIcon name="chart" :size="18" bare :inverse="menu === 'monitoring'" />
          수율 대시보드
          <SidebarDot menu="monitoring" :active="menu" :pending="qa ? qaHistory.pending.value.monitoring : !flow.confirmed" />
        </RouterLink>
        <RouterLink :to="qa ? '/qa/reports' : '/reports'" :class="{ on: menu === 'reports' }">
          <AssetIcon name="document" :size="18" bare :inverse="menu === 'reports'" />
          보고서 관리
          <SidebarDot menu="reports" :active="menu" :pending="qa ? qaHistory.pending.value.reports : flow.analysed && !flow.sent" />
        </RouterLink>
        <RouterLink v-if="!qa" to="/rca" :class="{ on: menu === 'rca' }">
          <AssetIcon name="search" :size="18" bare :inverse="menu === 'rca'" />
          RCA 분석
        </RouterLink>
        <RouterLink v-if="qa" :to="capaMenu" :class="{ on: menu === 'capa' }"><AssetIcon name="shield" :size="18" bare :inverse="menu === 'capa'" />{{ CAPA_MENU_LABEL }}<SidebarDot menu="capa" :active="menu" :pending="qaHistory.pending.value.capa" /></RouterLink>
      </nav>
      <!-- RCA 분석 메뉴 아래: 분석이 있는 배치가 한 줄씩. 어느 화면에서나 보인다 -->
      <RcaHistory v-if="!qa" :batch="menu === 'rca' && route.params.batch ? Number(route.params.batch) : null" />
      <div class="me">
        <div class="who">
          <span v-if="FACES[selectedRole?.value]" class="face"><img :src="FACES[selectedRole.value]" alt="" width="44" height="44" /></span><span v-else class="avatar" aria-hidden="true">{{ userName?.[0] }}</span>
          <div><b>{{ userName }}</b><small>{{ selectedRole.label }}</small><small v-if="auth.user">{{ auth.user.department || '부서 없음' }}</small></div>
        </div>
        <button type="button" :disabled="logoutState.processing || auth.pending" @click="logout">
          <svg width="17" height="16" viewBox="0 0 17 16" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 1H1v14h5M5 8h11M12 4l4 4-4 4" /></svg>
          로그아웃
        </button>
      </div>
    </aside>

    <div class="main">
      <section v-if="!role.value && logoutState.error && route.path !== LOGIN_PATH" class="app-entry-error card" role="alert"><p>{{ logoutState.error }}</p><button class="btn" type="button" :disabled="logoutState.processing" @click="logout">로그인 화면으로 이동</button></section>
      <main v-if="auth.recoverable || auth.status === AUTH_STATE.CHECKING || auth.reloading || (auth.pending && route.path !== LOGIN_PATH)" class="app-auth-gate" role="status">
        <LoadFail v-if="auth.recoverable" :error="auth.recoveryError" @retry="auth.ensure(true)" />
        <section v-else class="card app-auth-card" aria-label="로그인 상태 확인 중">
          <p>로그인 상태 확인 중</p>
          <Sk h="var(--btn-h-lg)" /><Sk h="var(--btn-h-lg)" /><Sk h="var(--btn-h-lg)" />
        </section>
      </main>
      <ViewCrash v-else-if="crash.broken" />
      <RouterView v-else-if="workspace || route.path === LOGIN_PATH" :key="viewKey" />
    </div>

    <NotificationCenter v-if="workspace && REAL_NOTIFICATIONS" :center="serverNotifications" panel-id="server-notification-panel" />
    <NotificationCenter v-if="workspace && !REAL_NOTIFICATIONS && !qa" />
    <QaNotifications v-if="workspace && !REAL_NOTIFICATIONS && qa" />
    <Alarm v-if="workspace && REAL_NOTIFICATIONS" :source="serverNotifications.alarm" />
    <Alarm v-if="workspace && !REAL_NOTIFICATIONS && qa" :source="qaNotify" review />
    <Ask v-if="workspace" />
    <Toast />
    <Alarm v-if="workspace && !REAL_NOTIFICATIONS && !qa" />
  </div>
</template>

<style scoped>
.app-report-list { min-height: 100vh; min-height: 100dvh; grid-template-rows: minmax(min-content, 1fr); }
@media (max-width: 900px) { .app-report-list { grid-template-rows: auto minmax(min-content, 1fr); } }
.app-entry-error { margin: var(--space-24); padding: var(--space-24); display: grid; gap: var(--space-16); justify-items: start; color: var(--text-primary); }
.app-auth-gate { flex: 1; display: grid; place-items: center; padding: var(--space-24); color: var(--text-primary); font-size: var(--font-16); }
.app-auth-card { width: 100%; max-width: 480px; display: grid; gap: var(--space-24); padding: var(--space-24); border-radius: var(--radius-24); }
.app-entry { grid-template-columns: minmax(0, 1fr); }
</style>
