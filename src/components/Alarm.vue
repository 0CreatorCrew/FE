<script setup>
// 가운데 뜨는 작은 알림 창. 아이콘, 제목, 한 줄 설명, 단추 둘.
// "지금 확인하기"를 누르면 그 배치의 연속 생산이 열린 수율 대시보드로 간다.
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { alarm } from '../alarm'
import AlarmMail from './AlarmMail.vue'

const router = useRouter()
const go = ref(null)
const batch = computed(() => String(alarm.item?.batch ?? alarm.item?.title.match(/\d+/)?.[0] ?? ''))
const yieldNow = computed(() => alarm.item?.yield ?? null)
const LIMIT = computed(() => alarm.item?.limit ?? 0) // 제품마다 다른 하한. 알림이 같이 준다
const head = computed(() => (alarm.item?.kind === 'trend' ? '이상 추세' : '수율 일탈'))
function open() {
  const no = batch.value
  alarm.close()
  router.push({ path: '/monitoring', query: { batch: no } })
}
const box = ref(null)
// 포커스가 어디에 있든 Esc로 닫는다. Tab은 창 안의 단추 둘 사이에서만 돈다
function onKey(e) {
  if (e.key === 'Escape') return alarm.close()
  if (e.key !== 'Tab') return
  const stops = [...(box.value?.querySelectorAll('button') ?? [])]
  if (!stops.length) return
  const at = stops.indexOf(document.activeElement)
  e.preventDefault()
  stops[(at + (e.shiftKey ? -1 : 1) + stops.length) % stops.length].focus()
}
watch(() => alarm.item, async (v) => {
  window.removeEventListener('keydown', onKey)
  if (!v) return
  window.addEventListener('keydown', onKey)
  await nextTick()
  go.value?.focus()
})
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <Transition name="alarm">
    <div v-if="alarm.item" class="veil" :class="alarm.item.kind" @click.self="alarm.close()">
      <i class="aura" aria-hidden="true"></i>
      <section ref="box" class="box" role="alertdialog" aria-modal="true" aria-labelledby="alarm-head" aria-describedby="alarm-text">
        <!-- 그림: 옅은 빛 번짐 위에 뜬 반투명 타일, 그 안에서 흔들리는 종과 톡 튀어나오는 빨간 구슬 -->
        <div class="art">
          <i class="glow g1"></i><i class="glow g2"></i>
          <i class="beam b1"></i><i class="beam b2"></i>
          <i class="halo"></i>
          <AlarmMail :key="alarm.item.kind + batch" :tone="alarm.item.kind" :value="yieldNow" :limit="LIMIT" :recent="alarm.item.recent" />
        </div>
        <h2 id="alarm-head">Batch {{ batch }} {{ head }}</h2>
        <!-- 수율 일탈은 숫자 둘을 나란히: 이번 수율과 하한, 그리고 얼마나 낮은지 -->
        <div v-if="alarm.item.kind !== 'trend' && yieldNow" id="alarm-text" class="alarm-nums num">
          <p class="now"><small>타정 수율</small><b>{{ yieldNow.toFixed(3) }}</b></p>
          <i aria-hidden="true"></i>
          <p><small>하한</small><b>{{ LIMIT.toFixed(3) }}</b></p>
          <span class="alarm-gap">하한보다 {{ (LIMIT - yieldNow).toFixed(3) }} 낮음</span>
        </div>
        <p v-else id="alarm-text" class="text num">{{ alarm.item.text }}</p>
        <div class="acts">
          <button type="button" class="later" @click="alarm.close()">나중에 보기</button>
          <button ref="go" type="button" class="go" @click="open"><span>지금 확인하기</span><svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true"><path d="M4 9h10M10 5l4 4-4 4" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg></button>
        </div>
      </section>
    </div>
  </Transition>
</template>

<style scoped>
.veil { position: fixed; inset: 0; z-index: 90; display: grid; place-items: center; padding: 24px; background: rgba(8, 10, 18, 0.76); --b1: #ff8a93; --b2: #f04452; --tint: #ffe3e5; --tint2: #e8f3ff; --dot1: #ff8f98; --dot2: #e42939; }
.veil.trend { --on: #333d4b; --b1: #ffd772; --b2: #ffc342; --tint: #fff1c9; --tint2: #fff9e7; --dot1: #ffd158; --dot2: #f57800; }
.box { position: relative; width: min(420px, 100%); padding: 0 20px 20px; border-radius: 32px; background: #fff; box-shadow: 0 30px 70px -24px rgba(25, 31, 40, 0.38), 0 0 0 1px rgba(2, 32, 71, 0.04); text-align: center; overflow: hidden; }
.art { position: relative; height: 240px; margin: 0 -20px 22px; isolation: isolate; display: grid; place-items: center; background: linear-gradient(180deg, #f6f8fc 0%, #fbfcfe 100%); overflow: hidden; }
.glow { position: absolute; border-radius: 50%; filter: blur(26px); }
.glow.g1 { width: 220px; height: 170px; left: 50px; top: 36px; background: var(--tint); opacity: 0.95; animation: drift 5s ease-in-out 4 alternate; }
.glow.g2 { width: 190px; height: 150px; right: 44px; bottom: 16px; background: var(--tint2); opacity: 0.9; animation: drift 6s ease-in-out 3 alternate-reverse; }
.box h2 { margin: 0; font-size: 24px; font-weight: 700; line-height: 1.35; letter-spacing: -0.01em; color: #191f28; }
.text { margin: 8px 0 0; font-size: 17px; font-weight: 500; line-height: 1.5; color: #6b7684; }
.acts { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 26px; }
.acts button { height: 56px; border: 0; border-radius: 16px; font: inherit; font-size: 17px; font-weight: 600; cursor: pointer; transition: transform 0.1s ease-in-out, filter 0.1s ease-in-out, box-shadow 0.2s ease; }
.acts button:active { transform: scale(0.96); }
.acts button:focus-visible { outline: 2px solid rgba(49, 130, 246, 0.55); outline-offset: 2px; }
.later { background: rgba(2, 32, 71, 0.05); color: #4e5968; }
.later:hover { background: rgba(0, 27, 55, 0.1); }
/* 주 단추: 알림 색을 따라간다(수율 일탈은 빨강, 이상 추세는 노랑). 빛이 면을 훑고, 둘레가 숨 쉬듯 번지고, 올리면 떠오르며 화살표가 나아간다 */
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
@media (prefers-reduced-motion: reduce) { .glow { animation: none; } }
/* 도는 불빛: 원뿔 모양 빛 두 겹이 타일 뒤에서 돈다. 바깥으로 갈수록 사라지게 가리고, 움직임은 transform과 opacity만 써서 끊기지 않게 한다 */
.beam { position: absolute; left: 50%; top: 50%; width: 620px; height: 620px; margin: -310px 0 0 -310px; border-radius: 50%; will-change: transform; -webkit-mask-image: radial-gradient(closest-side, #000 18%, rgba(0, 0, 0, 0.55) 46%, transparent 78%); mask-image: radial-gradient(closest-side, #000 18%, rgba(0, 0, 0, 0.55) 46%, transparent 78%); }
.beam.b1 { background: conic-gradient(from 0deg, transparent 0deg, color-mix(in srgb, var(--b2) 78%, transparent) 26deg, color-mix(in srgb, var(--b1) 40%, transparent) 46deg, transparent 78deg, transparent 180deg, color-mix(in srgb, var(--b2) 78%, transparent) 206deg, color-mix(in srgb, var(--b1) 40%, transparent) 226deg, transparent 258deg, transparent 360deg); filter: blur(14px); animation: spin 1.7s linear 3; }
.beam.b2 { background: conic-gradient(from 90deg, transparent 0deg, color-mix(in srgb, var(--b1) 55%, transparent) 40deg, transparent 100deg, transparent 180deg, color-mix(in srgb, var(--b1) 55%, transparent) 220deg, transparent 280deg, transparent 360deg); filter: blur(30px); opacity: 0.75; animation: spin 3.4s linear 3 reverse; }
.halo { position: absolute; left: 50%; top: 50%; width: 230px; height: 230px; margin: -115px 0 0 -115px; border-radius: 50%; background: radial-gradient(closest-side, color-mix(in srgb, var(--b2) 55%, transparent), transparent 72%); will-change: transform, opacity; animation: breathe 1.7s ease-in-out 3; }
.aura { position: absolute; width: min(420px, 100%); height: 420px; border-radius: 48px; background: radial-gradient(closest-side, color-mix(in srgb, var(--b2) 60%, transparent), transparent 75%); filter: blur(40px); will-change: transform, opacity; animation: aura 1.7s ease-in-out 3; pointer-events: none; }
.veil.trend .beam.b1 { animation-duration: 3.6s, 3.2s; }
.veil.trend .beam.b2 { animation-duration: 7s; }
.veil.trend .halo, .veil.trend .aura { animation-duration: 3.6s; }
@keyframes spin { to { transform: rotate(360deg); } }
@keyframes breathe { 0%, 100% { transform: scale(0.86); opacity: 0.5; } 50% { transform: scale(1.12); opacity: 0.95; } }
@keyframes aura { 0%, 100% { transform: scale(0.92); opacity: 0.35; } 50% { transform: scale(1.12); opacity: 0.7; } }
@media (prefers-reduced-motion: reduce) { .go, .go::before { animation: none; } .beam, .halo, .aura { animation: none; } .beam { display: none; } }
</style>

<style scoped>
/* 2026-12-02: 뒤는 짙게 가리고, 빨강은 창 둘레에서 천천히 은은하게 돈다. 창 안의 빛줄기도 옅고 느리게 */
.aura { width: 760px; height: 760px; border-radius: 50%; background: conic-gradient(from 0deg, transparent 0deg, color-mix(in srgb, var(--b2) 70%, transparent) 60deg, transparent 140deg, transparent 180deg, color-mix(in srgb, var(--b1) 55%, transparent) 240deg, transparent 320deg); filter: blur(70px); opacity: 0.55; animation: spin 7s linear 3; }
.veil.trend .aura { animation-duration: 11s; }
.beam.b1 { opacity: 0.35; animation-duration: 6s; filter: blur(22px); }
.beam.b2 { opacity: 0.3; animation-duration: 10s; }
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
.beam.b2 { display: none; }
.halo, .aura { will-change: auto; }
/* 나타나고 사라지는 움직임. 이름이 템플릿의 name에만 나오므로 지울 때 조심한다 */
.alarm-enter-active, .alarm-leave-active { transition: opacity 0.2s ease; }
.alarm-enter-active .box { transition: transform 0.45s cubic-bezier(0.3, 1.5, 0.5, 1), opacity 0.2s ease; }
.alarm-leave-active .box { transition: transform 0.18s ease-in, opacity 0.18s ease-in; }
.alarm-enter-from, .alarm-leave-to { opacity: 0; }
.alarm-enter-from .box { transform: scale(0.8); opacity: 0; }
.alarm-leave-to .box { transform: scale(0.94); opacity: 0; }
@media (prefers-reduced-motion: reduce) { .alarm-enter-active .box, .alarm-leave-active .box { transition: none; } }
</style>
