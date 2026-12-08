<script setup>
// 없는 주소로 들어왔을 때의 화면. 다른 화면으로 몰래 보내지 않고, 없다고 알리고 갈 곳을 준다
import { computed } from 'vue'
import OopsFace from '../components/OopsFace.vue'
import { role, roleInfo } from '../role'

const start = computed(() => roleInfo(role.value)?.start ?? '/')
</script>

<template>
  <section class="notfound">
    <OopsFace code="404" line="찾는 화면이 없습니다" tag="h1">
      <RouterLink class="btn small" :to="start">첫 화면으로</RouterLink>
    </OopsFace>
  </section>
</template>

<style scoped>
.notfound { margin: var(--space-24); display: grid; place-items: center; min-height: 420px; padding: var(--space-24); border-radius: var(--radius-24); background: var(--surface-card); }
</style>
