const modes = new Set((import.meta.env.VITE_API_REAL ?? '').split(',').map((value) => value.trim()))
// 제품·운영 중·과거 이력은 같은 자료 출처로 전환한다.
export const REAL_YIELD = ['all', 'monitoring', 'yieldHistory', 'yieldDashboard'].some((mode) => modes.has(mode))
