// 화면 아래에 잠깐 뜨는 알림. 하는 중(돌아감), 됐음, 안 됐음 세 가지.
// 백엔드가 붙으면 저장 호출 앞뒤에서 busy와 done, fail만 부르면 된다.
import { reactive } from 'vue'

let seq = 0
const FAIL_MS = 5000 // 실패 토스트가 떠 있는 시간
export const toast = reactive({
  items: [],
  last: { text: '', at: 0 },
  busy(text) {
    const id = ++seq
    this.items.push({ id, kind: 'busy', text })
    return id
  },
  done(id, text) {
    this.settle(id, 'ok', text)
  },
  fail(id, text) {
    this.settle(id, 'fail', text)
  },
  show(kind, text) {
    const id = ++seq
    this.items.push({ id, kind, text })
    this.later(id, kind)
  },
  settle(id, kind, text) {
    const it = this.items.find((i) => i.id === id)
    if (it) {
      it.kind = kind
      it.text = text
    } else this.items.push({ id, kind, text })
    this.later(id, kind)
  },
  // 같은 실패를 한 화면의 여러 조각이 함께 알릴 때 토스트가 겹치지 않게, 같은 글은 앞의 것이 떠 있는 동안(5초) 다시 띄우지 않는다
  once(kind, text, now = Date.now()) {
    if (this.last.text === text && now - this.last.at < FAIL_MS) return false
    this.last = { text, at: now }
    this.show(kind, text)
    return true
  },
  later(id, kind) {
    setTimeout(() => this.expire(id), kind === 'fail' ? FAIL_MS : 2600)
  },
  // 닫기 단추에 초점이 있는 동안에는 저절로 닫지 않는다(닫으면 초점이 갈 곳을 잃는다). 초점이 떠나면 닫는다
  expire(id) {
    const it = this.items.find((i) => i.id === id)
    if (it?.held) it.due = true
    else this.close(id)
  },
  hold(id, held) {
    const it = this.items.find((i) => i.id === id)
    if (!it) return
    it.held = held
    if (!held && it.due) this.close(id)
  },
  close(id) {
    this.items = this.items.filter((i) => i.id !== id)
  },
})

// 토스트 묶음과 물어보기(단추나 창)가 가로로 겹칠 때만 물어보기를 올린다. 겹치지 않으면 0.
// toasts, ask는 { left, right }, height는 토스트 묶음의 높이. 틈 8을 더한다
export function liftFor(height, toasts, ask) {
  if (!height || !toasts || !ask) return 0
  const apart = toasts.right + GAP <= ask.left || ask.right + GAP <= toasts.left
  return apart ? 0 : Math.ceil(height) + GAP
}
const GAP = 8
