import { describe, expect, it } from 'vitest'
import { NONE, SIZE, asSources, dragged, fitSize, nudged, shown, realScreen } from './askView'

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

  it('쉼표로 이은 글자 하나로 온 출처도 딱지 하나씩으로 나눈다', () => {
    expect(asSources('배치 기록, 보고서 목록')).toEqual([
      { kind: 'DB', label: '배치 기록' },
      { kind: '문서', label: '보고서 목록' },
    ])
    expect(asSources(undefined)).toEqual([])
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

  it('옆 메뉴(272)와 위의 종(84)을 가리지 않는 데까지만 커지고 340×380보다 작아지지 않는다', () => {
    expect(fitSize({ w: 5000, h: 5000 }, { w: 1440, h: 900 })).toEqual({ w: 1140, h: 788 })
    expect(fitSize({ w: 5000, h: 5000 }, { w: 800, h: 700 })).toEqual({ w: 744, h: 588 }) // 폭 900 이하는 옆 메뉴가 없다
    expect(fitSize({ w: 10, h: 10 }, { w: 1440, h: 900 })).toEqual({ w: 340, h: 380 })
  })

  it('저장된 값이 틀렸으면 처음 크기로 돌아간다', () => {
    expect(fitSize({ w: '넓게', h: NaN }, { w: 1440, h: 900 })).toEqual(SIZE)
  })

  it('모서리를 왼쪽 위로 끌면 커지고 오른쪽 아래로 끌면 줄어든다', () => {
    const start = { x: 1000, y: 300, w: 420, h: 600 }
    const view = { w: 1440, h: 900 }
    expect(dragged(start, { x: 900, y: 250 }, view)).toEqual({ w: 520, h: 650 })
    expect(dragged(start, { x: 1050, y: 400 }, view)).toEqual({ w: 370, h: 500 })
    expect(dragged(start, { x: 2000, y: 2000 }, view)).toEqual({ w: 340, h: 380 })
  })

  it('화살표 키는 24씩 바꾸고 다른 키는 받지 않는다', () => {
    const view = { w: 1440, h: 900 }
    expect(nudged(SIZE, 'ArrowLeft', view)).toEqual({ w: 444, h: 600 })
    expect(nudged(SIZE, 'ArrowRight', view)).toEqual({ w: 396, h: 600 })
    expect(nudged(SIZE, 'ArrowUp', view)).toEqual({ w: 420, h: 624 })
    expect(nudged(SIZE, 'ArrowDown', view)).toEqual({ w: 420, h: 576 })
    expect(nudged(SIZE, 'Enter', view)).toBe(null)
  })
})

describe('이동 단추가 갈 수 있는 화면', () => {
  it('실제 화면만 화면으로 친다. 다른 곳으로 보내는 길과 404 화면은 아니다', () => {
    expect(realScreen([{ meta: { menu: 'rca' } }])).toBe(true)
    expect(realScreen([{ redirect: '/monitoring', meta: {} }])).toBe(false)
    expect(realScreen([{ meta: { missing: true } }])).toBe(false)
    expect(realScreen([{ meta: { qa: true, missing: true } }])).toBe(false)
    expect(realScreen([])).toBe(false)
    expect(realScreen(undefined)).toBe(false)
  })
})
