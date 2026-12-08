// 물어보기 창이 받은 답을 화면에 그릴 모양으로 바꾼다. 화면 없이 시험할 수 있게 따로 둔다.
export const NONE = '자료에서 답을 찾지 못했습니다'
export const SIZE = { w: 420, h: 600 }
const MIN = { w: 340, h: 380 }
// 창이 가리면 안 되는 자리. 오른쪽과 아래는 28씩 띄우고, 위로는 종(84), 왼쪽으로는 옆 메뉴(272)를 남긴다
// 폭이 900 이하면 옆 메뉴가 없어 왼쪽도 28만 띄운다. AskPanel.vue의 CSS 한도와 같은 값이다
const room = (view) => ({ w: view.w - (view.w > 900 ? 300 : 56), h: view.h - 112 })

// 출처의 갈래. 보고서와 분석 결과는 문서, 그 밖의 기록은 DB다. 서버가 갈래를 주면 그것을 쓴다
const kindOf = (label) => (/보고서|문서|분석 결과/.test(label) ? '문서' : 'DB')
const source = (s) => (typeof s === 'string' ? { kind: kindOf(s), label: s.trim() } : { kind: s?.kind === '문서' ? '문서' : 'DB', label: String(s?.label ?? '').trim() })
// 출처 목록을 { kind, label } 모양으로 맞춘다. 옛 저장분은 쉼표로 이은 글자 하나였다
export const asSources = (v) => (typeof v === 'string' ? v.split(',') : Array.isArray(v) ? v : []).map(source).filter((s) => s.label)

// 받은 답에서 보일 것만 고른다. 출처가 없으면 글을 버리고, 이동 단추는 이 사이트에 있는 화면의 주소일 때만 만든다
// known(주소)는 그 주소가 이 사이트의 화면인지 알려 준다
export function shown(a, known = () => false) {
  const sources = asSources(a?.sources)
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
  const max = room({ w: pick(view?.w, Infinity), h: pick(view?.h, Infinity) })
  return { w: bound(pick(size?.w, SIZE.w), MIN.w, max.w), h: bound(pick(size?.h, SIZE.h), MIN.h, max.h) }
}

// 모서리를 끌었을 때의 크기. 창은 오른쪽 아래에 붙어 있어서 왼쪽 위로 끌수록 커진다
export const dragged = (start, point, view) => fitSize({ w: start.w + (start.x - point.x), h: start.h + (start.y - point.y) }, view)
// 화살표 키 한 번의 크기. 모서리가 움직이는 쪽과 같다: 왼쪽과 위는 키우고 오른쪽과 아래는 줄인다. 다른 키면 null
const NUDGE = { ArrowLeft: [24, 0], ArrowRight: [-24, 0], ArrowUp: [0, 24], ArrowDown: [0, -24] }
export const nudged = (size, key, view) => (NUDGE[key] ? fitSize({ w: size.w + NUDGE[key][0], h: size.h + NUDGE[key][1] }, view) : null)

// 길잡이가 찾은 길이 실제 화면인지. 다른 곳으로 보내는 길과 없는 주소를 받는 404 화면은 화면으로 치지 않는다
export const realScreen = (matched) => (matched ?? []).some((r) => !r.redirect && !r.meta?.missing)
