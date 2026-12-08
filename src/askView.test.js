import { describe, expect, it } from 'vitest'
import { NONE, SIZE, fitSize, shown } from './askView'

const known = (to) => to.startsWith('/monitoring') || to.startsWith('/reports')

describe('물어보기 답 그리기', () => {
  it('출처를 DB와 문서로 나눈다', () => {
    const a = shown({ text: 'Batch 851의 타정 수율은 96.506%입니다.', sources: ['배치 기록(레크 자료)', '보고서 목록'] }, known)
    expect(a.sources).toEqual([
      { kind: 'DB', label: '배치 기록(레크 자료)' },
      { kind: '문서', label: '보고서 목록' },
    ])
  })

  it('서버가 갈래를 주면 그것을 쓴다', () => {
    const a = shown({ text: '답', sources: [{ kind: '문서', label: '타정 SOP' }, { kind: '모름', label: '원료 시험 기록' }] })
    expect(a.sources.map((s) => s.kind)).toEqual(['문서', 'DB'])
  })

  it('출처가 없는 답은 글을 보이지 않는다', () => {
    expect(shown({ text: '근거 없는 말', sources: [] })).toEqual({ none: true, text: NONE })
    expect(shown({ text: '근거 없는 말', sources: [{ label: '' }] })).toEqual({ none: true, text: NONE })
    expect(shown({ text: '', sources: ['배치 기록'], no_answer: true })).toEqual({ none: true, text: NONE })
    expect(shown(null)).toEqual({ none: true, text: NONE })
  })

  it('살펴본 과정은 서버가 준 것을 쓰고, 없으면 찾아본 자료를 적는다', () => {
    expect(shown({ text: '답', sources: ['타정 기록', '배치 기록(레크 자료)'] }).steps).toEqual(['타정 기록에서 찾음', '배치 기록(레크 자료)에서 찾음'])
    expect(shown({ text: '답', sources: ['타정 기록'], steps: ['Batch 851의 타정 기록을 찾음'] }).steps).toEqual(['Batch 851의 타정 기록을 찾음'])
  })

  it('이동 단추는 이 사이트에 있는 화면일 때만 만든다', () => {
    const base = { text: '답', sources: ['배치 기록'] }
    expect(shown({ ...base, link: ['수율 대시보드에서 보기', '/monitoring?batch=851'] }, known).link).toEqual(['수율 대시보드에서 보기', '/monitoring?batch=851'])
    expect(shown({ ...base, link: ['없는 화면', '/nowhere'] }, known).link).toBe(null)
    expect(shown({ ...base, link: ['밖', '//evil.example/monitoring'] }, known).link).toBe(null)
    expect(shown({ ...base, link: ['밖', 'https://evil.example'] }, known).link).toBe(null)
  })
})

describe('물어보기 창 크기', () => {
  it('처음 크기는 420×600이다', () => {
    expect(fitSize(null, { w: 1440, h: 900 })).toEqual(SIZE)
  })

  it('화면보다 커지지 않고 340×380보다 작아지지 않는다', () => {
    expect(fitSize({ w: 5000, h: 5000 }, { w: 1440, h: 900 })).toEqual({ w: 1384, h: 844 })
    expect(fitSize({ w: 10, h: 10 }, { w: 1440, h: 900 })).toEqual({ w: 340, h: 380 })
  })

  it('저장된 값이 틀렸으면 처음 크기로 돌아간다', () => {
    expect(fitSize({ w: '넓게', h: NaN }, { w: 1440, h: 900 })).toEqual(SIZE)
  })
})
