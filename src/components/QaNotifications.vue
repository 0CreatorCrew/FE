<script setup>
import { computed } from 'vue'
import { qaNotify } from '../qaNotify'
import NotificationCenter from './NotificationCenter.vue'

const center = computed(() => ({
  open: qaNotify.open,
  items: qaNotify.items,
  // 재조회 때 기존 카드를 스켈레톤으로 교체하면 모든 등장 모션이 다시 실행된다.
  loading: qaNotify.loading && !qaNotify.items.length,
  failed: qaNotify.failed,
  processing: qaNotify.processing,
  load: () => qaNotify.load(),
  close: () => qaNotify.closeCenter(),
  visit: (item) => qaNotify.visit(item),
}))
</script>

<template>
  <Teleport to="body"><NotificationCenter :center="center" panel-id="qa-notification-panel" :query-open="false" /></Teleport>
</template>
