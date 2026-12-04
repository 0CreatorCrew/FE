<script setup>
import { toast } from '../toast'
</script>

<template>
  <TransitionGroup tag="div" name="toast" class="toasts" role="status" aria-live="polite">
    <div v-for="t in toast.items" :key="t.id" class="toast" :class="t.kind">
      <span v-if="t.kind === 'busy'" class="spin" aria-hidden="true"></span>
      <svg v-else-if="t.kind === 'ok'" width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true"><circle cx="9" cy="9" r="9" fill="#1f8a5f" /><path d="M5 9.3l2.7 2.7 5.3-5.8" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
      <svg v-else width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true"><circle cx="9" cy="9" r="9" fill="#d92d20" /><path d="M9 4.8v5.2M9 12.6v.4" stroke="#fff" stroke-width="1.9" stroke-linecap="round" /></svg>
      <span>{{ t.text }}</span>
      <button v-if="t.kind === 'fail'" type="button" aria-label="닫기" @click="toast.close(t.id)">닫기</button>
    </div>
  </TransitionGroup>
</template>

<style scoped>
.toasts { position: fixed; left: 50%; bottom: 28px; transform: translateX(-50%); display: grid; gap: 8px; justify-items: center; z-index: 30; pointer-events: none; }
.toast { pointer-events: auto; display: inline-flex; align-items: center; gap: 10px; min-height: 44px; padding: 0 18px; border-radius: 22px; background: var(--dark); color: #fff; font-size: 15px; font-weight: 500; box-shadow: 0 10px 28px rgba(15, 21, 36, 0.28); white-space: nowrap; }
.toast.fail { box-shadow: 0 10px 28px rgba(217, 45, 32, 0.3); }
.toast .spin { width: 16px; height: 16px; border-color: rgba(255, 255, 255, 0.3); border-top-color: #fff; }
.toast button { margin-left: 6px; border: 0; background: rgba(255, 255, 255, 0.16); color: #fff; height: 26px; padding: 0 10px; border-radius: 13px; font-size: 14px; }
.toast-enter-active, .toast-leave-active { transition: opacity 0.24s ease, transform 0.3s cubic-bezier(0.22, 1, 0.36, 1); }
.toast-enter-from { opacity: 0; transform: translateY(14px) scale(0.96); }
.toast-leave-to { opacity: 0; transform: translateY(8px); }
@media (prefers-reduced-motion: reduce) { .toast-enter-active, .toast-leave-active { transition: opacity 0.2s; } .toast-enter-from, .toast-leave-to { transform: none; } }
</style>
