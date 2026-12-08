import { businessStorage } from './businessStorage'
// 보고서에서 사람이 고친 칸. 서버 저장이 붙기 전까지 이 탭의 저장소에 둔다(새로고침·로그아웃에도 보존한다).
import { reactive, watch } from 'vue'

const KEY = 'yield-rca-drafts'
let saved = {}
try {
  saved = JSON.parse(businessStorage.getItem(KEY) || '{}')
} catch {
  /* 저장소를 못 쓰면 처음 상태로 */
}

export const drafts = reactive({
  values: saved, // { '문서번호|항목': 고친 값 }
  get(doc, k) {
    return this.values[doc + '|' + k]
  },
  set(doc, k, v) {
    const values = { ...this.values, [doc + '|' + k]: v }
    businessStorage.setItem(KEY, JSON.stringify(values))
    this.values = values
  },
  remove(doc, k) {
    delete this.values[doc + '|' + k]
  },
  reset() {
    this.values = {}
  },
})
watch(drafts, (d) => {
  try {
    businessStorage.setItem(KEY, JSON.stringify(d.values))
  } catch {
    /* 무시 */
  }
})
