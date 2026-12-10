// 원문은 유지하고 화면에서 원문자 번호를 새 줄로 구분한다.
export const formatCapaActionText = text => typeof text === 'string' ? text.replace(/[^\S\r\n]*([①-⑳㉑-㉟㊱-㊿])/gu, '\n$1').trimStart() : text
