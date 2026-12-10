import { ref } from 'vue'

// 실제 로그인은 성공하면 문서를 통째로 다시 연다(앞 사용자의 화면 상태를 지우려는 것). 다시 열린 뒤에 명찰을 보이도록 이 탭에 표시를 남긴다
const KEY = 'yield-welcome'
const read = () => { try { return sessionStorage.getItem(KEY) === '1' } catch { return false } }
export const welcomePending = read
export const markWelcome = () => { try { sessionStorage.setItem(KEY, '1') } catch { /* 저장소를 쓸 수 없으면 명찰 없이 들어간다 */ } }
export const clearWelcome = () => { try { sessionStorage.removeItem(KEY) } catch { /* 지울 것이 없다 */ } }

// 로그인 직후 명찰로 맞이하는 동안에는 첫 화면으로 옮기지 않는다(App.vue의 자동 이동이 이 값을 본다)
export const welcoming = ref(read())
