<script setup>
// 로그인 화면의 광고 한 편에서 글과 숫자를 맡는다. 배경 영상의 시간 t(초)에 맞춰 자막을 얹는다.
// 영상의 흐름(15초): 부품이 모여 타정기가 됨(0~3), 클린룸에서 정상 가동(3~5.7), 멈춤과 가루(5.7~6.3), 알약이 갈라짐(6.3~8.1),
// AI Agent가 기계를 훑고 판을 띄워 스스로 일함(9~13.2), 품질 담당자가 검토하고 승인(13.2~15). 영상이 끝나면 로고가 가운데에 뜬다(15~).
// 자막은 레퍼런스 광고의 화면 요소처럼 그린다: 채움 없는 얇은 흰 선의 틀과 고리가 푸르게 눌린 영상 위에 은은하게 빛난다.
// 영상에는 읽을 수 있는 글자가 없다. 글과 숫자는 모두 여기서 그리고, 숫자는 Batch 851의 값이다(97.82에서 96.506, 하한선 97.684)
import { computed } from 'vue'

const props = defineProps({
  t: { type: Number, required: true }, // 지금 시간(초)
  total: { type: Number, required: true }, // 한 바퀴의 길이(초)
  logo: { type: String, required: true },
})
const AT = { run: 3, fault: 5.7, macro: 6.3, crack: 6.6, back: 8.1, agent: 9, handoff: 13.2, end: 15 }
const FROM = 97.82, TO = 96.506, LIMIT = 97.684
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const ease = (v) => { const x = clamp(v); return x * x * (3 - 2 * x) }
const lerp = (a, b, k) => a + (b - a) * k
// from에 나타나 to에 사라진다(각 0.35초)
const span = (from, to) => ease((props.t - from) / 0.35) * (1 - ease((props.t - to) / 0.35))

const fall = computed(() => ease((props.t - AT.crack) / 1.3))
const value = computed(() => lerp(FROM, TO, fall.value))
const low = computed(() => value.value < LIMIT)
const chart = computed(() => {
  const past = [97.9, 97.74, 97.86, 97.8, 97.84, FROM], y = (v) => 70 - ((v - 96.3) / 1.8) * 62
  const dots = [...past.map((v, i) => [i * 60, y(v)]), [360, y(value.value)]]
  return { line: dots.map((d) => d[0] + ',' + d[1].toFixed(1)).join(' '), end: dots[6], limit: y(LIMIT) }
})
// 금이 가는 순간의 충격: 화면 가장자리가 붉게 번쩍이고 숫자가 한 번 튄다
const hit = computed(() => { const k = (props.t - AT.crack) / 0.9; return k < 0 || k > 1 ? 0 : Math.sin(Math.PI * k) })

// Agent가 하는 일. 영상의 장면(훑기, 할 일 목록, 그래프, 문서)과 같은 때에 맞춘다
const STEPS = [
  { name: '이상 감지', from: 9, to: 9.9, say: '타정 수율 96.506, 하한선보다 1.178 낮음' },
  { name: '발생 보고서', from: 9.9, to: 11, say: 'Batch 851 발생 보고서 초안 작성' },
  { name: 'RCA 분석', from: 11, to: 12.4, say: '6M 자료와 유사 사례를 대조해 원인 후보 정리' },
  { name: 'CAPA', from: 12.4, to: 13.4, say: '조치 계획 초안 작성, 검토 요청' },
]
const steps = computed(() => STEPS.map((s) => { const k = (props.t - s.from) / (s.to - s.from); return { ...s, state: k < 0 ? 'wait' : k < 1 ? 'run' : 'done', k: clamp(k) } }))
const at = computed(() => steps.value.findIndex((s) => s.state === 'run'))
const line = computed(() => {
  if (props.t >= AT.handoff + 0.2) { const text = '품질 담당자가 검토하고 승인'; return text.slice(0, Math.round(text.length * clamp((props.t - AT.handoff - 0.2) / 0.8))) }
  if (at.value < 0) return ''
  const s = steps.value[at.value]
  return s.say.slice(0, Math.round(s.say.length * clamp(s.k / 0.7)))
})
// 둥근 계기: 96.3에서 98.1 사이를 한 바퀴의 4분의 3으로 편다
const R = 62, ARC = 2 * Math.PI * R * 0.75
const dial = computed(() => ARC * clamp((value.value - 96.3) / 1.8))
const limitAngle = -225 + 270 * ((LIMIT - 96.3) / 1.8)
const hud = computed(() => 1 - ease((props.t - AT.end) / 0.5)) // 마무리에서 틀은 모두 걷힌다
const finale = computed(() => ease((props.t - AT.end) / 0.6) * (1 - ease((props.t - (props.total - 0.4)) / 0.4)))
</script>

<template>
  <div class="story" aria-hidden="true">
    <i class="story-grade" :style="{ opacity: 0.62 * (1 - finale) }"></i>
    <i class="story-hit" :style="{ opacity: hit * 0.8 }"></i>

    <div class="story-hud" :style="{ opacity: hud }">
      <!-- 위 왼쪽: 제목 틀 -->
      <header class="hud story-title" :style="{ opacity: span(0.3, AT.end) }">
        <small>SK AX<i>BATCH 851</i></small>
        <h2>제약 제조 공정의 <b>수율 AI Agent</b></h2>
      </header>

      <!-- 위 오른쪽: 타정 수율 계기 -->
      <section class="story-dial" :class="{ low }" :style="{ opacity: span(AT.run - 0.4, AT.end), transform: `scale(${1 + hit * 0.08})` }">
        <svg viewBox="-90 -90 180 180">
          <circle class="dial-ticks" r="82" />
          <circle class="dial-track" :r="R" :stroke-dasharray="ARC + ' 999'" transform="rotate(135)" />
          <circle class="dial-value" :r="R" :stroke-dasharray="dial + ' 999'" transform="rotate(135)" />
          <line class="dial-limit" x1="52" x2="74" y1="0" y2="0" :transform="`rotate(${limitAngle})`" />
        </svg>
        <p><small>타정 수율</small><strong>{{ value.toFixed(low ? 3 : 2) }}</strong><span>%</span></p>
      </section>

      <!-- 가운데: 알약이 갈라지는 장면에서 잡는 고리 -->
      <svg class="story-lock" viewBox="-200 -200 400 400" :style="{ opacity: span(AT.macro + 0.1, AT.back), transform: `translate(-50%, -50%) scale(${1.25 - 0.25 * ease((t - AT.macro) / 0.6)})` }">
        <circle class="lock-ticks" r="186" />
        <circle class="lock-ring" r="160" />
        <circle class="lock-ring thin" r="128" />
        <path class="lock-arc" d="M-186,0 A186,186 0 0 1 0,-186" />
        <path class="lock-mark" d="M0,-150 l-9,-14 h18 z M150,0 l14,-9 v18 z M-150,0 l-14,-9 v18 z" />
      </svg>
      <p class="story-lock-text" :style="{ opacity: span(AT.crack + 0.2, AT.back) }">하한선 {{ LIMIT }}<b>{{ Math.max(0, LIMIT - value).toFixed(3) }} 낮음</b></p>

      <!-- 아래 오른쪽: 수율 추이 틀 -->
      <section class="hud story-trend" :class="{ low }" :style="{ opacity: span(AT.run, AT.end) }">
        <small>수율 추이<i>하한선 {{ LIMIT }}</i></small>
        <svg viewBox="-6 0 376 80" preserveAspectRatio="none">
          <line class="limit" x1="0" x2="364" :y1="chart.limit" :y2="chart.limit" />
          <polyline class="trend" :points="chart.line" />
          <circle class="dot" :cx="chart.end[0]" :cy="chart.end[1]" r="4" />
        </svg>
      </section>

      <!-- 오른쪽 가운데: Agent의 네 단계 -->
      <ol class="story-steps" :style="{ opacity: span(AT.agent - 0.3, AT.end) }">
        <li v-for="(s, i) in steps" :key="s.name" :class="s.state">
          <b>{{ i + 1 }}</b><span>{{ s.name }}</span><i><u :style="{ transform: `scaleX(${s.k})` }"></u></i>
        </li>
      </ol>

      <!-- 아래 왼쪽: Agent가 지금 하는 일 -->
      <footer class="hud story-agent" :style="{ opacity: span(AT.agent - 0.3, AT.end) }">
        <small>AI AGENT<i>{{ at >= 0 ? steps[at].name : '승인' }}</i></small>
        <p>{{ line }}<u></u></p>
      </footer>
    </div>

    <!-- 마무리: 틀이 걷히고 흐려진 영상 위에 로고가 바로 올라온다 -->
    <section class="story-end" :style="{ opacity: finale, backdropFilter: `blur(${finale * 14}px)` }">
      <img :src="logo" alt="" :style="{ transform: `scale(${0.9 + 0.1 * finale})` }" />
      <p>제약 제조 공정의 수율 AI Agent</p>
    </section>
  </div>
</template>

<style scoped>
/* 레퍼런스의 화면 요소 방식: 영상을 짙은 파랑으로 누르고, 그 위에 채움 없는 얇은 흰 선과 글이 은은하게 빛난다 */
.story { position: absolute; inset: 0; pointer-events: none; color: var(--text-on-accent); --edge: clamp(var(--space-24), 4.5vw, 80px); --ink: var(--text-primary); --line: color-mix(in srgb, var(--text-on-accent) 78%, transparent); --faint: color-mix(in srgb, var(--text-on-accent) 30%, transparent); --glow: color-mix(in srgb, var(--action-primary) 70%, transparent); text-shadow: 0 0 12px var(--glow), 0 1px 3px color-mix(in srgb, var(--ink) 70%, transparent); }
.story-grade { position: absolute; inset: 0; background: linear-gradient(160deg, color-mix(in srgb, var(--action-primary-pressed) 55%, var(--ink)), var(--ink)); opacity: 0.62; mix-blend-mode: multiply; }
.story-grade::after { content: ''; position: absolute; inset: 0; background: color-mix(in srgb, var(--action-primary) 22%, transparent); mix-blend-mode: screen; }
.story-hit { position: absolute; inset: 0; box-shadow: inset 0 0 200px 30px color-mix(in srgb, var(--status-danger) 75%, transparent); }
.story-hud { position: absolute; inset: 0; }
.story small { display: flex; gap: var(--space-12); font-size: var(--font-11); font-weight: 600; letter-spacing: 0.24em; }
.story small i { font-style: normal; font-weight: 500; letter-spacing: 0.14em; opacity: 0.7; }

/* 틀: 채움 없이 얇은 선, 왼쪽 위와 오른쪽 아래 모서리만 굵게 꺾는다 */
.hud { position: absolute; padding: var(--space-12) var(--space-16); border: 1px solid var(--faint); border-radius: var(--radius-8); background: color-mix(in srgb, var(--text-on-accent) 4%, transparent); box-shadow: 0 0 18px color-mix(in srgb, var(--action-primary) 28%, transparent), inset 0 0 22px color-mix(in srgb, var(--action-primary) 14%, transparent); }
.hud::before, .hud::after { content: ''; position: absolute; width: 16px; height: 16px; border: 2px solid var(--line); }
.hud::before { left: -1px; top: -1px; border-right: 0; border-bottom: 0; border-top-left-radius: var(--radius-8); }
.hud::after { right: -1px; bottom: -1px; border-left: 0; border-top: 0; border-bottom-right-radius: var(--radius-8); }

.story-title { left: var(--edge); top: clamp(var(--space-24), 6vh, 60px); display: grid; gap: var(--space-8); }
.story-title h2 { margin: 0; font-size: clamp(var(--font-18), 2vw, var(--font-28)); font-weight: 300; letter-spacing: 0.02em; }
.story-title h2 b { font-weight: 700; }

.story-dial { position: absolute; right: var(--edge); top: clamp(var(--space-20), 5vh, 52px); width: clamp(150px, 15vw, 210px); aspect-ratio: 1; display: grid; place-items: center; }
.story-dial svg { position: absolute; inset: 0; overflow: visible; filter: drop-shadow(0 0 8px var(--glow)); }
.story-dial circle { fill: none; }
.dial-ticks { stroke: var(--faint); stroke-width: 6; stroke-dasharray: 1.5 7; animation: story-spin 40s linear infinite; transform-origin: center; }
.dial-track { stroke: var(--faint); stroke-width: 3; }
.dial-value { stroke: var(--text-on-accent); stroke-width: 5; stroke-linecap: round; }
.dial-limit { stroke: var(--line); stroke-width: 2; }
.story-dial.low .dial-value, .story-dial.low .dial-limit { stroke: var(--status-danger); }
.story-dial p { position: relative; margin: 0; display: grid; justify-items: center; gap: 2px; }
.story-dial strong { font-size: clamp(var(--font-24), 2.8vw, 40px); line-height: 1; font-weight: 600; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
.story-dial span { font-size: var(--font-12); opacity: 0.8; }
/* 떨어진 값은 흰 숫자 그대로 두고 고리와 밑줄만 붉게 한다(붉은 글자는 영상 위에서 번져 읽기 어렵다) */
.story-dial.low strong { text-shadow: 0 0 10px var(--status-danger), 0 1px 3px color-mix(in srgb, var(--ink) 80%, transparent); }
.story-dial.low small { color: var(--text-on-accent); }

.story-lock { position: absolute; left: 50%; top: 52%; width: min(62vh, 46vw); overflow: visible; filter: drop-shadow(0 0 10px var(--glow)); }
.story-lock * { fill: none; stroke: var(--line); }
.lock-ticks { stroke: var(--faint); stroke-width: 8; stroke-dasharray: 2 9; animation: story-spin 30s linear infinite reverse; transform-origin: center; }
.lock-ring { stroke-width: 1.5; }
.lock-ring.thin { stroke: var(--faint); stroke-width: 1; }
.lock-arc { stroke-width: 4; stroke-linecap: round; animation: story-spin 6s linear infinite; transform-origin: center; }
.lock-mark { fill: var(--line); stroke: none; }
.story-lock-text { position: absolute; left: 0; right: 0; top: calc(52% + min(33vh, 24.5vw)); margin: 0; display: flex; justify-content: center; align-items: center; gap: var(--space-12); font-size: var(--font-14); letter-spacing: 0.08em; }
.story-lock-text b { padding: 1px var(--space-8); border: 1px solid var(--status-danger); border-radius: var(--radius-8); color: var(--text-on-accent); background: color-mix(in srgb, var(--status-danger) 55%, transparent); letter-spacing: 0.02em; }

.story-trend { right: var(--edge); bottom: clamp(var(--space-24), 6vh, 60px); width: clamp(220px, 24vw, 340px); display: grid; gap: var(--space-8); }
.story-trend svg { width: 100%; height: 64px; overflow: visible; filter: drop-shadow(0 0 6px var(--glow)); }
.limit { stroke: var(--line); stroke-width: 1; stroke-dasharray: 4 4; }
.trend { fill: none; stroke: var(--text-on-accent); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; vector-effect: non-scaling-stroke; }
.dot { fill: var(--text-on-accent); }
.low .trend { stroke: var(--status-danger); }
.low .dot { fill: var(--status-danger); }

.story-steps { position: absolute; right: var(--edge); top: 50%; transform: translateY(-50%); width: clamp(200px, 20vw, 280px); display: grid; gap: var(--space-12); margin: 0; padding: 0; list-style: none; }
.story-steps li { display: grid; grid-template-columns: 22px auto; grid-template-rows: auto auto; column-gap: var(--space-8); row-gap: var(--space-4); align-items: center; font-size: var(--font-13); letter-spacing: 0.06em; opacity: 0.5; transition: opacity 0.2s ease; }
.story-steps b { grid-row: 1 / 3; display: grid; place-items: center; width: 22px; height: 22px; border: 1px solid var(--line); border-radius: 50%; font-size: var(--font-11); font-weight: 600; }
.story-steps i { height: 6px; border: 1px solid var(--faint); border-radius: 3px; overflow: hidden; }
.story-steps u { display: block; height: 100%; background: var(--text-on-accent); transform-origin: left; text-decoration: none; }
.story-steps li.run, .story-steps li.done { opacity: 1; }
.story-steps li.run b { background: var(--text-on-accent); color: var(--ink); text-shadow: none; box-shadow: 0 0 12px var(--glow); }

.story-agent { left: var(--edge); bottom: clamp(var(--space-24), 6vh, 60px); width: min(46vw, 620px); display: grid; gap: var(--space-8); }
.story-agent p { margin: 0; min-height: 30px; display: flex; align-items: center; gap: var(--space-8); font-size: clamp(var(--font-15), 1.7vw, var(--font-24)); font-weight: 500; letter-spacing: 0; font-variant-numeric: tabular-nums; }
.story-agent u { width: 2px; height: 1em; background: var(--text-on-accent); text-decoration: none; animation: story-blink 0.7s steps(2) infinite; }

.story-end { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: var(--space-20); background: radial-gradient(ellipse at center, color-mix(in srgb, var(--surface-card) 92%, transparent) 0%, color-mix(in srgb, var(--surface-card) 74%, transparent) 60%, color-mix(in srgb, var(--surface-card) 58%, transparent) 100%); color: var(--text-primary); text-shadow: none; }
.story-end img { height: clamp(120px, 22vh, 220px); width: auto; filter: drop-shadow(0 6px 18px color-mix(in srgb, var(--text-primary) 14%, transparent)); }
.story-end p { margin: 0; font-size: clamp(var(--font-16), 1.9vw, var(--font-24)); font-weight: 600; letter-spacing: 0.2em; }
@keyframes story-blink { 50% { opacity: 0; } }
@keyframes story-spin { to { transform: rotate(360deg); } }
@media (max-width: 800px) {
  .story-steps, .story-trend { display: none; }
  .story-dial { width: 120px; }
  .story-agent { width: auto; right: var(--edge); }
  .story-end p { letter-spacing: 0.06em; }
}
@media (prefers-reduced-motion: reduce) { .story-agent u, .dial-ticks, .lock-ticks, .lock-arc { animation: none; } }
</style>
