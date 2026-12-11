<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import LoadFail from './LoadFail.vue'
import { useRoute, useRouter } from 'vue-router'
import { notify as processNotify } from '../notify'
import Sk from './Sk.vue'
import { notificationRows, notificationLine, notificationReturnFocus } from '../notificationPresentation'
import { api } from '../api'
import { auth, AUTH_STATE } from '../auth'
import { captureNotificationNavigation } from '../notificationNavigation'
import { reportNotificationState } from '../qaReportNavigation'

const props = defineProps({
  center: { type: Object, default: () => processNotify },
  panelId: String,
  queryOpen: { type: Boolean, default: true },
})
const emit = defineEmits(['close'])
const router = useRouter()
const route = useRoute()
let mounted = true
onBeforeUnmount(() => { mounted = false })

const rows = computed(() => notificationRows(props.center.items).map(row => row.n && props.center.server
  ? { ...row, message: props.center.message(row.n.id) } : row))
const line = n => notificationLine(n, props.center.server)
// 일반 알림: 수율 알림과 보완 요청이 아닌 것. 서버 알림은 범주로, 품질 담당자 목 알림은 제출 건 연결로 가른다
const general = n => !n.revision && (n.category ? n.category !== 'yield' : !!n.identity)
// 공정 알림은 제거하고, 검토 요청은 읽음만 저장해 같은 제출 건을 다시 열 수 있게 한다.
async function go(n) {
  if (props.center.processing) return
  if (props.center.server) {
    const navigation = captureNotificationNavigation(api, router, auth, route, () => mounted && props.center.open, AUTH_STATE.READY)
    await props.center.visit(n, navigation); return
  }
  if (props.center.visit && !(await props.center.visit(n))) return
  props.center.dismiss?.(n.id)
  close()
  const target = typeof n.to === 'string' ? { path: n.to } : n.to
  router.push(n.identity && !n.revision ? { ...target, state: reportNotificationState(n.identity) } : target)
}
function close() { props.center.close(); emit('close') }
const closeButton = ref(null)
let previousFocus = null, focusTurn = 0
watch(() => props.center.open, async (open, wasOpen) => {
  const mine = ++focusTurn
  if (open) previousFocus = document.activeElement
  await nextTick()
  if (!mounted || mine !== focusTurn) return
  if (open && props.center.open) closeButton.value?.focus()
  else if (wasOpen) {
    const trigger = props.center.server ? document.querySelector('button[aria-controls="server-notification-panel"]') : null
    notificationReturnFocus(previousFocus, trigger)?.focus()
  }
})
const onKey = (e) => e.key === 'Escape' && props.center.open && close()
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
// 주소에 ?notify=1 이 있으면 판을 연 채로 시작한다.
watch(() => route.query.notify, (v) => { if (props.queryOpen && v && !props.center.open) props.center.toggle() }, { immediate: true })
</script>

<template>
  <div v-if="center.open" class="nc-scrim" @click="close"></div>
  <Transition name="nc-slide">
    <aside v-if="center.open" :id="panelId" class="nc-panel" role="dialog" aria-label="알림 센터">
      <header class="nc-header">
        <h2 class="nc-title">알림 센터</h2>
        <button ref="closeButton" class="nc-close" type="button" aria-label="닫기" @click="close">
          <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M1 1l12 12M13 1L1 13" /></svg>
        </button>
      </header>

      <div v-if="center.loading" class="nc-list" role="status" aria-label="알림 불러오는 중">
        <template v-for="i in 2" :key="i">
          <!-- 실제 카드와 같은 틀에 같은 길이의 글을 보이지 않게 넣어, 폭이 좁아져 줄이 바뀔 때도 높이가 같이 따라가게 한다 -->
          <p class="nc-day nc-sk-ghost" aria-hidden="true"><Sk w="56px" h="14px" /><span>1월 22일 금요일</span></p>
          <div class="nc-card nc-sk-card" aria-hidden="true">
            <Sk w="48px" h="48px" />
            <div class="nc-text nc-sk-ghost">
              <div class="nc-sk-lines"><Sk w="60%" h="20px" /><Sk h="14px" /><Sk w="72px" h="14px" /></div>
              <div class="nc-head"><b>Batch 000 수율 일탈</b><time>오전 0:00</time></div>
              <p>타정 수율이 하한 00.000보다 낮습니다. 확인</p>
              <span class="nc-action">확인하기</span>
            </div>
          </div>
        </template>
      </div>
      <LoadFail v-else-if="center.failed" plain :error="center.error" @retry="center.load()" />
      <div v-else-if="!center.items.length" class="nc-empty">
        <svg width="40" height="40" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 8a5 5 0 0 1 10 0c0 4 1.5 5.5 1.5 5.5h-13S5 12 5 8zM8.2 16.5a2 2 0 0 0 3.6 0" /></svg>
        <p>{{ center.server ? '알림이 없습니다' : '새 알림이 없습니다' }}</p>
      </div>
      <TransitionGroup v-else name="nc-cards" tag="div" class="nc-list">
        <template v-for="r in rows" :key="r.key">
          <p v-if="r.day" class="nc-day">{{ r.day }}</p>
          <article v-else class="nc-card" :class="[general(r.n) ? null : r.n.kind, { 'nc-unread-card': r.n.unread, 'nc-revision': r.n.revision, 'nc-general': general(r.n) }]">
            <span class="nc-icon" :class="!general(r.n) && r.n.kind && (!r.n.category || r.n.category === 'yield') ? 'nc-warn' : 'nc-unlinked'" aria-hidden="true">
              <svg v-if="!general(r.n) && r.n.kind && (!r.n.category || r.n.category === 'yield')" width="30" height="28" viewBox="0 0 52 48"><path class="nc-tri" d="M26 3.5c1.600 0 3 .8 3.800 2.200l19.600 34c1.700 3-.4 6.800-3.900 6.800h-39c-3.500 0-5.600-3.800-3.900-6.800l19.600-34C23 4.300 24.400 3.500 26 3.500z" /><path class="nc-bang" d="M26 17v13" /><circle class="nc-bang-dot" cx="26" cy="37.500" r="2.600" /></svg>
              <svg v-else-if="r.n.category === 'analysis'" width="30" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="10" cy="10" r="6" /><path d="m15 15 6 6M6 12l3-4 3 2 2-3" /></svg>
              <svg v-else width="30" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6M9 16h6" /></svg>
            </span>
            <div class="nc-text">
              <div class="nc-head"><b><span v-if="r.n.unread" class="nc-unread" role="img" aria-label="읽지 않음"></span>{{ r.n.title }}<small v-if="center.server && !general(r.n)" class="nc-read-state">{{ r.n.read ? '읽음' : '읽지 않음' }}</small></b><time v-if="r.n.time" :datetime="r.n.createdAt">{{ r.n.time }}</time><span v-else class="nc-time">일시 기록 없음</span></div>
              <p v-if="r.n.brief && r.n.docNo" class="nc-doc num">{{ r.n.docNo }}</p>
              <p>{{ r.n.brief ?? line(r.n) }}</p>
              <ul v-if="r.n.more?.length" class="nc-more"><li v-for="m in r.n.more" :key="m">{{ m }}</li></ul>
              <button type="button" class="nc-action" :aria-label="r.n.title + ' ' + r.n.action" :disabled="center.processing" @click="go(r.n)">{{ r.n.action }}<svg width="8" height="12" viewBox="0 0 8 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 1l5 5-5 5" /></svg></button>
              <p v-if="r.message" class="nc-entry-message" role="status">{{ r.message }}</p>
            </div>
          </article>
        </template>
      </TransitionGroup>
      <footer v-if="center.server && !center.failed && (center.hasMore || center.updating || center.error)" class="nc-page">
        <LoadFail v-if="center.error" plain :error="center.error" @retry="center.load()" />
        <span v-else-if="center.updating" role="status">불러오는 중</span>
        <button v-if="center.hasMore" type="button" :disabled="center.updating || center.processing" @click="center.loadMore()">이전 알림 더 보기</button>
      </footer>
    </aside>
  </Transition>
</template>

<style scoped>
.nc-page { display: grid; gap: var(--space-8); padding: var(--space-12) var(--space-16); color: var(--text-secondary); font-size: var(--font-13); }
.nc-page button { height: var(--btn-h-sm); border-radius: var(--radius-10); background: var(--surface-card); border: 1px solid var(--border-line); color: var(--action-primary); }
.nc-page button:active { transform: scale(var(--press-scale)); }
.nc-entry-message { color: var(--text-sub-strong); }
.nc-read-state { display: inline-block; margin-left: var(--space-8); color: var(--text-secondary); font-size: var(--font-12); font-weight: 500; }
.nc-scrim { position: fixed; inset: 0; z-index: 20; }
.nc-panel { position: fixed; top: calc(var(--space-24) * 3 + var(--space-12)); right: var(--space-24); max-height: calc(100dvh - var(--space-24) * 4 - var(--space-12)); width: calc(var(--space-16) * 28); max-width: calc(100vw - var(--space-16) * 2); z-index: 21; border-radius: var(--radius-24); display: flex; flex-direction: column; background: var(--surface-muted); color: var(--text-primary); box-shadow: 0 var(--space-24) calc(var(--space-24) * 2) calc(var(--space-16) * -1) color-mix(in srgb, var(--text-primary) 40%, transparent); }
.nc-header { display: flex; align-items: center; justify-content: space-between; padding: var(--space-24) var(--space-24) var(--space-12); }
.nc-title { font-size: var(--font-20); font-weight: 500; }
.nc-close { width: var(--btn-h-sm); height: var(--btn-h-sm); border-radius: 50%; border: 0; background: transparent; color: var(--text-sub-strong); display: grid; place-items: center; transition: background 0.2s var(--ease-out), transform 0.2s var(--ease-out); }
.nc-close:hover { background: var(--action-neutral); }
.nc-list { position: relative; overflow-y: auto; overflow-x: hidden; padding: var(--space-4) var(--space-16) var(--space-20); display: flex; flex-direction: column; gap: var(--space-12); }
.nc-day { font-size: var(--font-13); font-weight: 500; color: var(--text-sub-strong); padding: var(--space-4) var(--space-8) 0; }
.nc-empty { margin: var(--space-24) auto; padding: var(--space-16); color: var(--text-secondary); display: grid; justify-items: center; gap: var(--space-12); }
.nc-card { --nc-accent: var(--text-sub-strong); --nc-soft: var(--surface-muted); --nc-on: var(--text-on-accent); position: relative; display: grid; grid-template-columns: calc(var(--space-24) * 2) minmax(0, 1fr); gap: var(--space-12); padding: var(--space-16); border-radius: var(--radius-24); background: var(--surface-card); border: 1px solid transparent; box-shadow: 0 var(--space-4) var(--space-12) calc(var(--space-8) * -1) color-mix(in srgb, var(--text-primary) 30%, transparent); transition: border-color 0.2s var(--ease-out), transform 0.2s var(--ease-out); }
.nc-card.deviation { --nc-accent: var(--status-danger-strong); --nc-soft: var(--status-danger-surface); }
.nc-card.trend { --nc-accent: var(--status-warn); --nc-soft: var(--status-warn-surface); --nc-on: var(--text-primary); }
.nc-card.nc-revision { --nc-accent: var(--action-primary-pressed); --nc-soft: var(--action-primary-tint); }
/* 일반 알림: 기준색 파랑. 읽은 알림의 단추는 옅은 면, 읽지 않은 알림의 단추는 채운 면 */
.nc-card.nc-general { --nc-accent: var(--action-primary); --nc-soft: var(--action-primary-tint); }
.nc-general .nc-action { border-color: transparent; background: var(--nc-soft); color: var(--action-primary-pressed); }
.nc-card:hover, .nc-card:focus-within { border-color: var(--nc-accent); transform: translateY(-2px); }
.nc-icon { width: calc(var(--space-24) * 2); height: calc(var(--space-24) * 2); border-radius: var(--radius-16); background: var(--nc-soft); color: var(--nc-accent); display: grid; place-items: center; }
.nc-icon.nc-warn .nc-tri { fill: var(--nc-accent); stroke: none; }
.nc-icon.nc-warn .nc-bang { fill: none; stroke: var(--nc-on); stroke-width: 4.5; stroke-linecap: round; }
.nc-icon.nc-warn .nc-bang-dot { fill: var(--nc-on); stroke: none; }
.nc-icon.nc-unlinked path { fill: none; stroke: currentColor; }
.nc-text { min-width: 0; display: flex; flex-direction: column; align-items: stretch; gap: var(--space-8); }
.nc-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: var(--space-4) var(--space-8); }
.nc-head b { min-width: 0; flex: 1; font-size: var(--font-16); font-weight: 500; overflow-wrap: anywhere; }
.nc-head time, .nc-time { flex: none; font-size: var(--font-12); color: var(--text-secondary); }
.nc-unread { display: inline-block; width: var(--space-8); height: var(--space-8); margin-right: var(--space-8); border-radius: 50%; background: var(--nc-accent); }
.nc-text p { margin: 0; font-size: var(--font-14); line-height: 1.6; color: var(--text-sub-strong); white-space: pre-wrap; overflow-wrap: anywhere; }
.nc-text .nc-doc { margin-bottom: calc(var(--space-4) * -1); color: var(--text-secondary); font-size: var(--font-13); }
.nc-more { margin: 0; padding: var(--space-8) 0 0; list-style: none; border-top: 1px solid var(--border-line); display: grid; gap: var(--space-4); color: var(--text-secondary); font-size: var(--font-13); line-height: 1.6; overflow-wrap: anywhere; }
.nc-action { align-self: flex-end; max-width: 100%; min-height: var(--btn-h-sm); margin-top: var(--space-4); padding: var(--space-8) var(--space-12); display: inline-flex; align-items: center; justify-content: center; gap: var(--space-12); border-radius: var(--radius-10); border: 1px solid var(--nc-accent); background: var(--surface-card); color: var(--text-primary); font: inherit; font-size: var(--font-14); font-weight: 500; overflow-wrap: anywhere; cursor: pointer; transition: background 0.2s var(--ease-out), transform 0.2s var(--ease-out); }
.nc-unread-card .nc-action, .nc-action:hover { background: var(--nc-accent); color: var(--nc-on); }
.nc-action svg { flex: none; }
.nc-action:disabled { opacity: 0.6; cursor: wait; }
.nc-action:active, .nc-close:active { transform: scale(var(--press-scale)); }
.nc-action:focus-visible { outline: 2px solid var(--nc-accent, var(--action-primary-pressed)); outline-offset: 2px; }
/* 닫기 단추는 테두리 없이, 초점은 옅은 바탕으로 알린다 */
.nc-close:focus-visible { outline: none; background: var(--action-neutral); }
.nc-sk-card > div { display: grid; gap: var(--space-8); }
.nc-cards-move, .nc-cards-enter-active, .nc-cards-leave-active { transition: transform 0.25s var(--ease-out), opacity 0.2s var(--ease-out); }
.nc-cards-leave-active { position: absolute; left: var(--space-16); right: var(--space-16); }
.nc-cards-enter-from, .nc-cards-leave-to { opacity: 0; transform: translateX(var(--space-24)); }
.nc-slide-enter-active, .nc-slide-leave-active { transition: transform 0.25s var(--ease-out), opacity 0.2s var(--ease-out); }
.nc-slide-enter-from, .nc-slide-leave-to { opacity: 0; transform: translateY(var(--space-8)); }
@media (prefers-reduced-motion: reduce) { .nc-card, .nc-action, .nc-close, .nc-cards-move, .nc-cards-enter-active, .nc-cards-leave-active, .nc-slide-enter-active, .nc-slide-leave-active { transition: none; } .nc-card:hover, .nc-card:focus-within { transform: none; } }
</style>
