// CAPA 요청 상태. 배치 카드와 RCA 분석 화면이 같이 본다. 처음으로 되돌릴 때 같이 비운다.
// 지금은 화면 안에서만 바뀐다. 백엔드가 붙으면 요청을 보내고 받은 값으로 바꾼다.
import { reactive } from 'vue'

export const capa = reactive({
  sent: false,
  off: new Set(), // 요청에서 뺀 조치의 글
  reset() {
    this.sent = false
    this.off.clear()
  },
})
