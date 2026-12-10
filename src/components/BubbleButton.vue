<script setup>
// 주 단추에 방울 효과를 더한 것. 마우스를 올리거나 자판 초점이 가면 단추에서 방울 여섯 개가 왼쪽 위와 오른쪽 아래로 튀어 나갔다 사라진다.
// 방울은 단추 뒤 겹에 있고 SVG 필터가 끈적하게 잇는다. 색은 주 단추 토큰을 그대로 쓴다. 한 번 시작한 효과는 끝까지 돈다
import { ref, useId, watch } from 'vue'

// 부품에 준 그 밖의 속성(id, aria-describedby 등)은 겉 틀이 아니라 단추가 받는다
defineOptions({ inheritAttrs: false })
const props = defineProps({
  type: { type: String, default: 'button' },
  disabled: { type: Boolean, default: false },
})
const goo = 'bubble-goo-' + useId()
const playing = ref(false)
// 도는 중에는 다시 시작하지 않는다. 비활성이 되면 거기서 끝낸다(다시 켜질 때 처음부터 돌지 않게)
function play() {
  if (props.disabled || playing.value || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  playing.value = true
}
watch(() => props.disabled, (off) => { if (off) playing.value = false })
</script>

<template>
  <span class="bubble" :class="{ playing: playing && !disabled }">
    <svg class="bubble-defs" width="0" height="0" aria-hidden="true" focusable="false">
      <defs>
        <filter :id="goo">
          <feGaussianBlur in="SourceGraphic" stdDeviation="6" result="blur" />
          <feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 19 -9" result="goo" />
          <feComposite in="SourceGraphic" in2="goo" />
        </filter>
      </defs>
    </svg>
    <span class="bubble-fx" :style="playing && !disabled ? { filter: `url(#${goo})` } : null" aria-hidden="true" @animationend="$event.target.dataset.last !== undefined && (playing = false)">
      <i class="bubble-body"></i>
      <i v-for="n in 3" :key="'a' + n" class="bubble-dot up" :class="'d' + n"></i>
      <i v-for="n in 3" :key="'b' + n" class="bubble-dot down" :class="'d' + n" :data-last="n === 3 ? '' : undefined"></i>
    </span>
    <button v-bind="$attrs" class="btn primary btn-lg bubble-btn" :type="type" :disabled="disabled" @pointerenter="play" @focus="$event.target.matches(':focus-visible') && play()"><slot /></button>
  </span>
</template>

<style scoped>
.bubble { position: relative; display: grid; isolation: isolate; }
.bubble-defs { position: absolute; }
.bubble-btn { position: relative; z-index: 1; width: 100%; }
/* 방울이 나갈 자리만큼 단추보다 넓게 잡는다. 누름은 가로막지 않는다 */
.bubble-fx { position: absolute; inset: calc(var(--space-20) * -2); z-index: 0; pointer-events: none; }
/* 뒤 판은 방울을 끈적하게 잇는 데만 쓴다. 쉴 때는 감춘다(비활성으로 옅어진 단추 뒤로 진한 판이 비치면 글이 묻힌다) */
.bubble-body { position: absolute; inset: calc(var(--space-20) * 2 + var(--space-4)); border-radius: var(--radius-12); background: var(--action-primary); opacity: 0; }
.playing .bubble-body { opacity: 1; }
.bubble-dot { position: absolute; width: 22px; height: 22px; border-radius: 50%; background: var(--action-primary); opacity: 0; }
.bubble-dot.up { left: calc(var(--space-20) * 2 + var(--space-12)); top: calc(var(--space-20) * 2 + var(--space-4)); }
.bubble-dot.down { right: calc(var(--space-20) * 2 + var(--space-12)); bottom: calc(var(--space-20) * 2 + var(--space-4)); }
/* 한 덩어리로 밀려 나갔다가(48%) 셋으로 갈라지고(56%) 작아지며 사라진다 */
.playing .bubble-dot { animation: bubble-fly 0.9s cubic-bezier(0.2, 0.7, 0.3, 1) both; }
.playing .bubble-dot.down { animation-delay: 0.08s; }
/* 위쪽 방울은 단추 위 10 안에서만 논다(바로 위의 입력 칸 테두리와 오류 글을 덮지 않게) */
.bubble-dot.up { --ox: -14px; --oy: -12px; }
.bubble-dot.down { --ox: 14px; --oy: 22px; }
.bubble-dot.up.d1 { --sx: -8px; --sy: -16px; --ex: -4px; --ey: -22px; }
.bubble-dot.up.d2 { --sx: -24px; --sy: -18px; --ex: -34px; --ey: -22px; }
.bubble-dot.up.d3 { --sx: -30px; --sy: -8px; --ex: -42px; --ey: -6px; }
.bubble-dot.down.d1 { --sx: 8px; --sy: 26px; --ex: 4px; --ey: 36px; }
.bubble-dot.down.d2 { --sx: 22px; --sy: 28px; --ex: 30px; --ey: 35px; }
.bubble-dot.down.d3 { --sx: 29px; --sy: 16px; --ex: 40px; --ey: 12px; }
@keyframes bubble-fly {
  0% { opacity: 1; transform: translate(0, 0) scale(1); }
  48% { opacity: 1; transform: translate(var(--ox), var(--oy)) scale(1, 1.25); }
  56% { opacity: 1; transform: translate(var(--sx), var(--sy)) scale(0.6); }
  100% { opacity: 0; transform: translate(var(--ex), var(--ey)) scale(0.1); }
}
/* 단추는 살짝 늘었다가 튕기며 돌아온다 */
/* 늘었다 돌아오는 움직임은 scale 속성으로 준다. 누를 때의 transform과 따로 놀아, 누르고 떼도 끊기거나 다시 시작하지 않는다 */
.playing .bubble-btn { animation: bubble-squash 0.9s ease-out both; }
@keyframes bubble-squash {
  0% { scale: 1; }
  22% { scale: 1 1.08; }
  50% { scale: 0.985 0.97; }
  70% { scale: 1.006 1.02; }
  100% { scale: 1; }
}
@media (prefers-reduced-motion: reduce) { .playing .bubble-dot, .playing .bubble-btn { animation: none; } }
</style>
