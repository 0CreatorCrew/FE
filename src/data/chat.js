// 물어보기의 가짜 답: Batch 851 이야기. 숫자는 배치 카드(batchCase.js)와 분석 결과(rca.js)에 있는 값과 같다.
// 배치 번호나 제품을 물으면 src/chatData.js가 레크 자료에서 먼저 답하고, 거기서 못 찾은 질문만 여기로 온다.
// 백엔드가 붙으면 이 파일은 없어지고 서버의 답을 그대로 보여 준다.
const DASH = ['수율 대시보드에서 보기', '/monitoring?batch=851']
const RECORDS = '배치 기록(레크 자료)'

// 규칙 한 줄: 질문에 든 낱말(when), 출처(sources), 답(say)
const RULES = [
  {
    when: /어디까지|진행/,
    sources: ['RCA Agent 진행 상태'],
    say: ({ flow, agent }) =>
      agent.running
        ? {
            text: `Batch ${agent.batch} 분석은 여섯 단계 중 ${Math.min(agent.step + 1, 6)}번째 단계(${agent.label})입니다.`,
            link: ['RCA 분석 보기', '/rca/851'],
          }
        : flow.analysed
          ? { text: '지금 돌고 있는 분석은 없습니다. Batch 851의 분석은 끝났고 원인 후보가 두 개 나왔습니다.', link: ['RCA 분석 보기', '/rca/851'] }
          : flow.confirmed
            ? { text: 'Batch 851 분석이 끝나지 않았습니다. 수율 대시보드의 배치 카드에서 다시 돌릴 수 있습니다.', link: DASH }
            : { text: '아직 분석을 시작하지 않았습니다. 발생 보고서를 승인하면 RCA Agent가 분석을 시작합니다.', link: DASH },
  },
  {
    when: /로트|원료|자재|입자|입도|D90/i,
    sources: ['원료 시험 기록', RECORDS],
    say: () => ({
      text: 'Batch 850과 851은 주성분 로트 205를 썼습니다. 두 배치의 타정 수율은 97.822%와 96.506%입니다. 로트 208을 쓰는 Batch 852는 타정 중이라 아직 값이 없습니다. 로트 205의 입도 D90 170 ㎛는 평소 범위 안입니다.',
      link: ['근거 자료의 자재 탭 보기', '/rca/851/sources/material'],
    }),
  },
  {
    when: /하한|기준/,
    sources: [RECORDS],
    say: () => ({
      text: 'Code 13의 하한은 97.684%입니다. Code 13 타정 수율의 가운데 값 98.956%에서 평소 흩어지는 폭의 3배를 뺀 값입니다.',
      link: ['수율 대시보드 보기', '/monitoring'],
    }),
  },
  {
    when: /비슷|유사|전에도|과거/,
    sources: [RECORDS],
    say: () => ({
      text: 'Code 13에서 셋업 폐기가 많았던 배치는 Batch 749(19,157정, 타정 수율 98.294%)와 Batch 850(18,516정, 타정 수율 97.822%)입니다. Batch 851은 24,254정입니다.',
      link: DASH,
    }),
  },
  {
    when: /보고서|고칠|처리/,
    sources: ['보고서 목록'],
    say: ({ flow }) =>
      !flow.confirmed
        ? { text: '지금 처리할 것은 Batch 851 발생 보고서입니다. 내용을 보고 승인하면 RCA 분석이 시작됩니다.', link: ['발생 보고서 보기', '/reports/851'] }
        : !flow.analysed
          ? { text: 'Batch 851의 RCA 분석이 끝나지 않았습니다. 분석이 끝나면 조사 보고서가 생깁니다.', link: ['보고서 관리 보기', '/reports'] }
          : !flow.sent
            ? { text: '지금 처리할 것은 Batch 851 조사 보고서입니다. 살펴본 뒤 품질 담당자에게 보내면 됩니다.', link: ['조사 보고서 보기', '/reports/851/rca'] }
            : { text: '지금 내가 처리할 보고서는 없습니다.', link: ['보고서 관리 보기', '/reports'] },
  },
  {
    when: /근거|요약|원인|왜|낮|셋업|폐기|시운전|정지/,
    sources: ['타정 기록', RECORDS],
    say: () => ({
      text: 'Batch 851은 셋업 폐기가 24,254정으로 평소 5,709정의 4.2배였습니다. 셋업 212분 중 203분이 정지였고 시운전을 8회 했습니다. 못 얻은 67,085정 중 42,173정은 기록에 없습니다.',
      link: ['근거 자료의 방법 탭 보기', '/rca/851/sources/method'],
    }),
  },
  {
    // Batch 851의 수율을 묻거나 Batch 851만 적은 질문. 배치를 적지 않고 수율을 물으면 지금 조치가 필요한 Batch 851로 답한다
    when: /^\s*(?:batch|배치)?\s*851\s*번?\s*$|851.*(?:수율|알려|어때|어땠|얼마|몇|일탈|정상)|^\D*수율(?:은|이|을)?\s*(?:얼마|몇|알려)/i,
    sources: [RECORDS],
    say: () => ({ text: 'Batch 851의 타정 수율은 96.506%입니다. 하한 97.684%보다 1.178%p 낮습니다.', link: DASH }),
  },
]

// 분석이 끝나기 전에는 RCA 화면과 근거 자료가 열리지 않는다. 그리로 가는 단추는 배치 카드로 돌린다
function reachable(a, { flow, agent }) {
  const to = a.link[1]
  if (!to.startsWith('/rca') || flow.analysed || (agent.running && to === '/rca/851')) return a
  return { ...a, link: DASH }
}

// 적어 둔 답은 Batch 851의 것이다. 질문에 다른 배치로 보이는 숫자가 있으면 답하지 않는다("850은 왜 낮나요")
// 로트 번호, 제품 번호, 소수, 단위가 붙은 값은 배치로 보지 않는다
// 단위가 붙은 값("203분", "8회는", "4.2배")인지. 단위 글자로 시작하는 다른 낱말("정지", "시운전", "배치")은 단위가 아니다
const UNITS = String.raw`(?:분|정|회|번|개|년|월|일|시|배|㎛)`
const VALUE = new RegExp(String.raw`(?<![\d,]|\d\.)\d{2,4}(?![\d.,]*\d|\s*%|\s*${UNITS}(?![가-힣]|\w)|\s*${UNITS}(?=이|가|은|는|을|를|과|와|의|에|도|만|으로))`)
function asksOther(q) {
  const rest = q
    .replace(/(?:로트|code)\s*\d+(?:\s*(?:과|와|,)\s*\d+)*/gi, '')
    .replace(/\d+\s*번\s*로트/g, '')
    .replace(/D\d{2}(?:\s*\d+)?/gi, '') // 입도 "D90 170"
    .replace(/851/g, '')
  return VALUE.test(rest)
}

// 서버가 줄 모양 그대로: { text, sources, link, no_answer }
export function storyAnswer(q, state) {
  const rule = !asksOther(q) && RULES.find((r) => r.when.test(q))
  if (!rule) return { text: '', sources: [], no_answer: true }
  return { ...reachable(rule.say(state), state), sources: rule.sources }
}
