<script setup>
// 색이 채워진 작은 그림과 그 틀. 틀은 둥근 사각형(square) 또는 원(circle)이고, 바탕은 옅은 회색이 기본이다
const props = defineProps({
  name: { type: String, required: true },
  size: { type: Number, default: 52 },
  shape: { type: String, default: 'square' },
  bare: { type: Boolean, default: false },
  // 짙은 색 바탕(고른 메뉴) 위에 놓일 때: 바깥 모양은 흰색으로, 안의 줄은 제 색으로 뒤집어 그린다
  inverse: { type: Boolean, default: false },
})
const tone = (normal, inverse) => 'var(--' + (props.inverse ? inverse : normal) + ')'
</script>

<template>
  <span class="asset" :class="[shape, { bare }]" :style="{ width: size + 'px', height: size + 'px' }" aria-hidden="true">
    <svg :width="bare ? size : size * 0.7" :height="bare ? size : size * 0.7" viewBox="0 0 32 32" fill="none">
      <template v-if="name === 'document'">
        <path d="M8 4h11l6 6v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" :fill="tone('border-line', 'text-on-accent')" />
        <path d="M19 4l6 6h-4a2 2 0 0 1-2-2V4z" :fill="tone('border-control', 'action-primary-tint')" />
        <rect x="10" y="14" width="12" height="2.4" rx="1.2" fill="var(--action-primary)" />
        <rect x="10" y="19" width="8" height="2.4" rx="1.2" fill="var(--text-tertiary)" />
      </template>
      <template v-else-if="name === 'search'">
        <rect x="20.2" y="18.6" width="4" height="10" rx="2" transform="rotate(-45 20.2 18.6)" :fill="tone('text-sub-strong', 'text-on-accent')" />
        <circle cx="14" cy="14" r="9" :fill="tone('action-primary', 'text-on-accent')" />
        <circle cx="14" cy="14" r="5.4" :fill="inverse ? 'color-mix(in srgb, var(--text-on-accent) 38%, var(--action-primary))' : 'var(--action-primary-tint)'" />
      </template>
      <template v-else-if="name === 'alert'">
        <circle cx="16" cy="16" r="12" fill="var(--status-danger)" />
        <rect x="14.5" y="9" width="3" height="9" rx="1.5" fill="var(--text-on-accent)" />
        <circle cx="16" cy="21.6" r="1.8" fill="var(--text-on-accent)" />
      </template>
      <template v-else-if="name === 'trend'">
        <path d="M4 22l7-8 5 4 12-11v19a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-4z" fill="var(--status-warn-surface)" />
        <path d="M4 22l7-8 5 4 12-11" stroke="var(--status-warn)" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" />
      </template>
      <template v-else-if="name === 'chart'">
        <rect x="5" y="17" width="5.6" height="10" rx="1.6" :fill="tone('action-primary', 'text-on-accent')" opacity="0.45" />
        <rect x="13.2" y="11" width="5.6" height="16" rx="1.6" :fill="tone('action-primary', 'text-on-accent')" opacity="0.7" />
        <rect x="21.4" y="5" width="5.6" height="22" rx="1.6" :fill="tone('action-primary', 'text-on-accent')" />
      </template>
      <template v-else-if="name === 'compare'">
        <!-- 나란히 놓고 견주는 두 장 -->
        <rect x="4" y="8" width="11" height="17" rx="3" fill="var(--action-primary-tint)" />
        <rect x="6.6" y="13" width="5.8" height="2.2" rx="1.1" fill="var(--action-primary)" opacity="0.55" />
        <rect x="6.6" y="17.4" width="4" height="2.2" rx="1.1" fill="var(--action-primary)" opacity="0.55" />
        <rect x="17" y="6" width="11" height="20" rx="3" fill="var(--action-primary)" />
        <rect x="19.6" y="12" width="5.8" height="2.2" rx="1.1" fill="var(--text-on-accent)" />
        <rect x="19.6" y="16.4" width="4" height="2.2" rx="1.1" fill="var(--text-on-accent)" />
      </template>
      <template v-else-if="name === 'shield'">
        <!-- 방패에 확인 표시. 고르지 않았을 때는 다른 메뉴 아이콘처럼 옅은 파랑과 파랑 두 톤이다 -->
        <path d="M16 3.2c.5 0 1 .1 1.4.3l7.4 3c1 .4 1.7 1.4 1.7 2.5v6.2c0 6.300-3.800 10.800-9.300 13.500a2.700 2.700 0 0 1-2.400 0C9.300 26 5.500 21.500 5.500 15.200V9c0-1.100.7-2.100 1.700-2.500l7.400-3c.4-.2.9-.3 1.400-.3z" :fill="inverse ? 'var(--text-on-accent)' : 'color-mix(in srgb, var(--action-primary) 38%, var(--surface-card))'" />
        <path d="M16 3.2c.5 0 1 .1 1.4.3l7.4 3c1 .4 1.7 1.4 1.700 2.500v6.200c0 6.300-3.800 10.800-9.300 13.500-.4.2-.8.3-1.200.3V3.200z" :fill="inverse ? 'color-mix(in srgb, var(--text-on-accent) 78%, var(--action-primary))' : 'var(--action-primary)'" />
        <path d="M11.300 15.800l3.300 3.300 6.200-6.600" fill="none" :stroke="inverse ? 'var(--action-primary)' : 'var(--text-on-accent)'" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
      </template>
      <template v-else>
        <path d="M16 4l3.6 7.6 8.4 1-6.2 5.7 1.6 8.3L16 22.4 8.6 26.6l1.6-8.3L4 12.6l8.4-1L16 4z" fill="var(--status-warn)" />
      </template>
    </svg>
  </span>
</template>

<style scoped>
.asset { flex: none; display: inline-grid; place-items: center; background: var(--surface-muted); }
.asset.square { border-radius: 30%; }
.asset.circle { border-radius: 50%; }
.asset.bare { background: none; }
</style>
