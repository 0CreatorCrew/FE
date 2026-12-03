<script setup>
// 화면이 붙기 전까지 메뉴마다 보여 주는 자리. 화면 PR이 들어오면 이 파일은 지운다.
import { useRoute } from 'vue-router'
import TopBar from '../components/TopBar.vue'

const route = useRoute()
</script>

<template>
  <TopBar :crumbs="[{ label: route.meta.title }]" />
  <section class="card soon">
    <h2>준비 중인 화면입니다</h2>
    <p>디자인 토큰과 공통 조각은 디자인 시스템 화면에서 볼 수 있습니다</p>
    <RouterLink class="btn" to="/system">디자인 시스템 보기</RouterLink>
  </section>
</template>

<style scoped>
.soon { display: grid; justify-items: center; gap: var(--space-12); padding: 96px var(--space-24); text-align: center; }
.soon h2 { margin: 0; font-size: var(--font-24); font-weight: 700; color: var(--text-primary); }
.soon p { margin: 0; font-size: var(--font-16); color: var(--text-secondary); }
.soon .btn { margin-top: var(--space-8); text-decoration: none; }
</style>
