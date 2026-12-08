// 화면 아래에 잠깐 뜨는 알림. 하는 중(돌아감), 됐음, 안 됐음 세 가지.
// 백엔드가 붙으면 저장 호출 앞뒤에서 busy와 done, fail만 부르면 된다.
import { reactive } from 'vue'

let seq = 0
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
  // 같은 실패를 한 화면의 여러 조각이 함께 알릴 때 토스트가 겹치지 않게, 같은 글은 3초에 한 번만 띄운다
  once(kind, text, now = Date.now()) {
    if (this.last.text === text && now - this.last.at < 3000) return false
    this.last = { text, at: now }
    this.show(kind, text)
    return true
  },
  later(id, kind) {
    setTimeout(() => this.close(id), kind === 'fail' ? 5000 : 2600)
  },
  close(id) {
    this.items = this.items.filter((i) => i.id !== id)
  },
})
