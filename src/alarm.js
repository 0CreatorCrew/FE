// 화면 한가운데 뜨는 큰 알람. 수율 일탈이 처음 들어왔을 때 한 번만 뜬다(이상 추세는 알림 센터에만 나온다).
// 위 줄의 알림 단추와 알림 판은 그대로 있고, 이 알람은 그 위에 더해진다.
// 발생 보고서를 승인하기 전에는 새로 고칠 때마다 2초 뒤에 다시 뜬다. 닫은 알람은 새로 고치기 전까지 다시 뜨지 않는다.
import { reactive } from 'vue'
import { notify } from './notify'
import { flow } from './flow'

const closed = new Set()
let timer = 0

export const alarm = reactive({
  item: null,
  // 아직 안 본 수율 일탈을 잠깐 뒤에 띄운다
  async arm(delay = 2000) {
    clearTimeout(timer)
    // 알림은 알림 센터와 같은 목록에서 받는다(api.notifications)
    const list = notify.loaded ? notify.items : await notify.load()
    if (flow.confirmed) return
    const next = list.find((n) => n.kind === 'deviation' && !closed.has(n.id))
    if (!next) return
    clearTimeout(timer)
    timer = setTimeout(
      () => {
        this.item = next
      },
      Math.max(0, delay - 500),
    )
  },
  close() {
    if (!this.item) return
    closed.add(this.item.id)
    this.item = null
  },
  reset() {
    closed.clear()
    this.item = null
    this.arm()
  },
})
