<script setup>
// Agent의 구슬. thinking-orbs(MIT)의 그리기 엔진만 가져다 캔버스에 그린다. 엔진은 React 없이 돈다.
// 쉬는 동안은 working(기울어진 궤도를 도는 점), 일하는 동안은 solving, connecting, breathing을 쓴다.
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { MODE_FRAMES, paintFrame, resolvePreset } from 'thinking-orbs/engine'

const props = defineProps({
  state: { type: String, default: 'working' }, // working, solving, connecting, breathing, searching, weaving, composing
  size: { type: Number, default: 64 }, // 화면에 보이는 크기
  bold: { type: Boolean, default: false }, // 점을 더 크고 진하게(얼굴 뒤에 깔 때)
  still: { type: Boolean, default: false }, // 멈춘 그림 한 장만(일이 끝난 뒤)
})

const TINT = { r: 49, g: 130, b: 246 } // --primary
// 큰 구슬은 점을 더 많이, 더 잘게 그린다
const COUNTS = ['latRings', 'lonDensity', 'orbitN', 'ghostN', 'nodeN', 'signals', 'strandN', 'segs']
const RADII = ['rBase', 'rDepth', 'ghostR', 'partR', 'partRDepth', 'nodeR', 'nodeRDepth']
const canvas = ref(null)
let frame = 0
let draw = () => {}

function dense(opts, mode) {
  const out = { ...opts }
  // 점이 빽빽한 공(globe, rubik)은 점을 잘게, 성긴 모양은 점을 그대로 두고 수만 늘린다
  const packed = mode === 'globe' || mode === 'rubik'
  for (const k of COUNTS) if (k in out) out[k] = Math.round(out[k] * (packed ? 1.6 : 2))
  for (const k of RADII) if (k in out) out[k] = out[k] * (packed ? 0.78 : 1.1)
  if (mode === 'orbits') Object.assign(out, { particles: 5, ghostA: 0.75 })
  return out
}

function setUp() {
  const el = canvas.value
  const ctx = el?.getContext('2d')
  if (!ctx) return
  // 엔진은 64, 32, 20 세 크기로만 다듬어져 있다. 가까운 것으로 그리고 캔버스를 늘려 맞춘다
  const base = props.size >= 48 ? 64 : props.size >= 30 ? 32 : 20
  const ratio = Math.min(2, window.devicePixelRatio || 1)
  const scale = (props.size / base) * ratio
  el.width = Math.round(props.size * ratio)
  el.height = Math.round(props.size * ratio)
  const preset = resolvePreset(props.state, base)
  const opts = props.size >= 96 ? dense(preset.opts, preset.mode) : { ...preset.opts }
  // 작은 구슬(48 미만): 엔진의 작은 크기 설정은 뒤쪽 점을 반쯤 흐리게 두어 흰 바탕에서 거의 안 보인다. 뒤쪽 점을 진하게, 조금 더 많이 그린다
  if (props.size < 48) {
    if ('ghostA' in opts) opts.ghostA = 0.95
    if ('ghostN' in opts && opts.ghostN) opts.ghostN = Math.round(opts.ghostN * 1.4)
    if ('ghostR' in opts) opts.ghostR = opts.ghostR * 1.45
    if ('inkFar' in opts) opts.inkFar = 0.88
  }
  if (props.bold) {
    for (const k of RADII) if (k in opts) opts[k] = opts[k] * 1.5
    if ('dimBase' in opts) opts.dimBase = 0.8
    if ('inkFar' in opts) opts.inkFar = 0.85
  }
  const speed = preset.speed * (props.state === 'working' ? 0.7 : 1)
  draw = (seconds) => {
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    ctx.clearRect(0, 0, base, base)
    paintFrame(ctx, MODE_FRAMES[preset.mode](base, seconds * speed, opts), false, TINT)
  }
}

function loop() {
  draw(performance.now() / 1000)
  frame = requestAnimationFrame(loop)
}

// 화면에 보일 때만 돈다. 멈춘 그림이거나 움직임 줄이기 설정이면 한 장만 그린다
let seen = true
let watcher
function play() {
  cancelAnimationFrame(frame)
  if (props.still || window.matchMedia('(prefers-reduced-motion: reduce)').matches) draw(0.6)
  else if (seen) frame = requestAnimationFrame(loop)
}
function start() {
  setUp()
  play()
}

onMounted(() => {
  start()
  watcher = new IntersectionObserver(([e]) => {
    seen = e.isIntersecting
    play()
  })
  watcher.observe(canvas.value)
})
watch(() => [props.state, props.size, props.bold, props.still], start)
onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  watcher?.disconnect()
})
</script>

<template>
  <canvas ref="canvas" class="aorb" :style="{ width: size + 'px', height: size + 'px' }" aria-hidden="true"></canvas>
</template>

<style scoped>
.aorb { display: block; flex: none; }
</style>
