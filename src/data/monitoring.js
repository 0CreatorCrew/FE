// 수율 모니터링 화면의 데이터 (지금: 2021.01.22 04:12. Batch 851이 막 끝났고, 852와 861(Code 13), 856(Code 23)이 서로 다른 타정기에서 타정 중).
// 타정 수율, 하한, 셋업 값은 레크 공개 자료에서 tools/build_data.py로 뽑아 yieldRuns.json에 넣었다.
// 하한 = 그 제품 타정 수율의 가운데 값 - 3 x 1.4826 x MAD (제품 13은 97.684, 팀 값과 같다).
// 칭량과 혼합의 "범위 안"은 레크 자료에 없는 업무 상태다.

// 지금 조치가 필요한 일탈. 여기 없는 하한 아래 배치는 이미 종결된 것으로 본다.
export const activeDeviations = [851]

// 지금 이 제품의 배치들이 어느 공정에 있는가. 묶음마다 한 줄이고, 줄 안에서 배치가 공정 칸에 놓인다.
// 묶음은 서로 다른 타정기에서 같이 돌기 때문에 줄을 나눈다(2021.01.22 04:12에 Code 13은 묶음 164와 168이 같이 돈다).
// 타정 칸의 배치와 시작 시각은 레크 자료다. 다른 공정의 위치는 레크에 없는 업무 상태라 만든 값이다.
// state: alert 하한 아래로 끝나 붙잡혀 있음 / running 지금 그 공정이 도는 중 / ok 정상으로 지나가는 중 / wait 앞 공정을 기다림 / planned 예정
export const stageNames = ['칭량', '혼합', '타정', '코팅', '포장']
export const pipeline = {
  13: [
    {
      campaign: 164,
      cells: [
        [
          { no: 854, state: 'planned' },
          { no: 855, state: 'planned' },
        ],
        [{ no: 853, state: 'wait' }],
        [
          { no: 852, state: 'running' },
          { no: 851, state: 'alert' },
        ],
        [{ no: 850, state: 'ok' }],
        [],
      ],
    },
    { campaign: 168, cells: [[{ no: 863, state: 'planned' }], [{ no: 862, state: 'wait' }], [{ no: 861, state: 'running' }], [], []] },
  ],
  23: [{ campaign: 163, cells: [[{ no: 858, state: 'planned' }], [{ no: 857, state: 'wait' }], [{ no: 856, state: 'running' }], [], []] }],
}

// 공장을 본뜬 그림(지금 보기)에 쓰는 자리 배치.
// 타정기가 세 대라는 것은 레크의 타정 시각이 세 줄로 따로 이어지는 데서 추정했다. 타정기 이름(1, 2, 3)과 다른 공정의 위치는 만든 값이다.
// running: 지금 찍는 배치 / held: 방금 끝났는데 하한 아래라 붙잡힌 배치 / next: 그 타정기에서 다음에 찍을 배치
export const twin = {
  presses: [
    { name: '타정기 1', code: 13, campaign: 168, running: 861, next: 862 },
    { name: '타정기 2', code: 13, campaign: 164, running: 852, held: 851, next: 853 },
    { name: '타정기 3', code: 23, campaign: 163, running: 856, next: 857 },
  ],
  before: [
    {
      name: '칭량',
      items: [
        { no: 854, code: 13 },
        { no: 855, code: 13 },
        { no: 863, code: 13 },
        { no: 858, code: 23 },
      ],
      note: '예정',
    },
    {
      name: '혼합',
      items: [
        { no: 853, code: 13 },
        { no: 862, code: 13 },
        { no: 857, code: 23 },
      ],
      note: '혼합 끝',
    },
  ],
  after: [
    { name: '코팅', items: [{ no: 850, code: 13 }], note: '진행 중' },
    { name: '포장', items: [], note: '' },
  ],
}

// 배치를 눌렀을 때 표에 나오는 항목. key는 yieldRuns.json의 m과 stats의 이름.
export const metrics = [
  { key: 'setup', label: '셋업 시간', unit: '분', digits: 0 },
  { key: 'runs', label: '시운전', unit: '회', digits: 0 },
  { key: 'waste', label: '셋업 폐기', unit: '정', digits: 0 },
  { key: 'rsd', label: '무게 편차', unit: '%', digits: 2 },
  { key: 'stop', label: '본생산 정지', unit: '분', digits: 0 },
  { key: 'speed', label: '타정 속도', unit: '천 정/시간', digits: 0 },
]
