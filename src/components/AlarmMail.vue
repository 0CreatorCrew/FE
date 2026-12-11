<script setup>
// 같은 봉투 안에서 수율 일탈 그래프 또는 보고서 요청 쪽지가 올라온다.
// 쪽지의 선이 왼쪽부터 그려지다가 하한선 아래로 뚝 떨어지고, 끝 점에 이번 수율이 숫자로 내려앉는다.
// 한 번만 보여 준다. 마우스에 반응하지 않는다.
import { onBeforeUnmount, onMounted, ref } from 'vue'

// 값은 모두 알림이 준다. 여기에 수율이나 하한을 적어 두지 않는다
const props = defineProps({ value: Number, limit: Number, recent: Array, request: Object, tone: { type: String, default: 'deviation' } })
const shown = ref('')
let raf = 0
// 앞선 네 배치의 타정 수율과 이번 값. 수율 일탈은 하한선 아래로 떨어진다
const before = props.request ? [] : props.recent.slice(-4)
const last = () => props.value
// 세로 눈금은 받은 값(앞 배치, 이번 값, 하한)에 맞춘다. 위아래로 0.3씩 여유를 둔다
const all = [...before, props.value, props.limit]
const hi = props.request ? null : Math.max(...all) + 0.3, lo = props.request ? null : Math.min(...all) - 0.3
const Y = (v) => 6 + ((hi - v) / (hi - lo)) * 48
const X = [8, 33, 58, 83, 108]
const head = props.request ? '' : 'M' + before.map((v, i) => X[i] + ' ' + Y(v).toFixed(1)).join(' L')
const tail = () => `M${X[3]} ${Y(before[3]).toFixed(1)} L${X[4]} ${Y(last()).toFixed(1)}`
const endY = () => Y(last())
const limitY = props.request ? null : Y(props.limit)

const digits = () => String(last()).split('.')[1]?.length ?? 2
// 떨어지는 선이 끝까지 그려지면 그 끝에서 숫자가 내려앉는다. 화면이 늦게 그려져도 선과 숫자가 어긋나지 않는다
function count() {
  cancelAnimationFrame(raf)
  const to = last(), from = before[3], d = digits(), t0 = performance.now()
  const step = (now) => { const k = Math.min(1, (now - t0) / 350); const e = 1 - (1 - k) ** 3; shown.value = (from + (to - from) * e).toFixed(d); if (k < 1) raf = requestAnimationFrame(step) }
  raf = requestAnimationFrame(step)
}
onMounted(() => { if (!props.request && window.matchMedia('(prefers-reduced-motion: reduce)').matches) shown.value = last().toFixed(digits()) })
onBeforeUnmount(() => cancelAnimationFrame(raf))
</script>

<template>
  <div class="amail-float" aria-hidden="true">
    <div class="amail" :class="tone">
      <i class="amail-back"></i>
      <div class="amail-flap">
        <svg viewBox="0 0 168 92" width="168" height="92">
          <defs>
            <linearGradient id="amail-f1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color: var(--surface-card)" /><stop offset="1" style="stop-color: var(--am-e4)" /></linearGradient>
            <linearGradient id="amail-f2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color: var(--am-e1)" /><stop offset="1" style="stop-color: var(--am-e2)" /></linearGradient>
          </defs>
          <path d="M0 0H168L93.500 79.500Q84 89 74.500 79.500Z" fill="url(#amail-f1)" />
          <path class="amail-in" d="M0 0H168L93.500 79.500Q84 89 74.500 79.500Z" fill="url(#amail-f2)" />
        </svg>
      </div>
      <div class="amail-note">
        <!-- 일반 알림의 움직임: 분석 완료는 돋보기가 그래프를 훑고(scan), 승인은 문서에 확인 도장이 찍히고(stamp), 종결은 도장 둘레로 물결이 번진다(close) -->
        <svg v-if="request?.category === 'analysis'" viewBox="0 0 116 60" width="116" height="60" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path class="amail-stroke" d="m40 29 9-12 9 7 7-11" pathLength="1" /><g class="amail-lens"><circle cx="52" cy="24" r="18" /><path d="m65 37 19 19" /></g></svg>
        <!-- 앞 배치 값이 없는 수율 알림: 숫자 없이 하한선 아래로 떨어지는 선만 그린다 -->
        <svg v-else-if="request?.category === 'yield'" viewBox="0 0 116 60" width="116" height="60" fill="none" stroke-linecap="round" stroke-linejoin="round"><path class="amail-limit" d="M-6 32H122" /><path class="amail-line" d="M8 20 33 15 58 19 83 14" pathLength="1" /><path class="amail-drop" :d="request.kind === 'trend' ? 'M83 14 108 27' : 'M83 14 108 50'" pathLength="1" /><circle class="amail-ripple" cx="108" :cy="request.kind === 'trend' ? 27 : 50" r="5" /><circle class="amail-yield-end" cx="108" :cy="request.kind === 'trend' ? 27 : 50" r="5" /></svg>
        <svg v-else-if="request?.category === 'review'" viewBox="0 0 116 60" width="116" height="60" fill="none" stroke="currentColor" stroke-width="2"><path d="M38 2h26l14 14v42H38zM64 2v15h14M46 30l6 6 14-14M46 47h24" /></svg>
        <svg v-else-if="request" viewBox="0 0 116 60" width="116" height="60" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M38 2h26l14 14v42H38zM64 2v15h14" /><path class="amail-stroke" d="M46 29h24" pathLength="1" /><path class="amail-stroke amail-stroke-2" d="M46 38h24" pathLength="1" /><path class="amail-stroke amail-stroke-3" d="M46 47h16" pathLength="1" /><circle v-if="request.motion === 'close'" class="amail-done" cx="78" cy="46" r="11" /><g v-if="request.motion === 'stamp' || request.motion === 'close'" class="amail-seal"><circle cx="78" cy="46" r="11" /><path class="amail-stroke amail-check" d="m73 46 4 4 7-8" pathLength="1" /></g></svg>
        <svg v-else viewBox="0 0 116 60" width="116" height="60">
          <defs><linearGradient id="amail-u1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity="0.16" /><stop offset="1" stop-color="currentColor" stop-opacity="0" /></linearGradient></defs>
          <rect class="amail-under" x="-14" :y="limitY" width="144" :height="64 - limitY" fill="url(#amail-u1)" />
          <path class="amail-limit" :d="`M-6 ${limitY}H122`" />
          <text class="amail-limtx" x="3" :y="limitY - 3">하한선</text>
          <path class="amail-line" :d="head" pathLength="1" />
          <path class="amail-drop" :d="tail()" pathLength="1" @animationend="count" />
          <circle v-for="(v, i) in before" :key="i" class="amail-pt" :style="{ animationDelay: 1.3 + i * 0.11 + 's' }" :cx="X[i]" :cy="Y(v)" r="2.6" />
          <circle class="amail-ripple" :cx="X[4]" :cy="endY()" r="5" />
          <g class="amail-end" :style="{ transformOrigin: X[4] + 'px ' + endY() + 'px' }"><circle :cx="X[4]" :cy="endY()" r="6.500" /><path :d="`M${X[4]} ${endY() - 3.600}v3.400`" /><circle class="amail-bang" :cx="X[4]" :cy="endY() + 2.900" r="0.900" /></g>
        </svg>
        <b v-if="!request && shown" class="amail-val num" :style="{ top: endY() + 24 + 'px' }">{{ shown }}</b>
      </div>
      <svg class="amail-front" viewBox="0 0 168 124" width="168" height="124">
        <defs>
          <linearGradient id="amail-b1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color: var(--surface-card)" /><stop offset="0.6" style="stop-color: var(--am-e5)" /><stop offset="1" style="stop-color: var(--am-e3)" /></linearGradient>
        </defs>
        <path d="M0 30A30 30 0 0 1 8.800 8.800L75 80.500Q84 86.500 93 80.500L159.200 8.800A30 30 0 0 1 168 30V94A30 30 0 0 1 138 124H30A30 30 0 0 1 0 94Z" fill="url(#amail-b1)" />
      </svg>
      <i class="amail-ball"><svg width="34" height="34" viewBox="0 0 34 34" fill="none"><path v-if="!request || request.category === 'yield'" d="M17 8.500v10" stroke="var(--amail-ink, var(--text-on-accent))" stroke-width="3.600" stroke-linecap="round" /><path v-if="request && request.category !== 'yield'" d="M11 8h8l5 5v14H11zM19 8v6h5M14 18h7M14 22h7" stroke="var(--amail-ink, var(--text-on-accent))" stroke-width="1.8" fill="none" /><circle v-else cx="17" cy="24.500" r="2.200" fill="var(--amail-ink, var(--text-on-accent))" /></svg></i>
    </div>
    <i class="amail-floor"></i>
  </div>
</template>

<style scoped>
.amail-float { position: relative; z-index: 2; margin-top: 118px; zoom: 1; display: grid; justify-items: center; animation: amail-float 3.4s ease-in-out 3; }
.amail { position: relative; width: 168px; height: 124px; --a1: #ff8f98; --a2: #e42939; --ac: #f04452; --ag: rgba(240, 68, 82, 0.6); --am-e1: color-mix(in srgb, var(--ac) 46%, var(--surface-card)); --am-e2: color-mix(in srgb, var(--ac) 28%, var(--surface-card)); --am-e3: color-mix(in srgb, var(--ac) 18%, var(--surface-card)); --am-e4: color-mix(in srgb, var(--ac) 11%, var(--surface-card)); --am-e5: color-mix(in srgb, var(--ac) 5%, var(--surface-card)); transform-origin: 50% 100%; animation: amail-in 0.7s cubic-bezier(0.22, 1, 0.36, 1) both; }
.amail.trend { --a1: var(--status-warn-surface); --a2: var(--status-warn); --ac: var(--status-warn); --ag: color-mix(in srgb, var(--status-warn) 60%, transparent); --amail-ink: var(--text-primary); }
/* 일반 알림: 기준색 파랑. 색조 이름(primary, neutral)은 알림 창이 넘겨 준다 */
.amail.neutral { --a1: var(--surface-muted); --a2: var(--text-sub-strong); --ac: var(--text-secondary); --ag: transparent; }
.amail.primary { --a1: color-mix(in srgb, var(--action-primary) 55%, var(--surface-card)); --a2: var(--action-primary-pressed); --ac: var(--action-primary); --ag: color-mix(in srgb, var(--action-primary) 45%, transparent); --amail-ink: var(--text-on-accent); }
.amail.primary .amail-ball { box-shadow: 0 8px 12px -4px var(--ag), inset 0 -4px 6px color-mix(in srgb, var(--action-primary-pressed) 45%, transparent); }
.amail-back { position: absolute; inset: 0; border-radius: 30px; background: linear-gradient(180deg, var(--am-e1) 0%, var(--am-e2) 50%, var(--am-e4) 100%); box-shadow: inset 0 10px 18px color-mix(in srgb, var(--a2) 30%, transparent), 0 18px 26px -14px color-mix(in srgb, var(--a2) 40%, transparent); }
.amail-flap { position: absolute; left: 0; top: 0; z-index: 4; width: 168px; height: 92px; transform-origin: 50% 0; filter: drop-shadow(0 5px 6px rgba(90, 80, 160, 0.22)); animation: amail-flap 0.55s cubic-bezier(0.45, 0, 0.25, 1) 0.45s both; }
.amail-flap svg, .amail-note svg, .amail-ball svg { display: block; }
.amail-flap svg { clip-path: inset(0 round 30px 30px 0 0); }
.amail-in { opacity: 0; animation: amail-side 0.55s cubic-bezier(0.45, 0, 0.25, 1) 0.45s both; }
/* 쪽지: 봉투 안에서 위로 올라온다 */
.amail-note { position: absolute; z-index: 1; left: 12px; top: -72px; width: 144px; height: 132px; padding: 12px 14px 0; box-sizing: border-box; border-radius: 16px; background: #fff; box-shadow: 0 10px 22px -10px rgba(60, 50, 140, 0.5), 0 0 0 1px rgba(2, 32, 71, 0.05); animation: amail-rise 0.5s cubic-bezier(0.22, 1.2, 0.36, 1) 0.8s both; }
.amail-note svg { overflow: visible; color: var(--ac); }
.amail-limit { fill: none; stroke: var(--ac); stroke-width: 1; stroke-dasharray: 3 3; opacity: 0.8; }
.amail-line { fill: none; stroke: #3182f6; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 1; stroke-dashoffset: 1; animation: amail-draw 0.35s linear 1.3s forwards; }
.amail-drop { fill: none; stroke: var(--ac); stroke-width: 2.2; stroke-linecap: butt; stroke-dasharray: 1; stroke-dashoffset: 1; animation: amail-draw 0.16s linear 1.65s forwards; }
.amail-pt { fill: #fff; stroke: #3182f6; stroke-width: 1.6; opacity: 0; animation: amail-fade 0.2s ease-out forwards; }
.amail-end { transform: scale(0); animation: amail-pop 0.4s cubic-bezier(0.3, 1.9, 0.5, 1) 1.81s forwards; }
.amail-end circle { fill: var(--ac); stroke: #fff; stroke-width: 1.4; }
.amail-end path { stroke: #fff; stroke-width: 1.7; stroke-linecap: round; fill: none; }
.amail-end circle.amail-bang { fill: #fff; stroke: none; }
.amail-limtx { font-size: 6.500px; font-weight: 600; fill: var(--ac); }
.amail-ripple { fill: none; stroke: var(--ac); stroke-width: 1.4; transform-box: fill-box; transform-origin: center; opacity: 0; animation: amail-ripple 1.7s ease-out 1.9s 3; }
.amail-val { position: absolute; right: 22px; padding: 3px 8px; border-radius: 9px; background: var(--ac); color: #fff; font-size: 15px; font-weight: 700; line-height: 1.2; box-shadow: 0 6px 10px -4px var(--ag); transform-origin: 80% 0; animation: amail-tag 0.4s cubic-bezier(0.3, 1.7, 0.5, 1) both; }
.amail-front { position: absolute; left: 0; top: 0; z-index: 2; display: block; filter: drop-shadow(0 -4px 7px rgba(90, 80, 160, 0.22)); }
.amail-ball { position: absolute; z-index: 5; right: -12px; top: 22px; width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; background: radial-gradient(circle at 34% 30%, #fff 0 6%, var(--a1) 24%, var(--a2) 80%); box-shadow: 0 8px 12px -4px var(--ag), inset 0 -4px 6px rgba(120, 0, 20, 0.22); animation: amail-pop 0.5s cubic-bezier(0.3, 1.7, 0.5, 1) 0.5s both, amail-beat 2.6s ease-in-out 3s 3; }
.amail-floor { width: 130px; height: 18px; margin-top: 12px; border-radius: 50%; background: radial-gradient(closest-side, rgba(70, 60, 140, 0.35), transparent); filter: blur(4px); }
.amail-yield-end { fill: var(--ac); stroke: var(--surface-card); stroke-width: 1.4; transform-box: fill-box; transform-origin: center; transform: scale(0); animation: amail-pop 0.4s cubic-bezier(0.3, 1.9, 0.5, 1) 1.81s forwards; }
.amail-stroke { stroke-dasharray: 1; stroke-dashoffset: 1; animation: amail-draw 0.3s ease-out 1.3s forwards; }
.amail-stroke-2 { animation-delay: 1.45s; }
.amail-stroke-3 { animation-delay: 1.6s; }
.amail-lens { transform-box: fill-box; transform-origin: center; animation: amail-scan 1.6s ease-in-out 1.6s 2; }
.amail-seal { transform-box: fill-box; transform-origin: center; transform: scale(0); animation: amail-pop 0.4s cubic-bezier(0.3, 1.9, 0.5, 1) 1.85s forwards; }
.amail-seal circle { fill: var(--ac); stroke: var(--surface-card); stroke-width: 1.4; }
.amail-seal .amail-check { stroke: var(--text-on-accent); stroke-width: 2.2; animation-duration: 0.25s; animation-delay: 2.15s; }
.amail-done { fill: none; stroke: var(--ac); stroke-width: 1.4; transform-box: fill-box; transform-origin: center; opacity: 0; animation: amail-ripple 1.7s ease-out 2.3s 2; }
@keyframes amail-scan { 0%, 100% { transform: translate(0, 0); } 30% { transform: translate(-7px, 3px); } 70% { transform: translate(7px, -3px); } }
@keyframes amail-in { 0% { opacity: 0; transform: translateY(-46px) scale(0.92); } 55% { opacity: 1; transform: translateY(0) scale(1.03, 0.96); } 78% { transform: translateY(-3px) scale(0.99, 1.02); } 100% { opacity: 1; transform: none; } }
@keyframes amail-flap { 0% { transform: perspective(900px) rotateX(0deg); z-index: 4; } 49% { z-index: 4; } 50% { z-index: 0; } 100% { transform: perspective(900px) rotateX(-180deg); z-index: 0; } }
@keyframes amail-side { 0%, 49% { opacity: 0; } 50%, 100% { opacity: 1; } }
@keyframes amail-rise { from { transform: translateY(88px); opacity: 0; } 12% { opacity: 1; } to { transform: none; opacity: 1; } }
@keyframes amail-draw { to { stroke-dashoffset: 0; } }
@keyframes amail-fade { to { opacity: 1; } }
@keyframes amail-pop { from { transform: scale(0); } to { transform: scale(1); } }
@keyframes amail-ripple { 0% { transform: scale(1); opacity: 0.7; } 70%, 100% { transform: scale(3.2); opacity: 0; } }
@keyframes amail-tag { from { transform: scale(0.4); opacity: 0; } to { transform: scale(1); opacity: 1; } }
@keyframes amail-beat { 0%, 30%, 100% { transform: scale(1); } 8% { transform: scale(1.2); } 16% { transform: scale(0.95); } }
@keyframes amail-float { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
@media (prefers-reduced-motion: reduce) { .amail-float, .amail, .amail-ball, .amail-note, .amail-ripple, .amail-val { animation: none; } .amail-flap { animation: none; transform: rotateX(-180deg); z-index: 0; } .amail-in, .amail-pt { animation: none; opacity: 1; } .amail-line, .amail-drop { animation: none; stroke-dashoffset: 0; } .amail-end { animation: none; transform: none; } }
@media (prefers-reduced-motion: reduce) { .amail-stroke { animation: none; stroke-dashoffset: 0; } .amail-lens, .amail-done { animation: none; } .amail-seal, .amail-yield-end { animation: none; transform: none; } }
</style>
