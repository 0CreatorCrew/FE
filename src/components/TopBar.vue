<script setup>
import { useRoute, useRouter } from 'vue-router'

// crumbs: [{ label, to? }]. 첫 칸은 메뉴 이름, 뒤 칸은 들어간 깊이. to가 있으면 누를 수 있다.
// 메뉴의 첫 화면에서는 아무것도 보이지 않는다(어느 메뉴인지는 옆 메뉴에 표시돼 있다).
const props = defineProps({ crumbs: { type: Array, default: () => [] }, sub: String })
const route = useRoute()
const router = useRouter()
// 뒤로는 "방금 있던 화면"이 아니라 "한 단계 위"로 간다. 어디서 들어왔든 같은 곳으로 돌아간다.
const ROOT = { monitoring: '/monitoring', reports: '/reports', rca: '/rca' }
function back() {
  const up = props.crumbs.slice(0, -1).reverse().find((c) => c.to)
  router.push(up?.to ?? ROOT[route.meta.menu] ?? '/')
}
</script>

<template>
  <header class="top">
    <!-- 메뉴의 첫 화면: 메뉴 이름. 깊이 들어갔을 때: "‹ 보고서 관리 › Batch 851 › 발생 보고서", 맨 앞을 누르면 돌아간다 -->
    <h1 v-if="crumbs.length === 1" class="title">{{ crumbs[0].label }}</h1>
    <nav v-else-if="crumbs.length > 1" class="crumbs" aria-label="현재 위치">
      <button type="button" class="back" @click="back">
        <svg width="7" height="12" viewBox="0 0 8 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 1L1 7l6 6" /></svg>{{ crumbs[0].label }}
      </button>
      <template v-for="(c, i) in crumbs.slice(1)" :key="i">
        <span class="sep" aria-hidden="true">›</span>
        <RouterLink v-if="c.to && i < crumbs.length - 2" :to="c.to">{{ c.label }}</RouterLink>
        <span v-else :class="{ here: i === crumbs.length - 2 }" :aria-current="i === crumbs.length - 2 ? 'page' : null">{{ c.label }}</span>
      </template>
    </nav>
    <span v-if="sub" class="sub">{{ sub }}</span>
    <slot name="middle" />
    <span class="spacer"></span>
    <slot />
  </header>
</template>

<style scoped>
.title { font-size: 24px; font-weight: 700; letter-spacing: -0.01em; margin: 0; }
.crumbs { display: flex; align-items: center; gap: 10px; font-size: 17px; color: var(--gray); white-space: nowrap; }
.back { display: inline-flex; align-items: center; gap: 8px; height: 34px; padding: 0 14px 0 10px; border-radius: 17px; border: 0; background: rgba(22, 38, 27, 0.06); color: var(--ink); font-size: 16px; font-weight: 500; transition: background 0.15s ease, transform 0.15s ease; }
.back:hover { background: rgba(22, 38, 27, 0.11); transform: translateX(-2px); }
.crumbs a:hover { color: var(--ink); text-decoration: underline; text-underline-offset: 4px; }
.crumbs .here { color: var(--ink); font-weight: 700; }
.crumbs .sep { color: var(--mid); }
</style>
