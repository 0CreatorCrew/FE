<script setup>
// 배치 카드 머리에 놓는 유사 사례 고르기. 왼쪽에 이름, 오른쪽에 고른 값, 누르면 목록이 내려온다.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { similar } from '../similar'

const props = defineProps({ cases: { type: Array, required: true }, selected: { type: [Number, String], default: undefined } })
const emit = defineEmits(['select'])
const chosen = computed(() => props.selected === undefined ? similar.no : props.selected)
const open = ref(false)
const root = ref(null)
const label = computed(() => (chosen.value == null ? '선택 안 됨' : props.cases.find(item => item.no === chosen.value)?.label ?? ('Batch ' + chosen.value)))
const options = computed(() => [{ no: null, name: '비교 안 함' }, ...props.cases.map((k) => ({ no: k.no, name: k.label ?? ('Batch ' + k.no), why: k.why }))])
function pick(no) { if (props.selected === undefined) { similar.shut = false; similar.no = no } else emit('select', no); open.value = false }
function outside(e) { if (open.value && !root.value?.contains(e.target)) open.value = false }
onMounted(() => document.addEventListener('pointerdown', outside))
onBeforeUnmount(() => document.removeEventListener('pointerdown', outside))
</script>

<template>
  <div ref="root" class="simpick" :class="{ open }" @keydown.esc="open = false">
    <button type="button" class="ctl" aria-haspopup="listbox" :aria-expanded="open" @click="open = !open">
      <span class="k">유사 사례 선택</span>
      <b :class="{ none: chosen == null }">{{ label }}</b>
      <svg width="12" height="8" viewBox="0 0 12 8" fill="none" aria-hidden="true"><path d="M1 1.5l5 5 5-5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
    </button>
    <Transition name="drop">
      <ul v-if="open" class="menu" role="listbox" aria-label="유사 사례">
        <li v-for="o in options" :key="String(o.no)" role="option" :aria-selected="chosen === o.no">
          <button type="button" :class="{ on: chosen === o.no }" @click="pick(o.no)"><span>{{ o.name }}</span><small v-if="o.why">{{ o.why }}</small></button>
        </li>
      </ul>
    </Transition>
  </div>
</template>

<style scoped>
.simpick { position: relative; display: inline-flex; }
.ctl { display: inline-flex; align-items: center; gap: 12px; height: 44px; padding: 0 14px 0 16px; border-radius: 12px; border: 1px solid #e5e8eb; background: #fff; font: inherit; cursor: pointer; transition: border-color 0.15s ease, box-shadow 0.15s ease; }
.ctl:hover { border-color: #b0b8c1; }
.simpick.open .ctl, .ctl:focus-visible { outline: 0; border-color: #3182f6; box-shadow: 0 0 0 3px rgba(49, 130, 246, 0.2); }
.ctl .k { font-size: 14px; color: #6b7684; padding-right: 12px; border-right: 1px solid #e5e8eb; line-height: 20px; }
.ctl b { min-width: 76px; text-align: left; font-size: 15px; font-weight: 600; color: #191f28; }
.ctl b.none { color: #333d4b; }
.ctl svg { color: #6b7684; transition: transform 0.2s ease; }
.simpick.open .ctl svg { transform: rotate(180deg); }
.menu { position: absolute; z-index: 30; left: 0; top: calc(100% + 6px); min-width: 100%; margin: 0; padding: 6px; list-style: none; border-radius: 14px; background: #fff; border: 1px solid #e5e8eb; box-shadow: 0 16px 32px -12px rgba(25, 31, 40, 0.22); }
.menu button { display: flex; align-items: baseline; gap: 10px; width: 100%; padding: 10px 12px; border: 0; border-radius: 10px; background: none; font: inherit; font-size: 15px; color: #333d4b; text-align: left; white-space: nowrap; cursor: pointer; }
.menu button:hover { background: rgba(2, 32, 71, 0.05); }
.menu button.on { color: #3182f6; font-weight: 600; }
.menu small { font-size: 13px; font-weight: 400; color: #8b95a1; }
.drop-enter-active, .drop-leave-active { transition: opacity 0.15s ease, transform 0.18s cubic-bezier(0.22, 1, 0.36, 1); transform-origin: top; }
.drop-enter-from, .drop-leave-to { opacity: 0; transform: translateY(-6px) scale(0.98); }
@media (prefers-reduced-motion: reduce) { .drop-enter-active, .drop-leave-active { transition: none; } }
</style>
