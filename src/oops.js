// 실패를 받아 화면에 보일 안내를 고른다: 코드, 한 줄, 사용자가 할 수 있는 일 하나, 그리고 어디에 보일지.
// where: 화면을 아예 못 보여 주는 실패(500번대, 서버에 닿지 못함, 403, 404)는 본문 자리에 얼굴과 함께(SCREEN),
// 잠깐 그런 것이거나 다시 하면 되는 실패(401, 408, 429, 그 밖의 400번대)는 아래에 잠깐 뜨는 토스트로(TOAST) 알린다.
// 서버 호출 실패는 http.js가 status를 붙여 던진다(0이면 서버에 닿지 못함). 그 밖의 오류는 status가 없다.
export const ACT = { RETRY: 'retry', LOGIN: 'login', HOME: 'home' }
export const WHERE = { SCREEN: 'screen', TOAST: 'toast' }
export const LABEL = { retry: '다시 불러오기', login: '다시 로그인', home: '첫 화면으로' }

const SLOW = '서버가 제때 답하지 않았습니다'
const DOWN = '서버가 잠시 쉬고 있습니다'
const COPY = {
  401: { line: '로그인이 풀렸습니다', act: ACT.LOGIN, where: WHERE.TOAST },
  403: { line: '볼 수 있는 권한이 없습니다', act: ACT.HOME },
  404: { line: '찾는 자료가 없습니다', act: ACT.HOME },
  408: { line: SLOW, act: ACT.RETRY, where: WHERE.TOAST },
  429: { line: '요청이 너무 잦았습니다. 잠시 뒤에 다시 해 주세요', act: ACT.RETRY, where: WHERE.TOAST },
  500: { line: '서버에서 오류가 났습니다', act: ACT.RETRY },
  502: { line: DOWN, act: ACT.RETRY },
  503: { line: '서버를 점검하고 있습니다', act: ACT.RETRY },
  504: { line: SLOW, act: ACT.RETRY },
}
export const PLAIN = '불러오지 못했습니다'

// online: 브라우저가 인터넷에 붙어 있는지(navigator.onLine). 테스트에서 넣어 볼 수 있게 인자로 받는다
export function oopsFor(error, online = true) {
  const status = Number.isInteger(error?.status) ? error.status : null
  if (status === 0) {
    // 서버에 닿지 못함. 인터넷이 끊겼는지, 서버가 답이 늦은지, 꺼져 있는지를 나눈다
    const line = !online ? '인터넷 연결이 끊겼습니다' : error.message === SLOW ? SLOW : '서버에 닿지 못했습니다'
    return { code: '', line, act: ACT.RETRY, where: WHERE.SCREEN }
  }
  if (status == null || status < 400 || status > 599) return { code: '', line: PLAIN, act: ACT.RETRY, where: WHERE.SCREEN }
  const known = COPY[status]
  if (known) return { code: String(status), where: WHERE.SCREEN, ...known }
  // 표에 없는 코드: 500번대는 서버 오류 화면으로, 400번대는 토스트로 알린다
  return status >= 500 ? { code: String(status), line: COPY[500].line, act: ACT.RETRY, where: WHERE.SCREEN } : { code: String(status), line: PLAIN, act: ACT.RETRY, where: WHERE.TOAST }
}

// 화면을 그리다 난 오류와, 배포 뒤 옛 화면 파일을 받지 못한 경우
export const crashLine = (stale) => (stale ? '새 화면을 받지 못했습니다' : '화면을 표시하지 못했습니다')

// 단추를 눌러 한 일(저장, 제출, 승인)이 실패했을 때 토스트에 적을 한 줄. 쓰던 화면은 그대로 둔다.
// 코드가 없는 오류는 우리 코드가 적은 글(error.message)을 쓰고, 그것도 없으면 보통 안내를 쓴다
const AGAIN = '작업을 끝내지 못했습니다. 다시 시도해 주세요'
const TOAST = {
  401: '로그인이 풀렸습니다. 다시 로그인해 주세요',
  403: '이 작업을 할 권한이 없습니다',
  404: '대상을 찾지 못했습니다. 새로 고쳐 확인해 주세요',
  408: SLOW + '. 다시 시도해 주세요',
  409: '다른 곳에서 먼저 바뀌었습니다. 새로 고쳐 확인해 주세요',
  422: '입력한 값을 확인해 주세요',
  429: COPY[429].line,
  504: SLOW + '. 다시 시도해 주세요',
}
export function toastFor(error, online = true) {
  const status = Number.isInteger(error?.status) ? error.status : null
  if (status == null) return (typeof error?.message === 'string' && error.message.trim()) || AGAIN
  if (status === 0) return !online ? '인터넷 연결이 끊겼습니다. 연결을 확인해 주세요' : error.message === SLOW ? TOAST[408] : '서버에 닿지 못했습니다. 다시 시도해 주세요'
  if (TOAST[status]) return TOAST[status]
  return status >= 500 && status <= 599 ? '서버에서 오류가 났습니다. 잠시 뒤 다시 시도해 주세요' : AGAIN
}

// 불러오기 실패 안내(LoadFail)가 보일 것: 글, 단추, 한 줄로 줄일지, 토스트로 따로 알릴 글.
// here는 지금 주소, start는 역할의 첫 화면. 이미 첫 화면이면 "첫 화면으로"가 아무 일도 하지 않으므로 다시 불러오기를 준다
export function noticeFor(error, online, here, start) {
  const found = oopsFor(error, online)
  const act = found.act === ACT.HOME && here === start ? ACT.RETRY : found.act
  const brief = found.where === WHERE.TOAST
  // 토스트가 사라진 뒤에도 단추가 왜 "다시 로그인"인지 알 수 있게, 로그인이 풀린 경우만 까닭을 본문에도 남긴다
  const line = brief && act !== ACT.LOGIN ? PLAIN : found.line
  // 본문 한 줄이 이미 같은 글이면(401, 표에 없는 400번대) 토스트로 한 번 더 말하지 않는다
  return { code: found.code, act, brief, line, toast: brief && found.line !== line ? found.line : '' }
}
