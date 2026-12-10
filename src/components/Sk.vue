<script setup>
// 스켈레톤 한 조각. w, h는 CSS 길이. shape: 알약(pill)은 단추와 칩, 동그라미(circle)는 아이콘 자리.
defineProps({ w: { type: String, default: '100%' }, h: { type: String, default: '14px' }, shape: { type: String, default: '' } })
</script>

<template>
  <span class="sk" :class="shape && 'sk-' + shape" :style="{ width: w, height: h }" aria-hidden="true"></span>
</template>
