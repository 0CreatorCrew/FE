// 업무 자료의 명시적 초기화용이다. 역할 선택과 로그아웃에서는 호출하지 않는다.
import { api } from './api'
import { agent } from './agent'
import { runs } from './runs'
import { capa } from './capa'
import { drafts } from './drafts'
import { chat } from './chat'
import { flow } from './flow'
import { similar } from './similar'
import { notify } from './notify'
import { alarm } from './alarm'

export function resetBusinessState() {
  api.resetQaSubmissions()
  agent.stop()
  runs.reset()
  runs.load()
  capa.reset()
  drafts.reset()
  chat.reset()
  flow.reset()
  Object.assign(similar, { no: null, shut: false })
  notify.loaded = false
  alarm.reset()
}
