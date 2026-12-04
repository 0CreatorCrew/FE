// 화면 오른쪽 위의 날짜와 시각. 이야기 속 지금(Batch 851이 끝난 2021년 1월 22일 새벽)에서 시작해 실제 시간만큼 흐른다.
// 백엔드가 붙으면 서버 시각으로 바꾼다.
import { ref } from 'vue'

const BASE = new Date('2021-01-22T04:12:00')
const started = Date.now()
const DAYS = ['일', '월', '화', '수', '목', '금', '토']
function text() {
  const d = new Date(BASE.getTime() + (Date.now() - started))
  const h = d.getHours(),
    m = String(d.getMinutes()).padStart(2, '0')
  return { date: `${d.getMonth() + 1}월 ${d.getDate()}일 (${DAYS[d.getDay()]})`, time: `${h < 12 ? '오전' : '오후'} ${h % 12 || 12}:${m}` }
}
export const clock = ref(text())
// 이야기 속 지금의 시각(밀리초). 타정이 얼마나 진행됐는지 셀 때 쓴다.
export const nowMs = ref(BASE.getTime())
setInterval(() => {
  // 글자가 같으면 넣지 않는다(넣으면 옆 메뉴가 10초마다 다시 그려진다)
  const t = text()
  if (t.time !== clock.value.time || t.date !== clock.value.date) clock.value = t
  nowMs.value = BASE.getTime() + (Date.now() - started)
}, 10000)
