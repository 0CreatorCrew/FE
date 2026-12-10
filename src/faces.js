// 사람의 얼굴 사진. 서버가 사진을 주지 않으므로 화면이 역할로 고른다(공정 엔지니어 김민준, 품질 담당자 이서연). 사진은 AI로 만든 것이다
// 옆 메뉴와 대화 창의 작은 얼굴은 132px로 줄인 사진을 쓴다(명찰용 큰 사진은 명찰 장면에서만 받는다)
import processFace from './assets/face/process.jpg'
import qualityFace from './assets/face/quality.jpg'
import { ROLE } from './role'

// 명찰에 넣는 큰 사진은 명찰 장면에서만 받는다
export const badgePhoto = (role) => ({ [ROLE.PROCESS]: () => import('./assets/badge/process.jpg'), [ROLE.QUALITY]: () => import('./assets/badge/quality.jpg') })[role]?.().then((m) => m.default)
export const FACES = { [ROLE.PROCESS]: processFace, [ROLE.QUALITY]: qualityFace }
