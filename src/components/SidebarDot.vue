<script setup>
import { sidebarDotVisible } from '../sidebarHistory'
defineProps({ menu: String, active: String, pending: Boolean })
</script>

<template>
  <span v-if="sidebarDotVisible(menu, active, pending)" class="dot" aria-label="할 일 있음"></span>
</template>
