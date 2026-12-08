<script setup>
// 오류 안내의 한 덩어리: 노란 얼굴, 코드, 한 줄 안내, 단추 자리. 404 화면, 불러오기 실패 안내, 화면 오류 안내가 같이 쓴다.
// 얼굴 그림 파일은 이 안내가 뜰 때만 받는다(첫 묶음에 넣지 않는다)
import { defineAsyncComponent } from 'vue'

// 얼굴은 꾸밈이다. 그림 파일을 받지 못해도 안내 글과 단추는 남아야 한다.
// 실패를 그대로 두면 전역 처리기가 배포 뒤 옛 파일로 보고 새로 고쳐서, 서버에 닿지 못할 때 안내가 사라진다
const NoFace = { render: () => null }
const AgentBot = defineAsyncComponent(() => import('./AgentBot.vue').catch(() => NoFace))
defineProps({
  code: { type: [String, Number], default: '' }, // 404처럼 화면에 적을 코드. 없으면 적지 않는다
  line: { type: String, required: true }, // 한 줄 안내
  face: { type: Number, default: 96 }, // 얼굴의 크기. 0이면 얼굴 없이 글만
  tag: { type: String, default: 'p' }, // 안내 글의 요소. 화면 전체가 이 안내이면 h1
})
</script>

<template>
  <div class="oops">
    <span v-if="face" class="oops-face" :style="{ width: face + 'px', height: face + 'px' }"><AgentBot :size="face" /></span>
    <component :is="tag" class="oops-text"><b v-if="code" class="oops-code num">{{ code }}</b><span>{{ line }}</span></component>
    <slot />
  </div>
</template>

<style scoped>
.oops { display: grid; justify-items: center; gap: var(--space-16); text-align: center; }
.oops-face { display: inline-grid; place-items: center; }
.oops-text { margin: 0; display: grid; gap: var(--space-4); font-size: var(--font-15); font-weight: 400; color: var(--text-secondary); }
.oops-code { font-size: var(--font-28); line-height: 1.2; color: var(--text-primary); }
</style>
