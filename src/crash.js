// 전역 안전망. 화면 코드가 터졌을 때 빈 화면으로 멈추지 않게 한다.
// 1) 화면을 그리다 터지면(setup, render) 그 화면 자리에 안내와 다시 불러오기 단추를 띄운다. 메뉴로 다른 화면에 가면 풀린다.
// 2) 그 밖의 잡히지 않은 오류(단추 처리, 감시, 약속)는 화면을 그대로 두고 아래 알림 띠로 알린다.
// 3) 배포 뒤에 열려 있던 탭이 옛 묶음 파일을 찾다 실패하면 한 번만 새로 고쳐 새 판을 받는다.
import { reactive } from 'vue'
import { toast } from './toast'

// broken: 본문 자리에 안내를 띄운다. stale: 새 화면 파일을 받지 못해서 띄운 것(글이 다르다)
export const crash = reactive({ broken: false, stale: false })

// Vue는 개발 때는 낱말로, 운영 빌드에서는 번호가 붙은 주소로 터진 곳을 알려 준다(0은 setup, 1은 render)
export const brokeWhileDrawing = (info) => /^(setup function|render function)$|#runtime-[01]$/.test(String(info))

// 묶음 파일을 못 받았을 때 브라우저마다 다른 글
export const isStaleChunk = (error) =>
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS/i.test(
    String(error?.message ?? error),
  )

const RELOAD_KEY = 'yield-rca-reloaded-at'
const RELOAD_GAP_MS = 60000 // 이 안에 또 실패하면 새로 고침을 되풀이하지 않는다
// 새로 고쳤으면 true. 방금 고쳤는데 또 실패한 것이면 false(부르는 쪽이 알림을 띄운다)
export function reloadOnce(storage = sessionStorage, now = Date.now(), reload = () => location.reload()) {
  let last = 0
  try {
    last = Number(storage.getItem(RELOAD_KEY)) || 0
  } catch {
    /* 저장소를 못 쓰면 한 번은 고친다 */
  }
  if (now - last < RELOAD_GAP_MS) return false
  try {
    storage.setItem(RELOAD_KEY, String(now))
  } catch {
    return false
  } // 적지 못하면 되풀이를 막을 수 없으니 고치지 않는다
  reload()
  return true
}

let lastToast = 0
function tell(text) {
  // 같은 오류가 연달아 나도 알림은 3초에 하나만
  if (Date.now() - lastToast < 3000) return
  lastToast = Date.now()
  toast.show('fail', text)
}

// 터진 조각이 본문(RouterView) 아래에 있는지. 물어보기나 알림처럼 본문 밖의 조각이 터졌을 때는 본문을 내리지 않는다
export function insideView(instance) {
  for (let i = instance; i; i = i.$parent) if (i.$options?.name === 'RouterView') return true
  return false
}

// 묶음 파일을 못 받았을 때 무엇을 할지 고른다. offline: 연결이 끊긴 것이라 그대로 둔다,
// wait: 새로 고침을 걸었으니 아무것도 하지 않는다, notice: 방금 새로 고쳤는데도 안 됐으니 안내를 띄운다
export function staleAction({ online = true, reloading = false, reloaded = false } = {}) {
  if (!online) return 'offline'
  return reloading || reloaded ? 'wait' : 'notice'
}

export function installCrashGuard(app, router) {
  let reloading = false
  // to: 가려던 화면. 새로 고친 뒤 그 화면이 열리게 주소를 먼저 바꿔 둔다
  // view: 본문이 쓸 파일인지. 어느 조각의 파일인지 모르면(false) 쓰던 화면을 내리지 않고 알림 띠로만 알린다
  const stale = (error, to, view = false) => {
    if (!isStaleChunk(error)) return false
    const online = navigator.onLine !== false
    const reloaded = online && !reloading && reloadOnce(sessionStorage, Date.now(), () => {
      reloading = true
      if (to?.fullPath) location.hash = '#' + to.fullPath
      location.reload()
    })
    const action = staleAction({ online, reloading, reloaded })
    if (action === 'offline') tell('연결이 끊겼습니다. 연결을 확인한 뒤 다시 시도해 주세요')
    // 알림 띠는 5초 뒤 사라지므로, 본문을 그리지 못한 경우의 안내는 본문 자리에 남긴다
    if (action === 'notice' && view) Object.assign(crash, { broken: true, stale: true })
    // 같은 실패가 라우터 오류로도 와서 본문 안내가 이미 떴으면 알림 띠를 겹치지 않는다(어느 쪽이 먼저 올지 몰라 한 박자 늦춰 본다)
    if (action === 'notice' && !view) setTimeout(() => crash.stale || tell('새 화면을 받지 못했습니다. 새로 고쳐 주세요'), 0)
    return true
  }
  app.config.errorHandler = (error, instance, info) => {
    console.error(error, info)
    // 본문을 그리다 못 받은 파일일 때만 본문 자리 안내로 남긴다. 단추 처리에서 난 것이면 쓰던 화면을 두고 알림만 띄운다
    if (stale(error, null, brokeWhileDrawing(info) && insideView(instance))) return
    if (brokeWhileDrawing(info) && insideView(instance)) Object.assign(crash, { broken: true, stale: false })
    else tell('작업을 끝내지 못했습니다. 다시 시도해 주세요')
  }
  // 화면이 실제로 바뀐 뒤에 안내를 걷는다(옮기기 전에 걷으면 터진 화면을 한 번 더 그리다 다시 터진다)
  router.afterEach((_to, _from, failure) => {
    if (!failure) Object.assign(crash, { broken: false, stale: false })
  })
  router.onError((error, to) => {
    if (!stale(error, to, true)) console.error(error)
  })
  // vite:preloadError는 듣지 않는다. 거기서 막으면 import()가 조용히 끝나서, 라우터가 가려던 화면(to)을 알려 주는 onError까지 오지 않는다
  window.addEventListener('unhandledrejection', (event) => {
    if (event.reason?.name === 'AbortError') return // 화면을 떠나며 우리가 끊은 요청
    if (!stale(event.reason)) tell('작업을 끝내지 못했습니다. 다시 시도해 주세요')
  })
}
