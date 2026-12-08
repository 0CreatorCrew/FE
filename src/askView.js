// 물어보기 창이 받은 답을 화면에 그릴 모양으로 바꾼다. 화면 없이 시험할 수 있게 따로 둔다.
export const NONE = '자료에서 답을 찾지 못했습니다'
export const SIZE = { w: 420, h: 600 }
const MIN = { w: 340, h: 380 }
const EDGE = 56 // 창 둘레에 남기는 자리

// 출처의 갈래. 보고서와 분석 결과는 문서, 그 밖의 기록은 DB다. 서버가 갈래를 주면 그것을 쓴다
const kindOf = (label) => (/보고서|문서|분석 결과/.test(label) ? '문서' : 'DB')
const source = (s) => (typeof s === 'string' ? { kind: kindOf(s), label: s } : { kind: s?.kind === '문서' ? '문서' : 'DB', label: String(s?.label ?? '') })

// 받은 답에서 보일 것만 고른다. 출처가 없으면 글을 버리고, 이동 단추는 이 사이트에 있는 화면의 주소일 때만 만든다
// known(주소)는 그 주소가 이 사이트의 화면인지 알려 준다
export function shown(a, known = () => false) {
  const sources = (Array.isArray(a?.sources) ? a.sources : []).map(source).filter((s) => s.label)
  if (!a || a.no_answer || !sources.length || !a.text) return { none: true, text: NONE }
  const to = a.link?.[1]
  const inside = typeof to === 'string' && to.startsWith('/') && !to.startsWith('//')
  // 살펴본 과정. 서버가 주지 않으면 어느 자료를 찾았는지만 적는다
  const steps = Array.isArray(a.steps) && a.steps.length ? a.steps.map(String) : sources.map((s) => `${s.label}에서 찾음`)
  return { text: String(a.text), sources, steps, link: inside && known(to) ? [String(a.link[0]), to] : null }
}

// 창의 크기를 화면 안에 가둔다. 저장된 값이 틀렸으면 처음 크기로 돌아간다
export function fitSize(size, view) {
  const pick = (v, d) => (Number.isFinite(v) ? v : d)
  const bound = (v, min, max) => Math.round(Math.max(min, Math.min(Math.max(min, max), v)))
  return {
    w: bound(pick(size?.w, SIZE.w), MIN.w, pick(view?.w, Infinity) - EDGE),
    h: bound(pick(size?.h, SIZE.h), MIN.h, pick(view?.h, Infinity) - EDGE),
  }
}
