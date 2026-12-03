// 화면 아래에 잠깐 뜨는 알림. 하는 중(돌아감), 됐음, 안 됐음 세 가지.
// 백엔드가 붙으면 저장 호출 앞뒤에서 busy와 done, fail만 부르면 된다.
import { reactive } from 'vue'

let seq = 0
export const toast = reactive({
  items: [],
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
  later(id, kind) {
    setTimeout(() => this.close(id), kind === 'fail' ? 5000 : 2600)
  },
  close(id) {
    this.items = this.items.filter((i) => i.id !== id)
  },
})
