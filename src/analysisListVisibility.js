// 목록에서 제외해도 서버 기록과 직접 상세 열람은 유지한다.
const HIDDEN_ANALYSIS_BATCHES = new Set(['717'])
export const analysisListBatchVisible = batch => !HIDDEN_ANALYSIS_BATCHES.has(String(batch))
