// RCA Agent 실행 상태. 왼쪽 메뉴와 RCA 분석 화면이 같이 본다.
// 지금은 시간으로 흉내 낸다. 백엔드가 붙으면 진행 상태를 받아 step, whyDone만 채우면 된다.
import { reactive } from 'vue'
import { flow } from './flow'
import { toast } from './toast'
import { runs } from './runs'
import { api } from './api'

// 단계는 팀 분석 코드(rca_core.py)의 순서를 따른다: 관찰 근거, 5 Why, 검정 ①②, 검정 ③, 근본원인 번호
export const STEPS = [
  { name: '자료 모으기', desc: '같은 제품의 다른 배치를 비교 기준으로 불러옵니다' },
  { name: '가설 세우기', desc: '6M 가설 중 이 배치에서 실제로 유난했던 것만 남깁니다' },
  { name: '5 Why', desc: '남은 가설마다 왜를 다섯 번 묻습니다' },
  { name: '수율과의 관계 확인', desc: '그 조건이 평소에도 수율을 낮추는지 다른 배치에서 확인합니다' },
  { name: '겹치는지 확인', desc: '남은 근본원인끼리 같은 문제를 두 번 센 것이 아닌지 봅니다' },
  { name: '원인 번호 매기기', desc: '수율에 미친 힘이 큰 순서로 R1, R2를 붙입니다' },
]

export const agent = reactive({
  running: false,
  batch: null,
  step: 0, // 끝난 단계 수 (0~6)
  whyDone: 0, // 5 Why가 끝난 항목 수
  total: 6, // 살펴보는 항목 수
  timer: null,
  startedAt: 0,
  took: 0, // 걸린 시간(초)
  log: [], // 한 일의 기록. 위가 최근. 옆 메뉴에 한 줄씩 생긴다
  say(text) {
    this.log.unshift({ id: this.log.length + 1, text })
  },
  // 단계마다 다른 구슬 모양. 쉬는 동안은 working
  get orb() {
    if (!this.running) return 'working'
    return ['connecting', 'solving', 'solving', 'breathing', 'connecting', 'breathing'][Math.min(this.step, 5)]
  },
  // 0~1. 5 Why는 항목 수만큼 나눠 센다
  get progress() {
    const part = this.step === 2 ? this.whyDone / this.total : 0
    return Math.min(1, (this.step + part) / STEPS.length)
  },
  get label() {
    if (this.step === 2) return `5 Why ${this.whyDone} / ${this.total}`
    return STEPS[Math.min(this.step, STEPS.length - 1)].name
  },
  stop() {
    clearInterval(this.timer)
    Object.assign(this, { running: false, step: 0, whyDone: 0, log: [], took: 0 })
  },
  async start(batch, total = 6) {
    if (this.running) return
    // 누르는 순간 바로 "분석 중"이 된다. 자료를 받는 동안에도 화면이 앞 상태(분석 확인)를 보이지 않게 배치와 상태를 먼저 바꾼다
    Object.assign(this, { running: true, batch, step: 0, whyDone: 0, total, log: [], startedAt: Date.now(), took: 0 })
    flow.analysed = false
    const d = await api.rca(batch)
    const hs = d?.hypotheses ?? []
    this.say(`자료 모으기, ${d?.compare ?? ''}`)
    this.timer = setInterval(() => {
      if (this.step === 2 && this.whyDone < this.total) {
        this.say(`5 Why, ${hs[this.whyDone]?.m ?? ''} ${hs[this.whyDone]?.name ?? ''}`)
        this.whyDone++
        return
      }
      this.step++
      if (this.step === 1) this.say(`가설 세우기, ${hs.length}개 남김`)
      if (this.step === 3) this.say('수율과의 관계 확인')
      if (this.step === 4) this.say(`겹치는지 확인, 원인 후보 ${hs.filter((h) => h.result).length}개`)
      if (this.step === 5)
        this.say(
          `원인 번호, ${hs
            .filter((h) => h.result)
            .map((h) => h.result + ' ' + h.m)
            .join(', ')}`,
        )
      if (this.step >= STEPS.length) {
        clearInterval(this.timer)
        this.running = false
        this.took = Math.round((Date.now() - this.startedAt) / 1000)
        flow.analysed = true
        this.say('분석 끝, 조사 보고서 초안 작성')
        runs.add(batch, this.took, this.log.map((l) => l.text).reverse())
        toast.show('ok', `Batch ${batch} 분석이 끝났습니다. 원인 후보 2개`)
      }
    }, 1100)
  },
})
