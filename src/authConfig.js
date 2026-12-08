// 인증 모드는 업무 API의 VITE_API_REAL과 독립적으로 고른다.
export const REAL_AUTH = import.meta.env.VITE_AUTH_MODE !== 'mock'
