<script setup>
// 스켈레톤 한 조각. w, h는 CSS 길이.
defineProps({ w: { type: String, default: '100%' }, h: { type: String, default: '14px' } })
</script>

<template>
  <span class="sk" :style="{ width: w, height: h }" aria-hidden="true"></span>
</template>
