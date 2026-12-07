// bot-avatars는 React용 조각과 그리기 함수를 한 파일에 담아 내보낸다.
// 우리는 그리기 함수(BotAvatarSim, drawBotAvatarFrame)만 쓰므로, 그 파일 맨 위의 React 불러오기를 이 빈 껍데기로 돌린다.
// vite.config.js의 alias가 react와 react/jsx-runtime을 여기로 보낸다. React 조각(BotAvatar)은 쓰지 않는다.
const none = () => undefined
export const forwardRef = (render) => render
export const useRef = (current) => ({ current })
export const useState = (value) => [value, none]
export const useId = () => 'agent'
export const useEffect = none
export const useLayoutEffect = none
export const useImperativeHandle = none
export const jsx = none
export const jsxs = none
export default {}
