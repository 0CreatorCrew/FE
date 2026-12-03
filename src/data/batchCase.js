// 수율 대시보드의 배치 카드에 올리는 값 (Batch 851). 알람 직후에 보는 것과, RCA 분석 뒤에 같은 카드에 이어지는 것.
// 분석가 다섯 관점(통계, 공정, 자료 시점, 결정, 원인)의 심사를 거쳐 정한 묶음이다.
// 실측: 레크 공개 자료. 2021-01-22 04:12에 알 수 있는 값만 쓴다(852 이후의 결과, 배치 수율, 완제품 시험 값은 그때 없다).
// 기준: 하한 97.684와 평소 값은 팀 값(Code 13 131배치의 가운데 값). 못 얻은 양은 타정 수율로 환산(계획 1,920,000정).
// 만든 값: 조치 문장과 담당 부서.
export const batchCase = {
  851: {
    basis: '하한과 평소는 팀 기준, Code 13 131배치',
    // 알람 직후 한눈에 보는 것. 발생 보고서 초안에 있는 값이다(셋업 평소 48분만 Code 13 가운데 값)
    glance: {
      y: 96.506,
      limit: 97.684,
      usualY: 98.956,
      // theory: 레크 자료의 배치 크기(size 열). Code 13은 131배치 모두 1,920,000정이다
      theory: 1920000,
      lost: 67085,
      setupWaste: 24254,
      setup: 212,
      stop: 203,
      setupUsual: 48,
      trials: 8,
      status: [
        { text: '제품 처분 보류', tone: 'warn' },
        { text: '품질 영향 평가 전', tone: 'warn' },
        { text: '초기 조치 완료', tone: 'ok' },
      ],
      press: '타정기 2',
      start: ['01.21', '12:01'],
      end: ['01.22', '03:57'],
      lot: 205,
    },
    usual: 98.956,
    lotNote: 'Batch 850, 851에만 쓰임',
    loss: {
      total: 67085,
      usual: 20045,
      note: '타정 수율로 환산, 계획 1,920,000정',
      parts: [
        { key: 'setup', label: '셋업 폐기', value: 24254, usual: 5709, explained: true },
        { key: 'run', label: '본생산 폐기', value: 658, usual: 718 },
        { key: 'none', label: '기록에 없는 양', value: 42173, usual: 12681, unknown: true },
      ],
    },
    run: [
      { no: 850, text: '97.822', note: '로트 205, 하한보다 0.138 높음' },
      { no: 852, text: '타정 중', note: '로트 208' },
    ],
    // 다른 배치와 견준 자리. lo~hi는 Code 13 131배치 가운데 90%가 들어가는 구간(5~95번째), med는 가운데 값. 모두 레크 자료에서 계산
    factors: {
      note: '평소 범위는 Code 13 131배치 가운데 90%가 들어가는 구간',
      groups: [
        {
          name: '원료 시험',
          sub: '주성분 로트 205',
          rows: [
            { k: '수분', v: 1.8, unit: '%', lo: 1.3, med: 1.57, hi: 2.13, d: 1 },
            { k: '입자 크기 D90', v: 170, unit: 'µm', lo: 140, med: 162, hi: 209 },
            { k: '함량', v: 94.1, unit: '%', lo: 93.7, med: 94.2, hi: 94.5, d: 1 },
          ],
        },
        {
          name: '타정 셋업',
          rows: [
            { k: '셋업 시간', v: 212, unit: '분', lo: 33, med: 48, hi: 126 },
            { k: '셋업 폐기', v: 24254, unit: '정', lo: 2528, med: 5709, hi: 12578 },
            { k: '시운전', v: 8, unit: '회', lo: 2, med: 4, hi: 8 },
          ],
        },
        { name: '수량', rows: [{ k: '기록에 없는 양', v: 42173, unit: '정', lo: 3421, med: 12681, hi: 38392 }] },
        {
          name: '타정 본생산',
          rows: [
            { k: '타정 속도', v: 160, unit: '천 정/시간', lo: 120, med: 120, hi: 160 },
            { k: '정지 시간', v: 42, unit: '분', lo: 5, med: 32, hi: 3011 },
            { k: '주압축력', v: 5.26, unit: 'kN', lo: 3.73, med: 5.11, hi: 7.51, d: 2 },
            { k: '충전 깊이 흔들림', v: 0.061, unit: 'mm', lo: 0.035, med: 0.057, hi: 0.133, d: 3 },
            { k: '배출력', v: 246, unit: 'N', lo: 115, med: 178, hi: 288 },
          ],
        },
        {
          name: '공정 중 검사',
          rows: [
            { k: '무게 편차', v: 3.51, unit: '%', lo: 0.74, med: 0.97, hi: 2.5, d: 2, doubt: '값 확인 필요' },
            { k: '경도', v: 47, unit: 'N', lo: 43, med: 49, hi: 58 },
            { k: '두께', v: 3.4, unit: 'mm', lo: 3.2, med: 3.3, hi: 3.5, d: 1 },
          ],
        },
      ],
    },
    // RCA 뒤
    verdict: { explained: '셋업 폐기 24,254정(36%)', unknown: '기록에 없는 양 42,173정(63%)' },
    stages: [
      {
        name: '원료 시험',
        rows: ['주성분 로트 205, 수분 1.8', 'D90 170, 평소 범위 안', '부형제 SMCC 16, 유당 19, 전분 15는 Code 13에서는 Batch 850부터 처음 씀'],
        tone: 'r1',
      },
      { name: '칭량, 혼합', rows: [], none: '자료 없음' },
      { name: '타정', rows: ['시운전 8회, 평소 4회', '셋업 212분 중 정지 203분', '셋업 폐기 24,254정'], tone: 'r2' },
      { name: '코팅, 포장', rows: [], none: '아직 안 함' },
    ],
    // 6M 여섯 칸. 순서는 Agent가 살펴보는 순서(rca.js의 hypotheses)와 같다
    six: [
      { m: '자재', v: '주성분 로트 205', sub: '입도 D90 170, 평소 범위', result: 'R1', tone: 'cause', tab: 'material' },
      { m: '방법', v: '셋업 212분', sub: '시운전 8회, 평소 4회', result: 'R2', tone: 'cause', tab: 'method' },
      { m: '측정', v: '무게 편차 3.51%', sub: '정제 무게 111~114mg과 안 맞음', result: '보류', tone: 'hold' },
      { m: '설비', v: '셋업 중 정지 203분', sub: '본생산 정지 42분은 평소 수준', result: 'R2', tone: 'cause', tab: 'machine' },
      { m: '인력', v: '목요일 낮 12:01 시작', sub: '야간, 주말 작업 아님. 작업자 기록은 없음', result: '특이점 없음', tone: 'plain' },
      { m: '환경', v: '작업실 온습도 기록 없음', sub: '레크 자료에 없어 현장 기록으로 확인 필요', result: '확인 못 함', tone: 'none' },
    ],
    causes: [
      {
        id: 'R1',
        name: '주성분 로트 205',
        text: '로트 205를 쓴 Batch 850, 851의 셋업 폐기가 18,516정, 24,254정입니다. 평소 5,709정의 3.2배, 4.2배입니다.',
        limits: [
          '근거는 이 두 배치뿐',
          '입도(D90 170)는 평소 범위 안이라 근거가 아님',
          '같은 날 시작한 Batch 861(주성분 로트 209, 부형제 로트는 같음)은 타정 중이라 아직 견주지 못함',
          '주성분 로트와 부형제 로트 가운데 어느 쪽인지 아직 가르지 못함',
          'Batch 852와 861이 끝나면 비교를 갱신',
        ],
        note: '근거는 두 배치뿐, Batch 852와 861이 끝나면 갱신',
        bars: [
          { label: 'Batch 850', value: 18516 },
          { label: 'Batch 851', value: 24254, strong: true },
          { label: '평소', value: 5709, usual: true },
        ],
        unit: '정',
        actions: [
          { kind: '시정', text: 'Batch 850, 851 품질 영향 평가', owner: '품질관리팀' },
          { kind: '예방', text: '로트가 바뀌면 시작 설정값 재확인', owner: '생산기술팀', guess: true },
        ],
      },
      {
        id: 'R2',
        name: '셋업 장기화',
        text: '셋업 212분 중 203분이 정지였고, 정지 사유는 기록에 없습니다.',
        limits: ['R1과 같은 24,254정을 방법 쪽에서 본 것이라 둘을 더하지 않음'],
        note: '정지 사유는 기록에 없음. R1과 같은 폐기라 더하지 않음',
        bars: [
          { label: '이번', value: 212, strong: true },
          { label: '그중 정지', value: 203 },
          { label: '평소', value: 48, usual: true },
        ],
        unit: '분',
        actions: [
          { kind: '시정', text: '정지 203분의 사유 확인', owner: '생산기술팀' },
          { kind: '예방', text: '정지 사유 기록 기준 제정', owner: '설비팀' },
        ],
      },
    ],
    // 기록에 없는 양을 타정기 양품 계수(1,869천 정, 해상도 천 정)로 둘로 나눈다. 팀 분석 노트의 방식. 평소는 Code 13 120배치의 가운데 값
    open: {
      name: '원인 미확인',
      text: '기록에 없는 양 42,173정은 두 원인 후보로 설명되지 않습니다. 타정기 양품 계수로 둘로 나눠 어디서 빠졌는지 좁힙니다.',
      split: [
        { label: '찍히기 전', value: 26088, usual: 10303, note: '분말 잔량, 집진 쪽', out: true },
        { label: '찍힌 뒤', value: 16085, usual: 2626, note: '제진, 선별, 시료 쪽' },
      ],
      note: '기록에 없는 42,173정을 타정기 계수로 나눈 어림값',
      actions: [{ kind: '시정', text: '집진 무게와 분말 잔량 대조', owner: '생산기술팀' }],
    },
    // RCA가 끝난 뒤 카드 아래에 붙는 결과. 값은 레크 배치별 지표의 Code 13 배치다
    result: {
      cards: [
        { id: 'R1', stage: '원료', name: '주성분 로트 205', sub: 'Batch 850, 851이 쓴 로트', value: '205', unit: '로트' },
        { id: 'R2', stage: '타정', name: '셋업 장기화', sub: '평소 48분, 정지 203분', value: '212', unit: '분' },
        { id: '?', stage: '타정', name: '원인 미확인', sub: '속도 160 배치 가운데 값 24,088', value: '42,173', unit: '정', open: true },
      ],
      batches: [834, 835, 836, 837, 850, 851],
      trend: [
        { name: '셋업 시간', unit: '분', tags: ['R2'], values: [81, 59, 43, 55, 74, 212] },
        { name: '시운전 횟수', unit: '회', tags: ['R2'], values: [4, 6, 5, 3, 9, 8] },
        { name: '셋업 폐기', unit: '정', tags: ['R1', 'R2'], values: [5882, 5101, 7319, 1713, 18516, 24254] },
        { name: '정제 중량 편차', unit: '%', tags: ['보류'], values: [0.78, 2.01, 0.74, 1.48, 0.85, 3.51] },
        { name: '타정 속도', unit: '천 정/시간', tags: ['?'], values: [120, 120, 120, 120, 160, 160] },
        { name: '배출력', unit: '', tags: [], values: [168, 175, 161, 169, 288, 244] },
      ],
      // 유사 사례: 04:12에 이미 끝난 Code 13 배치만. 값은 레크 배치별 지표
      similar: {
        rows: [
          ['타정 수율', '%', 'y'],
          ['셋업 폐기', '정', 'waste'],
          ['셋업 시간', '분', 'setup'],
          ['시운전 횟수', '회', 'runs'],
          ['타정 속도', '천 정/시간', 'speed'],
          ['주성분 로트', '', 'lot'],
        ],
        now: { no: 851, y: 96.506, waste: 24254, setup: 212, runs: 8, speed: 160, lot: 205 },
        cases: [
          { no: 850, why: '같은 주성분 로트 205', when: '2021.01.20', y: 97.822, waste: 18516, setup: 74, runs: 9, speed: 160, lot: 205 },
          { no: 749, why: '셋업 폐기가 많았던 배치', when: '2020.09', y: 98.294, waste: 19157, setup: 148, runs: 15, speed: 120, lot: 188 },
        ],
      },
      // 설비는 그래프 대신 글로
      machine: ['타정기 2', '셋업 212분 가운데 203분 정지, 운전 9분', '시운전 8회, 평소 4회', '본생산 정지 42분, 평소 수준', '정지 사유는 기록에 없음'],
    },
  },
}

// 원인 후보와 원인 미확인에 달린 조치를 한 줄로 편다
export const capaList = (c) => [...c.causes.flatMap((k) => k.actions.map((a) => ({ ...a, cause: k.id }))), ...c.open.actions.map((a) => ({ ...a, cause: '?' }))]
