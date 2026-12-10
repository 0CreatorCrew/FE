<script setup>
import { useRoute, useRouter } from 'vue-router'
import { notify } from '../notify'
import { qaNotify } from '../qaNotify'
import { computed } from 'vue'
import { REAL_NOTIFICATIONS } from '../notificationConfig'
import { serverNotifications } from '../notificationUi'
import { notificationBadge, selectNotificationCenter } from '../notificationPresentation'

// crumbs: [{ label, to? }]. 첫 칸은 메뉴 이름, 뒤 칸은 들어간 깊이. to가 있으면 누를 수 있다.
// 메뉴의 첫 화면에서는 메뉴 이름만 제목으로 보인다.
const props = defineProps({ crumbs: { type: Array, default: () => [] }, sub: String })
const route = useRoute()
const router = useRouter()
const center = computed(() => selectNotificationCenter(REAL_NOTIFICATIONS, route.meta.qa, { server: serverNotifications, quality: qaNotify, process: notify }))
const unread = computed(() => center.value.unread)
const badge = computed(() => notificationBadge(unread.value, REAL_NOTIFICATIONS && Boolean(center.value.countError)))
const noticeOpen = computed(() => center.value.open)
const panelId = computed(() => REAL_NOTIFICATIONS ? 'server-notification-panel' : route.meta.qa ? 'qa-notification-panel' : undefined)
const noticeLabel = computed(() => REAL_NOTIFICATIONS ? `알림 열기, ${badge.value.label}` : route.meta.qa ? '품질 담당자 알림' : '알림 열기')
function toggleNotice() { center.value.toggle() }
function closeNotice() { if (REAL_NOTIFICATIONS) serverNotifications.close(); else if (route.meta.qa) qaNotify.closeCenter(); else notify.close() }
// 뒤로는 "방금 있던 화면"이 아니라 "한 단계 위"로 간다. 어디서 들어왔든 같은 곳으로 돌아간다.
const ROOT = { monitoring: '/monitoring', reports: '/reports', rca: '/rca' }
function back() {
  const up = props.crumbs.slice(0, -1).reverse().find((c) => c.to)
  router.push(up?.to ?? ROOT[route.meta.menu] ?? '/')
}
</script>

<template>
  <header class="top" :class="{ 'topbar-report': route.meta.menu === 'reports' && crumbs.length > 1 }">
    <!-- 메뉴의 첫 화면: 메뉴 이름. 깊이 들어갔을 때: "‹ 보고서 관리 › Batch 851 › 발생 보고서", 맨 앞을 누르면 돌아간다 -->
    <h1 v-if="crumbs.length === 1" class="title">{{ crumbs[0].label }}</h1>
    <nav v-else-if="crumbs.length > 1" class="crumbs" aria-label="현재 위치">
      <button type="button" class="back" @click="back">
        <svg width="7" height="12" viewBox="0 0 8 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 1L1 7l6 6" /></svg>{{ crumbs[0].label }}
      </button>
      <template v-for="(c, i) in crumbs.slice(1)" :key="i">
        <span class="sep" aria-hidden="true">›</span>
        <RouterLink v-if="c.to && i < crumbs.length - 2" :to="c.to">{{ c.label }}</RouterLink>
        <span v-else :class="{ here: i === crumbs.length - 2 }" :aria-current="i === crumbs.length - 2 ? 'page' : null">{{ c.label }}</span>
      </template>
    </nav>
    <span v-if="sub" class="sub">{{ sub }}</span>
    <slot name="middle" />
    <span class="spacer"></span>
    <slot />
    <span class="bellroom" aria-hidden="true"></span>
    <button class="bell puffy" :class="{ has: unread > 0 }" type="button" :data-qa-notice-trigger="route.meta.qa ? '' : undefined" :aria-expanded="noticeOpen" :aria-label="noticeLabel" :aria-controls="panelId" @click="toggleNotice" @keydown.esc="closeNotice">
      <svg width="22" height="22" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 8a5 5 0 0 1 10 0c0 4 1.5 5.5 1.5 5.5h-13S5 12 5 8zM8.2 16.5a2 2 0 0 0 3.6 0" /></svg>
      <i v-if="badge.visible" class="puffy-ball" aria-hidden="true">{{ badge.text }}</i>
    </button>
  </header>
</template>

<style scoped>
.title { font-size: 24px; font-weight: 700; letter-spacing: -0.01em; margin: 0; }
/* 알림은 내려도 오른쪽 위에 따라다닌다. 본문의 오른쪽 끝에 맞춰 놓는다 */
.bellroom { width: 48px; height: 48px; flex: none; margin-left: 4px; }
.bell { position: fixed; top: 20px; right: 24px; z-index: 8; width: 48px; height: 48px; border-radius: 50%; border: 1px solid var(--line); background: var(--card); box-shadow: var(--float); display: grid; place-items: center; color: var(--ink); transition: background 0.15s ease, transform 0.15s ease; }
/* 보고서의 처리 헤더와 겹치지 않도록 상세 화면의 알림은 툴바 안에 둔다. */
.topbar-report { flex-wrap: wrap; }
.topbar-report .bellroom { display: none; }
.topbar-report .bell { position: relative; top: auto; right: auto; }
.topbar-report .crumbs { flex-wrap: wrap; white-space: normal; }
.bell svg { transform-origin: 50% 12%; color: #4b4470; }
.bell.has svg { animation: puffring 3s cubic-bezier(0.36, 0.07, 0.19, 0.97) infinite; }
.bell:hover svg { animation: puffring 1.1s cubic-bezier(0.36, 0.07, 0.19, 0.97) infinite; }
.bell.has i { animation: puffbeat 3s ease-in-out infinite; }
.bell i { position: absolute; top: -3px; right: -3px; min-width: 20px; height: 20px; padding: 0 5px; border-radius: 10px; background: var(--danger); color: #fff; font-style: normal; font-size: 13px; font-weight: 700; display: grid; place-items: center; border: 2px solid var(--bg); }
.crumbs { display: flex; align-items: center; gap: 10px; font-size: 17px; color: var(--gray); white-space: nowrap; }
.back { display: inline-flex; align-items: center; gap: 8px; height: 34px; padding: 0 14px 0 10px; border-radius: 17px; border: 0; background: rgba(22, 38, 27, 0.06); color: var(--ink); font-size: 16px; font-weight: 500; transition: background 0.15s ease, transform 0.15s ease; }
.back:hover { background: rgba(22, 38, 27, 0.11); transform: translateX(-2px); }
.crumbs a:hover { color: var(--ink); text-decoration: underline; text-underline-offset: 4px; }
.crumbs .here { color: var(--ink); font-weight: 700; }
.crumbs .sep { color: var(--mid); }
.bell { border: 0; }
.bell.puffy { border: 0; background: radial-gradient(120% 120% at 30% 16%, #fff 0%, #f1eefc 46%, #dcd6f3 100%); box-shadow: inset 0 2px 2px #fff, inset 0 -7px 12px rgba(150, 140, 210, 0.3), 0 10px 18px -8px rgba(90, 80, 160, 0.4), 0 2px 4px rgba(90, 80, 160, 0.12); }
.bell i.puffy-ball { border: 0; top: -5px; right: -5px; min-width: 22px; height: 22px; border-radius: 11px; }
/* 끄는 선택자는 켜는 선택자와 같은 무게로 적는다. 가벼우면 설정을 켜도 종이 계속 흔들린다 */
@media (prefers-reduced-motion: reduce) { .bell.has svg, .bell:hover svg, .bell.has i { animation: none; } }
/* 이전 단추는 칩 모양 바탕 없이 꺾쇠와 글자로만 둔다. 올리면 옅은 바탕이 켜진다 */
.top .back { height: var(--btn-h-sm); padding: 0 var(--space-12) 0 var(--space-8); margin-left: calc(-1 * var(--space-8)); border-radius: var(--radius-10); background: transparent; }
.top .back:hover { background: var(--action-neutral); transform: none; }
</style>
