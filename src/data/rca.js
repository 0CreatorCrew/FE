// RCA 분석 화면의 데이터 (Batch 851).
// 실측: 레크 공개 자료(수율, 손실, 셋업, 시운전, 원료 시험 값). 순위 상관은 Code 13 131배치로 계산한 값.
// 팀 이야기: 근본원인 1번은 주성분 로트 205, 2번은 셋업 장기화.
// 만든 값: 추천 조치의 문장과 담당(CAPA Agent 출력이 나오면 바꿀 것), 작업자 번호.

export const rca = {
  851: {
    batch: 851,
    code: 13,
    compare: '비교 130배치',
    // Agent가 6M 관점에서 살펴보는 항목. result는 검정이 끝난 뒤에만 화면에 나온다. 순서와 내용은 배치 카드의 6M 여섯 칸(batchCase.js의 six)과 같다.
    hypotheses: [
      { m: '자재', name: '주성분 로트', value: '로트 205, D90 170', result: 'R1' },
      { m: '방법', name: '셋업 시간', value: '212분, 평소 48분', result: 'R2' },
      { m: '측정', name: '무게 편차', value: '3.51%, 평소 0.97%', hold: true },
      { m: '설비', name: '셋업 중 정지', value: '203분, 본생산 정지 42분은 평소 수준', result: 'R2' },
      { m: '인력', name: '타정 시작 시각', value: '목요일 낮 12:01' },
      { m: '환경', name: '작업실 온습도', value: '기록 없음', none: true },
    ],
    observed: {
      yield: '96.5%',
      y: 96.506,
      lim: 97.684,
      avg: 98.956,
      limit: '하한 97.7',
      usual: '평소 99.0%, 130배치',
      loss: 67085,
      good: 1852915,
      parts: [
        { label: '셋업 폐기', value: 24254, kind: 'solid' },
        { label: '본생산', value: 658, kind: 'mid' },
        { label: '어디서 없어졌는지 모름', value: 42173, kind: 'empty' },
      ],
    },
    causes: [
      {
        id: 'R1',
        m: '자재',
        short: '주성분 로트 205',
        metric: '셋업 폐기',
        title: '주성분 로트 205를 쓴 두 배치에서 셋업 폐기가 늘었다',
        now: { label: '24,254정', value: 24254, name: '이번' },
        usual: { label: '5,709정', value: 5709, name: '평소' },
        // 이 원인을 남긴 검정. 값은 레크 자료에서 나온 것
        methods: [
          {
            type: 'range',
            name: '평소 범위 비교',
            verdict: '범위 밖',
            bad: true,
            unit: '정',
            label: '셋업 폐기',
            lo: 2519,
            hi: 13644,
            med: 5709,
            now: 24254,
            n: 130,
          },
          {
            type: 'groups',
            name: '같은 연속 생산 안 비교',
            verdict: '로트에 따라 갈림',
            bad: true,
            unit: '정',
            label: '셋업 폐기',
            groups: [
              {
                name: '로트 205',
                strong: true,
                values: [
                  [850, 18516],
                  [851, 24254],
                ],
              },
            ],
          },
        ],
        reason: '로트 205를 쓴 850, 851의 셋업 폐기가 평소 5,709정의 3.2배, 4.2배입니다. 로트 208을 쓰는 852는 타정 중이라 아직 견주지 못했습니다',
        basis: '원료 시험 기록, 연속 생산 Batch 850~855',
        evidence: [
          { m: '자재', tab: 'material', n: '주성분 로트', k: '205', text: '주성분 로트 205, 850, 851에만 쓰임', used: true },
          { m: '방법', tab: 'method', n: '셋업 시간', k: '212분', text: '셋업 212분, 평소 48분' },
          { m: '측정', tab: 'measure', n: '무게 편차', k: '3.51%', text: '정제 무게 편차 3.51%, 평소 0.97%' },
          { m: '설비', tab: 'machine', n: '본생산 정지', k: '42분', text: '본생산 정지 42분, 평소 32분' },
          { m: '인력', tab: 'man', n: '착수', k: '낮, 평일', text: '야간 착수 아님, 주말 아님' },
          { m: '환경', tab: 'environment', n: '작업실', k: '점검', text: '작업실 점검' },
        ],
        whys: [
          {
            q: '왜 타정 수율이 96.506%인가',
            a: '로트 205를 쓴 850, 851이 낮음',
            k: '850, 851이 낮음',
            confirmed: true,
            detail:
              '같은 연속 생산(Batch 850~855)에서 끝난 배치는 850과 851 둘이고, 둘 다 주성분 로트 205를 썼습니다. 850은 97.822, 851은 96.506입니다. 852는 타정 중입니다.',
            tab: 'material',
            rows: [
              ['850, 로트 205', '97.822'],
              ['851, 로트 205', '96.506'],
              ['852, 로트 208', '타정 중'],
            ],
          },
          {
            q: '왜 로트 205에서 낮았나',
            a: '셋업 폐기가 많음',
            k: '셋업 폐기 많음',
            confirmed: true,
            open: true,
            detail: '로트 205를 쓴 두 배치는 셋업에서 버린 양이 평소보다 많았습니다. 로트 208 배치는 아직 끝나지 않았습니다.',
            tab: 'material',
            chart: {
              title: '셋업 폐기 (정)',
              bars: [
                { label: '850, 로트 205', value: 18516, text: '18,516', strong: true },
                { label: '851, 로트 205', value: 24254, text: '24,254', strong: true },
                { label: '평소', value: 5709, text: '5,709', strong: false },
              ],
            },
          },
          {
            q: '왜 셋업 폐기가 늘었나',
            a: '시운전 8회 (평소 4회)',
            k: '시운전 8회',
            confirmed: true,
            detail: '시운전을 8회 했습니다. 앞 배치 850은 9회였습니다.',
            tab: 'method',
            chart: {
              title: '시운전 횟수',
              bars: [
                { label: 'Batch 851', value: 8, text: '8회' },
                { label: 'Batch 850', value: 9, text: '9회' },
                { label: '평소', value: 4, text: '4회' },
              ],
            },
          },
          {
            q: '왜 시운전이 늘었나',
            a: '추정',
            k: '시작 설정값 안 맞음',
            confirmed: false,
            detail: '타정을 시작할 때의 설정값이 이 로트에 맞지 않았던 것으로 보입니다. 자료로 확인되지 않아 추정입니다.',
            tab: 'method',
          },
          {
            q: '왜 맞는 값이 없었나',
            a: '추정',
            k: '로트별 기준 없음',
            confirmed: false,
            detail: '원료 로트별로 시작 설정값을 정하는 기준이 없는 것으로 보입니다. 자료에 없어 추정입니다.',
            tab: 'method',
          },
        ],
        actions: [
          {
            kind: '시정',
            text: '로트 205를 쓴 850, 851의 품질 영향 평가',
            basis: 'Why 1, 로트 205를 쓴 두 배치만 수율이 낮음',
            owner: '품질관리팀',
            note: '평가가 끝날 때까지 두 배치는 출하를 보류합니다.',
          },
          {
            kind: '예방',
            text: '원료 로트가 바뀌면 타정 시작 설정값 재확인',
            basis: 'Why 5, 로트별 시작 설정값 기준이 없는 것으로 보임 (추정)',
            owner: '생산기술팀',
            note: '기준이 이미 있는지는 품질 검토에서 확인한 뒤 확정합니다.',
          },
        ],
        similar: {
          basis: '같은 부형제를 쓴 배치',
          column: '셋업 폐기',
          rows: [{ batch: 850, value: '18,516정', yield: '97.8%' }],
        },
      },
      {
        id: 'R2',
        m: '방법',
        short: '셋업 장기화',
        metric: '셋업 시간',
        title: '셋업이 212분으로 길어졌고 그중 203분이 정지였다',
        now: { label: '212분', value: 212, name: '이번' },
        usual: { label: '48분', value: 48, name: '평소' },
        methods: [
          { type: 'range', name: '평소 범위 비교', verdict: '범위 밖', bad: true, unit: '분', label: '셋업 시간', lo: 32, hi: 146, med: 48, now: 212, n: 130 },
          { type: 'corr', name: '스피어만 순위 상관', verdict: '유의', bad: true, label: '셋업 시간과 수율', rho: -0.21, p: '0.034', n: 130 },
        ],
        reason: '셋업이 긴 배치일수록 수율이 낮았습니다',
        basis: '타정기 운전 기록, Code 13 다른 130배치',
        evidence: [
          { m: '방법', tab: 'method', n: '셋업 시간', k: '212분', text: '셋업 212분, 평소 48분', used: true },
          { m: '설비', tab: 'machine', n: '셋업 중 정지', k: '203분', text: '셋업 중 정지 203분', used: true },
          { m: '측정', tab: 'measure', n: '무게 편차', k: '3.51%', text: '정제 무게 편차 3.51%, 평소 0.97%' },
          { m: '자재', tab: 'material', n: '주성분 로트', k: '205', text: '주성분 로트 205, 850, 851에만 쓰임' },
          { m: '인력', tab: 'man', n: '착수', k: '낮, 평일', text: '야간 착수 아님, 주말 아님' },
          { m: '환경', tab: 'environment', n: '작업실', k: '점검', text: '작업실 점검' },
        ],
        whys: [
          {
            q: '왜 타정 수율이 96.506%인가',
            a: '셋업에서 24,254정 폐기',
            k: '24,254정 폐기',
            confirmed: true,
            detail: '셋업에서 24,254정을 폐기했습니다.',
            tab: 'method',
            chart: {
              title: '셋업 폐기 (정)',
              bars: [
                { label: 'Batch 851', value: 24254, text: '24,254' },
                { label: '평소', value: 5709, text: '5,709' },
              ],
            },
          },
          {
            q: '왜 셋업 폐기가 많았나',
            a: '셋업 212분 (평소 48분)',
            k: '셋업 212분',
            confirmed: true,
            open: true,
            detail: '셋업이 212분 걸렸습니다. 평소 범위는 32분에서 146분입니다.',
            tab: 'method',
            chart: {
              title: '셋업 시간',
              bars: [
                { label: 'Batch 851', value: 212, text: '212분' },
                { label: '평소', value: 48, text: '48분' },
                { label: '평소 범위 위쪽', value: 146, text: '146분' },
              ],
            },
          },
          {
            q: '왜 셋업이 길어졌나',
            a: '203분 정지',
            k: '203분 정지',
            confirmed: true,
            detail: '212분 중 203분은 멈춰 있었습니다. 운전한 시간은 9분입니다.',
            tab: 'machine',
            rows: [
              ['셋업 전체', '212분'],
              ['멈춤', '203분'],
              ['운전', '9분'],
            ],
          },
          {
            q: '왜 멈췄나',
            a: '확인 필요',
            k: '정지 사유 기록 없음',
            confirmed: false,
            detail: '기록에 정지 사유가 없습니다. 현장 확인이 필요합니다.',
            tab: 'machine',
          },
        ],
        actions: [
          {
            kind: '시정',
            text: '셋업 중 정지 203분의 사유 확인',
            basis: 'Why 4, 기록에 정지 사유 없음',
            owner: '생산기술팀',
            note: '사유가 확인되면 원인 문장을 고칩니다.',
          },
          { kind: '예방', text: '셋업 중 정지 사유 기록 기준 제정', basis: 'Why 4, 정지 사유를 남기는 기준이 없음', owner: '설비팀', note: '' },
        ],
        similar: {
          basis: 'Code 13에서 셋업 폐기가 많았던 배치',
          column: '셋업 폐기',
          rows: [
            { batch: 749, value: '19,157정', yield: '98.3%' },
            { batch: 850, value: '18,516정', yield: '97.8%' },
          ],
        },
      },
    ],
  },
}
