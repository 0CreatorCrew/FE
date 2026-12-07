import { describe, expect, it } from 'vitest'
import { CAPA_STATE } from './qaCapa'
import { capaAnalysisProgress } from './qaCapaProgress'

const plan = {
  steps: ['RCA 확인', '문서 확인', '조치안 분석', '근거 정리'],
  causes: [
    { id: 'R1', title: '원인 하나' },
    { id: 'R2', title: '원인 둘' },
  ],
  progress: [{ id: 'R1' }, { id: 'R2' }],
}
const at = (progress, status = CAPA_STATE.RUNNING) => capaAnalysisProgress({ status, progress, plan })

describe('CAPA 진행 표시', () => {
  it('원인 수는 실제 목록에서 계산하고 진행 설명은 배열 순서 대신 원인 ID로 연결한다', () => {
    const record = {
      status: CAPA_STATE.RUNNING,
      progress: 0.65,
      plan: {
        ...plan,
        causes: [
          { id: 'C7', title: '일곱째 실제 원인' },
          { id: 'C3', title: '셋째 실제 원인' },
          { id: 'C5', title: '다섯째 실제 원인' },
          { id: 'blank', placeholder: true },
        ],
        progress: [
          { id: 'C5', text: '다섯째 근거 확인' },
          { id: 'C7', text: '일곱째 근거 확인' },
          { id: 'C3', text: '셋째 근거 확인' },
          { id: 'old', text: '이전 원인' },
        ],
      },
    }
    const display = capaAnalysisProgress(record)
    expect(display.current).toBe('조치안 분석 · 2 / 3')
    expect(display.causes.map((c) => [c.id, c.text])).toEqual([
      ['C7', '일곱째 근거 확인'],
      ['C3', '셋째 근거 확인'],
      ['C5', '다섯째 근거 확인'],
    ])
    expect(capaAnalysisProgress({ ...record, plan: { ...record.plan, causes: [] } }).causes).toEqual([])
  })
  it('자료 확인 중에는 원인 카드를 대기로 두고 지난 로그만 표시한다', () => {
    const display = at(0.3)
    expect(display.logs.map((l) => l.text)).toEqual(['RCA 확인'])
    expect(display.current).toBe('문서 확인')
    expect(display.causes.map((c) => c.status)).toEqual(['대기', '대기'])
  })
  it('원인별 분석 진행에 따라 현재 원인과 이전 원인을 구분한다', () => {
    expect(at(0.51).current).toBe('조치안 분석 · 1 / 2')
    expect(at(0.51).causes.map((c) => c.status)).toEqual(['분석 중', '대기'])
    expect(at(0.65).current).toBe('조치안 분석 · 2 / 2')
    expect(at(0.65).causes.map((c) => c.status)).toEqual(['확인 완료', '분석 중'])
    expect(at(0.8).causes.map((c) => c.status)).toEqual(['확인 완료', '확인 완료'])
  })
  it('시작 확인은 아직 분석 완료로 표시하지 않으며 완료·조치 중에는 로그를 복원한다', () => {
    const starting = at(1, CAPA_STATE.STARTING)
    expect(starting.current).toBe('분석 요청 확인 중')
    expect(starting.logs).toEqual([])
    expect(starting.causes.every((c) => c.status === '대기')).toBe(true)
    for (const status of [CAPA_STATE.READY, CAPA_STATE.ACTIVE]) {
      expect(at(0, status)).toMatchObject({ running: false, orb: 'working', logs: plan.steps.map((text, id) => ({ id, text })) })
    }
  })
  it('진행 자료가 없거나 실패한 실행은 가짜 현재 단계·완료 로그를 만들지 않는다', () => {
    expect(capaAnalysisProgress({ status: CAPA_STATE.STARTING })).toMatchObject({ logs: [], causes: [], current: '분석 요청 확인 중' })
    expect(at(1, CAPA_STATE.FAILED)).toMatchObject({ running: false, logs: [] })
    expect(at(1, CAPA_STATE.FAILED).causes.every((c) => c.status === '대기')).toBe(true)
  })
  it('다른 사건 표시와 원본 계획을 변경하지 않는다', () => {
    const original = JSON.stringify(plan),
      first = at(0.51),
      second = at(0.1)
    first.causes[0].id = '변경'
    expect(second.causes.every((c) => c.status === '대기')).toBe(true)
    expect(JSON.stringify(plan)).toBe(original)
  })
  it('실제 원인의 CAPA 자료 부족은 원인을 지우거나 확인 완료로 꾸미지 않는다', () => {
    const record = { status: CAPA_STATE.RUNNING, progress: 0.65, plan: { ...plan, progress: [{ id: 'R1' }, { id: 'R2', missing: true }] } }
    expect(capaAnalysisProgress(record).causes.map((c) => c.status)).toEqual(['확인 완료', '자료 없음'])
    expect(capaAnalysisProgress({ ...record, status: CAPA_STATE.READY }).causes[1].status).toBe('자료 없음')
  })
})
