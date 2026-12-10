<script setup>
// 물어보기의 얼굴. bot-avatars(MIT)의 밝은 노란 꽃을 캔버스에 그린다(모양은 KIND, 색은 COLOR만 바꾼다). 둘러보고 눈을 깜빡인다.
// happy이면 입이 생기고 웃으면서 통통 뛴다(패키지의 working 상태)
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { BotAvatarSim, autoInk, botAvatarPresets, botAvatarShapes, drawBotAvatarFrame } from 'bot-avatars'

const props = defineProps({
  size: { type: Number, default: 64 }, // 얼굴의 크기. 뛰는 자리까지 치면 1.5배를 차지한다
  happy: { type: Boolean, default: false }, // 웃으면서 뛴다
  calm: { type: Boolean, default: false }, // 웃지 않을 때는 멈춘 그림 한 장만 둔다(늘 떠 있는 단추에서 쉬는 동안 매 프레임 그리지 않게)
})

const OVERSCAN = 1.5 // 패키지가 뛰는 자리로 잡는 여유
const KIND = 'flower'
const COLOR = '#FFE45C'
const preset = botAvatarPresets[KIND]
const canvas = ref(null)
let sim = null
let frame = 0
let last = 0
let later = 0
let cfg = null

function setUp() {
  const el = canvas.value
  const ctx = el?.getContext('2d')
  if (!ctx) return null
  const ratio = Math.min(2, window.devicePixelRatio || 1)
  el.width = el.height = Math.round(props.size * OVERSCAN * ratio)
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  cfg = {
    path: new Path2D(botAvatarShapes[KIND]),
    face: props.happy ? 'mouth' : 'eyes',
    faceX: preset.faceX,
    faceY: preset.faceY,
    faceScale: preset.faceScale,
    color: COLOR,
    ink: autoInk(COLOR),
    shading: 'fabric',
    shadow: 0.8,
    highlight: 1.45,
    light: 295,
    rim: 0.6,
    spread: 1.6,
    depth: 0.65,
    roundness: 1,
    fur: { length: 1, density: 1.6, fuzz: 0.9, clumps: 0.4, curl: 0.7, gravity: 0.9 },
    vivid: 0,
    typeKey: KIND,
    brightness: 1.22,
    saturation: 1.35,
    still,
    furOnIdle: true,
    whirl: { strength: 0, size: 1, width: 1, length: 1, tilt: 1 },
    wear: { hat: 'none', glasses: 'none', headphones: false, bowTie: false, color: '#27272b', fabric: true },
    theme: 'light',
    dpr: ratio,
  }
  return { ctx, still }
}

function stop() {
  cancelAnimationFrame(frame)
  clearTimeout(later)
}
let restSim
// 쉬는 자세로 돌아가는 데 쓰는 시간. 벽시계가 아니라 그린 프레임이 나아간 시간으로 센다(프레임이 느려도 끝까지 섞인 뒤에 바뀐다)
const SETTLE_SECONDS = 0.6
let settle = -1
const mixPose = (from, to, t) => {
  const out = {}
  for (const key of Object.keys(to)) out[key] = Array.isArray(to[key]) ? to[key].map((value, i) => (from[key]?.[i] ?? value) + (value - (from[key]?.[i] ?? value)) * t) : from[key] + (to[key] - from[key]) * t
  return out
}
function start() {
  stop()
  const ready = setUp()
  if (!ready) return
  sim ??= new BotAvatarSim(0.37, props.happy ? 'working' : 'default')
  const paint = () => drawBotAvatarFrame(ready.ctx, props.size, sim.pose, cfg)
  if (ready.still || (props.calm && !props.happy)) {
    // 멈춘 그림은 언제나 쉬는 자세로 그린다. 뛰던 자세를 그대로 굳히면 얼굴이 들리거나 눌린 채 남는다
    restSim ??= new BotAvatarSim(0.37, 'default')
    const still = () => drawBotAvatarFrame(ready.ctx, props.size, restSim.pose, cfg)
    still()
    // 털은 쉬는 틈에 조금씩 구워진다. 다 구워질 때까지 몇 번 더 그려, 처음 그림과 올렸다 뗀 뒤의 그림이 같게 한다
    let again = 0
    const more = () => { still(); if (++again < 8) later = setTimeout(more, 400) }
    later = setTimeout(more, 400)
    return
  }
  last = performance.now()
  const loop = (now) => {
    const step = Math.min(0.05, (now - last) / 1000)
    sim.update(step)
    last = now
    if (settle < 0) paint()
    else {
      // 웃음이 그친 뒤: 뛰던 자세에서 쉬는 자세로 조금씩 섞어 간다. 다 섞이면 멈춘 그림으로 바꾼다(그 그림과 같은 자세라 튀지 않는다)
      settle += step
      const t = Math.min(1, settle / SETTLE_SECONDS)
      restSim ??= new BotAvatarSim(0.37, 'default')
      drawBotAvatarFrame(ready.ctx, props.size, mixPose(sim.pose, restSim.pose, t * t * (3 - 2 * t)), cfg)
      if (t >= 1) { settle = -1; return start() }
    }
    frame = requestAnimationFrame(loop)
  }
  frame = requestAnimationFrame(loop)
}

// 표정만 바꾼다. 그리는 고리는 그대로 돌고, 움직임 줄이기에서는 멈춘 그림을 한 번 다시 그린다
watch(() => props.happy, (happy) => {
  if (!cfg || !sim) return
  cfg.face = happy ? 'mouth' : 'eyes'
  if (cfg.still) return start()
  sim.setState(happy ? 'working' : 'default')
  if (!props.calm) return
  // 웃기 시작하면 고리를 돌리고, 그치면 쉬는 자세로 섞어 간 뒤 멈춘 그림으로 바꾼다
  if (happy) { settle = -1; start() }
  else settle = 0
})
onMounted(start)
onBeforeUnmount(stop)
</script>

<template>
  <span class="abot" :style="{ width: size + 'px', height: size + 'px' }" aria-hidden="true">
    <canvas ref="canvas" class="abot-face" :style="{ width: size * OVERSCAN + 'px', height: size * OVERSCAN + 'px' }"></canvas>
  </span>
</template>

<style scoped>
.abot { position: relative; display: inline-grid; place-items: center; flex: none; }
.abot-face { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -55%); pointer-events: none; }
</style>
