<script setup>
// 목에 거는 명찰(3D). 그리기와 물리 계산은 lanyard.js가 한다. 이 부품은 틀을 붙이고 설정을 넘긴다.
// three.js가 크므로(약 600 kB) 이 부품은 로그인이 끝난 뒤에만 받는다
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { LANYARD_DEFAULTS, mountLanyard } from '../lanyard/lanyard'

const props = defineProps({ settings: { type: Object, default: () => ({}) } })
const emit = defineEmits(['ready', 'failed'])
const box = ref(null)
const current = { current: { ...LANYARD_DEFAULTS, ...props.settings } }
let mounted = null
onMounted(() => {
  mounted = mountLanyard(box.value, current)
  emit(mounted ? 'ready' : 'failed') // WebGL을 쓰지 못하는 브라우저에서는 명찰 없이 넘어간다
})
watch(() => props.settings, (next) => { current.current = { ...LANYARD_DEFAULTS, ...next }; mounted?.apply() }, { deep: true })
onBeforeUnmount(() => mounted?.destroy())
</script>

<template>
  <div ref="box" class="lanyard"></div>
</template>

<style scoped>
.lanyard { position: relative; width: 100%; height: 100%; overflow: hidden; }
.lanyard :deep(.lanyard-canvas) { display: block; width: 100%; height: 100%; }
</style>
