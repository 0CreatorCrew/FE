import { ref } from 'vue'

// 로그인 직후 명찰로 맞이하는 동안에는 첫 화면으로 옮기지 않는다(App.vue의 자동 이동이 이 값을 본다)
export const welcoming = ref(false)
