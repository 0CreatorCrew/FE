// 실패를 받아 화면에 보일 안내를 고른다: 코드, 한 줄, 그리고 사용자가 할 수 있는 일 하나.
// 서버 호출 실패는 http.js가 status를 붙여 던진다(0이면 서버에 닿지 못함). 그 밖의 오류는 status가 없다.
export const ACT = { RETRY: 'retry', LOGIN: 'login', HOME: 'home' }
export const LABEL = { retry: '다시 불러오기', login: '다시 로그인', home: '첫 화면으로' }

const SLOW = '서버가 제때 답하지 않았습니다'
const DOWN = '서버가 잠시 쉬고 있습니다'
const COPY = {
  401: { line: '로그인이 풀렸습니다', act: ACT.LOGIN },
  403: { line: '볼 수 있는 권한이 없습니다', act: ACT.HOME },
  404: { line: '찾는 자료가 없습니다', act: ACT.HOME },
  408: { line: SLOW, act: ACT.RETRY },
  429: { line: '요청이 너무 잦았습니다. 잠시 뒤에 다시 해 주세요', act: ACT.RETRY },
  500: { line: '서버에서 오류가 났습니다', act: ACT.RETRY },
  502: { line: DOWN, act: ACT.RETRY },
  503: { line: '서버를 점검하고 있습니다', act: ACT.RETRY },
  504: { line: SLOW, act: ACT.RETRY },
}
const PLAIN = '불러오지 못했습니다'

// online: 브라우저가 인터넷에 붙어 있는지(navigator.onLine). 테스트에서 넣어 볼 수 있게 인자로 받는다
export function oopsFor(error, online = true) {
  const status = Number.isInteger(error?.status) ? error.status : null
  if (status === 0) {
    // 서버에 닿지 못함. 인터넷이 끊겼는지, 서버가 답이 늦은지, 꺼져 있는지를 나눈다
    const line = !online ? '인터넷 연결이 끊겼습니다' : error.message === SLOW ? SLOW : '서버에 닿지 못했습니다'
    return { code: '', line, act: ACT.RETRY }
  }
  if (status == null || status < 400 || status > 599) return { code: '', line: PLAIN, act: ACT.RETRY }
  const known = COPY[status]
  if (known) return { code: String(status), ...known }
  // 표에 없는 코드: 400대는 다시 해도 같으니 안내만 다르게, 500대는 서버 쪽으로 본다
  return { code: String(status), line: status >= 500 ? COPY[500].line : PLAIN, act: ACT.RETRY }
}

// 화면을 그리다 난 오류와, 배포 뒤 옛 화면 파일을 받지 못한 경우
export const crashLine = (stale) => (stale ? '새 화면을 받지 못했습니다' : '화면을 표시하지 못했습니다')
