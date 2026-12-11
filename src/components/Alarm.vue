<script setup>
// 가운데 뜨는 작은 알림 창. 아이콘, 제목, 한 줄 설명, 단추 둘.
// 수율 일탈은 배치에, 보고서 알림은 해당 제출 건에 연결한다.
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../api'
import { auth, AUTH_STATE } from '../auth'
import { captureNotificationNavigation } from '../notificationNavigation'
import { alarm as processAlarm, alarmTarget } from '../alarm'
import AlarmMail from './AlarmMail.vue'
import { askChartReplay } from '../chartReplay'
import { generalNotice } from '../notificationPresentation'

const props = defineProps({ source: { type: Object, default: () => processAlarm }, review: Boolean })
const item = computed(() => props.source.item)
const documentNotice = computed(() => props.source.server || props.review || !!item.value?.revision)
// 일반 알림은 종류별 한 줄 설명과 그림 움직임을 쓴다. 보완 요청은 검토 의견을 그대로 보인다
const general = computed(() => item.value?.revision ? null : generalNotice(item.value?.type))
// 일반 알림 창: 수율 알림과 보완 요청이 아닌 문서 알림. 사건 색을 물려받지 않고 파랑으로 보인다
const generalAlarm = computed(() => documentNotice.value && !item.value?.revision && (!props.source.server || !item.value?.kind))
const router = useRouter(), route = useRoute()
let mounted = true
onBeforeUnmount(() => { mounted = false })
const go = ref(null)
const batch = computed(() => String(item.value?.batch ?? item.value?.title.match(/\d+/)?.[0] ?? ''))
const yieldNow = computed(() => item.value?.yield ?? null)
const LIMIT = computed(() => item.value?.limit ?? null) // 제품마다 다른 하한. 알림이 같이 준다
// 그림과 숫자는 수율, 하한, 앞 배치 수율이 다 있을 때만 그린다. 하나라도 없으면 알림의 글만 보인다
const full = computed(() => !documentNotice.value && yieldNow.value != null && LIMIT.value != null && item.value?.recent?.length >= 4)
// 서버 알림 가운데 하한에 못 미친 수율 일탈. 감지 당시 값(수율, 하한, 부족분)이 같이 오면 글 대신 숫자 둘을 나란히 보인다
const serverYield = computed(() => {
  const detail = props.source.server ? item.value?.yieldDetail : null
  const values = detail ? [detail.yieldPct, detail.yieldLowerLimit, detail.shortfall].map(Number) : []
  return detail && [detail.yieldPct, detail.yieldLowerLimit, detail.shortfall].every((value) => value != null) && values.every(Number.isFinite) && values[2] > 0 ? { process: detail.processName ?? '공정', now: values[0], limit: values[1], gap: values[2] } : null
})
// 그래프 다시 펴기는 도착한 곳이 수율 대시보드일 때만 청한다(보고서로 가는 알림이면 떠나는 그래프가 한 번 더 펴지지 않게)
const onYieldDashboard = () => /\/monitoring$/.test(router.currentRoute.value.path)
async function open() {
  const request = item.value, isDocument = documentNotice.value
  if (!request) return
  if (props.source.server) {
    const navigation = captureNotificationNavigation(api, router, auth, route, () => mounted && props.source.active && props.source.item?.id === request.id, AUTH_STATE.READY)
    await props.source.visit(request, navigation)
    if (onYieldDashboard()) askChartReplay()
    return
  }
  if (isDocument && !(await props.source.visit(request))) return
  if (!isDocument) void props.source.close()
  await router.push(alarmTarget(request, props.review))
  if (onYieldDashboard()) askChartReplay()
}

const box = ref(null)
// 포커스가 어디에 있든 Esc로 닫는다. Tab은 창 안의 단추 둘 사이에서만 돈다
function onKey(e) {
  if (e.key === 'Escape') return props.source.close()
  if (e.key !== 'Tab') return
  const stops = [...(box.value?.querySelectorAll('button') ?? [])].filter((button) => !button.disabled)
  if (!stops.length) return
  const at = stops.indexOf(document.activeElement)
  e.preventDefault()
  stops[(at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length].focus()
}
let previousFocus = null
watch(() => item.value?.id, async (id, before) => {
  window.removeEventListener('keydown', onKey)
  if (!id) {
    await nextTick()
    if (mounted && !item.value && before && props.source.active !== false) {
      const target = previousFocus?.isConnected && previousFocus !== document.body ? previousFocus : document.querySelector(props.source.server ? 'button[aria-controls="server-notification-panel"]' : '[data-qa-notice-trigger]')
      target?.focus()
    }
    return
  }
  if (!before) previousFocus = document.activeElement
  window.addEventListener('keydown', onKey)
  await nextTick()
  if (mounted && item.value?.id === id) go.value?.focus()
}, { immediate: true })
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Transition name="alarm">
    <div v-if="item" class="veil" :class="[generalAlarm ? null : item.kind, { 'alarm-unlinked': generalAlarm, 'alarm-revision': item.revision }]" @click.self="props.source.close()">
      <i class="aura" aria-hidden="true"></i>
      <section ref="box" class="box" role="alertdialog" aria-modal="true" aria-labelledby="alarm-head" aria-describedby="alarm-text">
        <!-- 그림: 옅은 빛 번짐 위에서 봉투가 열리고 수율 그래프가 적힌 쪽지가 올라온다 -->
        <div class="art">
          <i class="glow g1"></i><i class="glow g2"></i>
          <i class="beam b1"></i>
          <i class="halo"></i>
          <AlarmMail v-if="documentNotice || full" :key="documentNotice ? item.id : batch" :request="documentNotice ? { ...item, kind: generalAlarm ? null : item.kind, motion: general?.motion ?? null } : undefined" :value="yieldNow" :limit="LIMIT" :recent="item.recent" />
        </div>
        <h2 id="alarm-head">{{ source.server ? item.popupTitle : documentNotice ? item.title : `Batch ${batch} 수율 일탈` }}</h2>
        <!-- 수율 일탈은 숫자 둘을 나란히: 이번 수율과 하한, 그리고 얼마나 낮은지 -->
        <div v-if="!documentNotice && full" id="alarm-text" class="alarm-nums num">
          <p class="now"><small>타정 수율</small><b>{{ yieldNow.toFixed(3) }}</b></p>
          <i aria-hidden="true"></i>
          <p><small>하한</small><b>{{ LIMIT.toFixed(3) }}</b></p>
          <span class="alarm-gap">하한보다 {{ (LIMIT - yieldNow).toFixed(3) }} 낮음</span>
        </div>
        <div v-else-if="serverYield" id="alarm-text" class="alarm-nums num">
          <p class="now"><small>{{ serverYield.process }} 수율</small><b>{{ serverYield.now.toFixed(3) }}</b></p>
          <i aria-hidden="true"></i>
          <p><small>하한</small><b>{{ serverYield.limit.toFixed(3) }}</b></p>
          <span class="alarm-gap">하한보다 {{ serverYield.gap.toFixed(3) }} 낮음</span>
        </div>
        <p v-else id="alarm-text" class="text num">{{ general?.brief ?? item.text }}</p>
        <p v-if="source.server" class="alarm-identity num">Batch {{ item.target.batchNo }}<template v-if="item.target.processName"> / {{ item.target.processName }}</template></p>
        <p v-else-if="documentNotice" class="alarm-identity num">Code {{ item.code }}, Batch {{ item.batch }}<br>{{ item.docNo }}</p>
        <p v-if="source.server && source.message(item.id)" class="alarm-entry-message" role="status">{{ source.message(item.id) }}</p>
        <div class="acts">
          <button type="button" class="later" :disabled="source.processing" @click="props.source.close()">나중에 보기</button>
          <button ref="go" type="button" class="go" :disabled="source.processing" @click="open"><span>{{ documentNotice ? item.frontAction ?? '지금 확인하기' : '지금 확인하기' }}</span><svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true"><path d="M4 9h10M10 5l4 4-4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg></button>
        </div>
      </section>
    </div>
  </Transition>
</template>

<style scoped>
.alarm-entry-message { color: var(--status-danger-strong); font-size: var(--font-14); }
.veil { position: fixed; inset: 0; z-index: 90; display: grid; place-items: center; padding: 24px; background: rgba(8, 10, 18, 0.76); --b1: #ff8a93; --b2: #f04452; --tint: #ffe3e5; --tint2: #e8f3ff; --dot1: #ff8f98; --dot2: #e42939; }
.veil.trend { --b1: var(--status-warn-surface); --b2: var(--status-warn); --tint: var(--status-warn-surface); --on: var(--text-primary); }
/* 일반 알림(수율 알림이 아닌 것): 기준색 파랑 */
.veil.alarm-unlinked { --b1: var(--action-primary-tint); --b2: var(--action-primary); --tint: var(--action-primary-tint); --on: var(--text-on-accent); }
.veil.alarm-revision { --b1: var(--action-primary-tint); --b2: var(--action-primary-pressed); --tint: var(--action-primary-tint); --on: var(--text-on-accent); }
.alarm-identity { margin-top: var(--space-12); color: var(--text-secondary); font-size: var(--font-14); line-height: 1.6; overflow-wrap: anywhere; }
.box { position: relative; width: min(420px, 100%); max-height: calc(100dvh - var(--space-24) * 2); overflow-y: auto; padding: 0 20px 20px; border-radius: 32px; background: #fff; box-shadow: 0 30px 70px -24px rgba(25, 31, 40, 0.38), 0 0 0 1px rgba(2, 32, 71, 0.04); text-align: center; }
.art { position: relative; height: 240px; margin: 0 -20px 22px; isolation: isolate; display: grid; place-items: center; background: linear-gradient(180deg, #f6f8fc 0%, #fbfcfe 100%); overflow: hidden; }
.glow { position: absolute; border-radius: 50%; filter: blur(26px); }
.glow.g1 { width: 220px; height: 170px; left: 50px; top: 36px; background: var(--tint); opacity: 0.95; animation: drift 5s ease-in-out 4 alternate; }
.glow.g2 { width: 190px; height: 150px; right: 44px; bottom: 16px; background: var(--tint2); opacity: 0.9; animation: drift 6s ease-in-out 3 alternate-reverse; }
.box h2 { margin: 0; font-size: 24px; font-weight: 700; line-height: 1.35; letter-spacing: -0.01em; color: #191f28; }
.text { white-space: pre-wrap; overflow-wrap: anywhere; max-height: calc(var(--space-24) * 6); overflow-y: auto; margin: 8px 0 0; font-size: 17px; font-weight: 500; line-height: 1.5; color: #6b7684; }
.acts { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 26px; }
.acts button { height: 56px; border: 0; border-radius: 16px; font: inherit; font-size: 17px; font-weight: 600; cursor: pointer; transition: transform 0.1s ease-in-out, filter 0.1s ease-in-out, box-shadow 0.2s ease; }
.acts button:disabled { cursor: wait; opacity: 0.6; }
.acts button:active { transform: scale(0.96); }
.acts button:focus-visible { outline: 2px solid rgba(49, 130, 246, 0.55); outline-offset: 2px; }
.later { background: rgba(2, 32, 71, 0.05); color: #4e5968; }
.later:hover { background: rgba(0, 27, 55, 0.1); }
/* 주 단추: 알림 색(빨강)을 따라간다. 빛이 면을 훑고, 둘레가 숨 쉬듯 번지고, 올리면 떠오르며 화살표가 나아간다 */
.go { position: relative; overflow: hidden; display: inline-flex; align-items: center; justify-content: center; gap: 6px; background: linear-gradient(180deg, color-mix(in srgb, var(--b2) 88%, #fff) 0%, var(--b2) 100%); color: var(--on, #fff); box-shadow: 0 10px 20px -8px color-mix(in srgb, var(--b2) 75%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.35); animation: gopulse 1.7s ease-in-out 3; }
.go::before { content: ''; position: absolute; inset: 0; background: linear-gradient(105deg, transparent 35%, rgba(255, 255, 255, 0.55) 50%, transparent 65%); transform: translateX(-120%); animation: gosweep 2.6s cubic-bezier(0.4, 0, 0.2, 1) 3; pointer-events: none; }
.go::after { content: ''; position: absolute; left: 50%; top: 50%; width: 12px; height: 12px; margin: -6px; border-radius: 50%; background: rgba(255, 255, 255, 0.5); opacity: 0; transform: scale(1); pointer-events: none; }
.go span, .go svg { position: relative; z-index: 1; }
.go svg { transition: transform 0.25s cubic-bezier(0.3, 1.6, 0.5, 1); }
.go:hover { transform: translateY(-2px); box-shadow: 0 16px 26px -10px color-mix(in srgb, var(--b2) 85%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.35); animation-play-state: paused; }
.go:hover svg { transform: translateX(5px); }
.go:active { transform: scale(0.96); }
.go:active::after { animation: gotap 0.45s ease-out; }
.acts .go:focus-visible { outline: 3px solid color-mix(in srgb, var(--b2) 45%, transparent); outline-offset: 3px; }
@keyframes gopulse { 0%, 100% { box-shadow: 0 10px 20px -8px color-mix(in srgb, var(--b2) 75%, transparent), 0 0 0 0 color-mix(in srgb, var(--b2) 45%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.35); } 50% { box-shadow: 0 12px 24px -8px color-mix(in srgb, var(--b2) 85%, transparent), 0 0 0 7px color-mix(in srgb, var(--b2) 0%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.35); } }
@keyframes gosweep { 0%, 55% { transform: translateX(-120%); } 85%, 100% { transform: translateX(120%); } }
@keyframes gotap { from { opacity: 0.6; transform: scale(1); } to { opacity: 0; transform: scale(22); } }
@keyframes drift { from { transform: translate(0, 0); } to { transform: translate(14px, -8px); } }
@media (prefers-reduced-motion: reduce) { .glow.g1, .glow.g2 { animation: none; } }
/* 도는 불빛: 원뿔 모양 빛 한 겹이 타일 뒤에서 돈다. 바깥으로 갈수록 사라지게 가리고, 움직임은 transform과 opacity만 써서 끊기지 않게 한다 */
.beam { position: absolute; left: 50%; top: 50%; width: 620px; height: 620px; margin: -310px 0 0 -310px; border-radius: 50%; will-change: transform; -webkit-mask-image: radial-gradient(closest-side, #000 18%, rgba(0, 0, 0, 0.55) 46%, transparent 78%); mask-image: radial-gradient(closest-side, #000 18%, rgba(0, 0, 0, 0.55) 46%, transparent 78%); }
.beam.b1 { background: conic-gradient(from 0deg, transparent 0deg, color-mix(in srgb, var(--b2) 78%, transparent) 26deg, color-mix(in srgb, var(--b1) 40%, transparent) 46deg, transparent 78deg, transparent 180deg, color-mix(in srgb, var(--b2) 78%, transparent) 206deg, color-mix(in srgb, var(--b1) 40%, transparent) 226deg, transparent 258deg, transparent 360deg); filter: blur(14px); animation: spin 1.7s linear 3; }
.halo { position: absolute; left: 50%; top: 50%; width: 230px; height: 230px; margin: -115px 0 0 -115px; border-radius: 50%; background: radial-gradient(closest-side, color-mix(in srgb, var(--b2) 55%, transparent), transparent 72%); will-change: transform, opacity; animation: breathe 1.7s ease-in-out 3; }
.aura { position: absolute; width: min(420px, 100%); height: 420px; border-radius: 48px; background: radial-gradient(closest-side, color-mix(in srgb, var(--b2) 60%, transparent), transparent 75%); filter: blur(40px); will-change: transform, opacity; animation: aura 1.7s ease-in-out 3; pointer-events: none; }
@keyframes spin { to { transform: rotate(360deg); } }
@keyframes breathe { 0%, 100% { transform: scale(0.86); opacity: 0.5; } 50% { transform: scale(1.12); opacity: 0.95; } }
@keyframes aura { 0%, 100% { transform: scale(0.92); opacity: 0.35; } 50% { transform: scale(1.12); opacity: 0.7; } }
@media (prefers-reduced-motion: reduce) { .go, .go::before, .go:active::after { animation: none; } .go svg { transition: none; } .go:hover svg { transform: none; } .halo { animation: none; } .beam { display: none; } }
</style>

<style scoped>
/* 뒤는 짙게 가리고, 빨강은 창 둘레에서 천천히 은은하게 돈다. 창 안의 빛줄기도 옅고 느리게 */
.aura { width: 760px; height: 760px; border-radius: 50%; background: conic-gradient(from 0deg, transparent 0deg, color-mix(in srgb, var(--b2) 70%, transparent) 60deg, transparent 140deg, transparent 180deg, color-mix(in srgb, var(--b1) 55%, transparent) 240deg, transparent 320deg); filter: blur(70px); opacity: 0.55; animation: spin 7s linear 3; }
.beam.b1 { opacity: 0.35; animation-duration: 6s; filter: blur(22px); }
.halo { opacity: 0.5; animation-duration: 3.4s; }
.box { box-shadow: 0 40px 90px -30px rgba(0, 0, 0, 0.7), 0 0 0 1px rgba(255, 255, 255, 0.06), 0 0 60px -10px color-mix(in srgb, var(--b2) 45%, transparent); }
</style>

<style scoped>
.alarm-nums { margin-top: 14px; display: grid; grid-template-columns: 1fr 1px 1fr; align-items: center; row-gap: 12px; padding: 14px 8px 12px; border-radius: 18px; background: #f9fafb; }
.alarm-nums p { margin: 0; display: grid; gap: 2px; justify-items: center; }
.alarm-nums small { font-size: 13px; font-weight: 500; color: #8b95a1; }
.alarm-nums b { font-size: 24px; font-weight: 700; line-height: 1.2; letter-spacing: -0.01em; color: #333d4b; }
.alarm-nums p.now b { color: var(--b2); }
.alarm-nums > i { width: 1px; height: 34px; background: #e5e8eb; }
.alarm-gap { grid-column: 1 / -1; justify-self: center; padding: 4px 12px; border-radius: 9px; background: color-mix(in srgb, var(--b2) 14%, transparent); color: #d22030; font-size: 14px; font-weight: 700; }
/* 가벼움: 빛줄기는 한 겹만, 미리 올려 두는 층은 하나만 */
.halo, .aura { will-change: auto; }
/* 나타나고 사라지는 움직임. 이름이 템플릿의 name에만 나오므로 지울 때 조심한다 */
.alarm-enter-active, .alarm-leave-active { transition: opacity 0.2s ease; }
.alarm-enter-active .box { transition: transform 0.45s cubic-bezier(0.3, 1.5, 0.5, 1), opacity 0.2s ease; }
.alarm-leave-active .box { transition: transform 0.18s ease-in, opacity 0.18s ease-in; }
.alarm-enter-from, .alarm-leave-to { opacity: 0; }
.alarm-enter-from .box { transform: scale(0.8); opacity: 0; }
.alarm-leave-to .box { transform: scale(0.94); opacity: 0; }
@media (prefers-reduced-motion: reduce) { .alarm-enter-active .box, .alarm-leave-active .box { transition: none; } }
/* .aura를 켜는 규칙이 위쪽 끄는 묶음보다 뒤에 있어서, 움직임 줄이기 설정의 끔은 맨 끝에 둔다 */
@media (prefers-reduced-motion: reduce) { .aura { animation: none; } }
/* 일반 알림은 경고가 아니라서 도는 빛을 끄고, 창 둘레의 파란 빛이 두 번 천천히 숨 쉰다. 주 단추의 빛도 한 번만 훑는다 */
.alarm-unlinked .aura { background: radial-gradient(closest-side, color-mix(in srgb, var(--b2) 55%, transparent), transparent 75%); opacity: 0.4; animation: aura 3.4s ease-in-out 2; }
.alarm-unlinked .beam { display: none; }
.alarm-unlinked .go, .alarm-unlinked .go::before { animation-iteration-count: 1; }
@media (prefers-reduced-motion: reduce) { .alarm-unlinked .aura { animation: none; } }
</style>
