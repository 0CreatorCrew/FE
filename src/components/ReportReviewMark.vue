<script setup>
import filledIcon from '../assets/report/filled.svg'
import { REPORT_REVIEW } from '../reportReview'
defineProps({ label: { type: String, required: true } })
</script>

<template>
  <span class="rreview-mark" role="img" :aria-label="label"><img v-if="label === REPORT_REVIEW.FILLED" :src="filledIcon" alt="" /><i v-else class="rreview-ring"></i></span>
</template>

<style scoped>
.rreview-mark { display: inline-flex; flex: none; align-items: center; justify-content: center; width: var(--space-16); height: var(--space-16); vertical-align: middle; }
.rreview-mark img { flex: none; }
.rreview-ring { width: var(--space-12); height: var(--space-12); border-radius: 50%; border: 2px solid var(--status-warn); }
</style>
