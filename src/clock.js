// 공통 메뉴 시계는 API 응답의 서버 Date 헤더를 한국 시간으로 표시한다.
import { ref, watchEffect } from 'vue'
import { currentServerTime } from './serverClock'

const BASE = new Date('2021-01-22T04:12:00')
const started = Date.now()
const dateFormat = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'short' })
const timeFormat = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: 'numeric', minute: '2-digit', hour12: true })
function text() {
  const timestamp = currentServerTime()
  if (timestamp === null) return { date: '서버 시간 확인 중', time: '—' }
  return { date: dateFormat.format(timestamp), time: timeFormat.format(timestamp) }
}
export const clock = ref(text())
watchEffect(() => { clock.value = text() })
// 이야기 속 지금의 시각(밀리초). 타정이 얼마나 진행됐는지 셀 때 쓴다.
export const nowMs = ref(BASE.getTime())
setInterval(() => {
  // 글자가 같으면 넣지 않는다(넣으면 옆 메뉴가 10초마다 다시 그려진다)
  const t = text()
  if (t.time !== clock.value.time || t.date !== clock.value.date) clock.value = t
  nowMs.value = BASE.getTime() + (Date.now() - started)
}, 10000)
