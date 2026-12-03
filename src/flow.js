// 일이 어디까지 갔는지. 발생 보고서를 확인해야 RCA 분석이 생기고, 분석이 끝나야 조사 보고서가 생긴다.
// 새로 고쳐도 남도록 이 탭의 저장소에 둔다. 로그아웃을 누르면 처음으로 돌아간다.
// 주소에 demo=done 이 있으면 분석이 끝난 상태로 시작한다(화면만 따로 볼 때).
import { reactive, watch } from 'vue'

const KEY = 'yield-rca-flow'
let saved = {}
try {
  saved = JSON.parse(sessionStorage.getItem(KEY) || '{}')
} catch {
  /* 저장소를 못 쓰면 처음 상태로 */
}
if (location.hash.includes('demo=done')) saved = { confirmed: true, analysed: true }

export const flow = reactive({
  confirmed: Boolean(saved.confirmed), // 발생 보고서를 확인했는가
  analysed: Boolean(saved.analysed), // RCA 분석이 끝났는가
  sent: Boolean(saved.sent), // 조사 보고서를 품질 담당자에게 보냈는가
  reset() {
    Object.assign(this, { confirmed: false, analysed: false, sent: false })
  },
})
watch(flow, (f) => {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ confirmed: f.confirmed, analysed: f.analysed, sent: f.sent }))
  } catch {
    /* 무시 */
  }
})
