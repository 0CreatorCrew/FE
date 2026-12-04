// 자료 보기 화면(6M 탭 여섯)의 데이터 (Batch 851).
// source: 'actual' 레크 실측 / 'mock' 레크에 없어 만든 값(저울과 설비 번호, 교정과 세척 날짜).
// 레크에 없고 6M 칸이 "기록 없음"이라고 한 것(작업자, 작업실 온습도)은 만들지 않고 unconfirmed로 둔다.
// 화면에는 출처 딱지를 붙이지 않는다. 팀 ERD의 evidence_ref.value_source 칸에 들어갈 값이다.

export const sources = {
  851: {
    batch: 851,
    code: 13,
    tabs: [
      {
        id: 'material',
        name: '자재',
        usedBy: ['R1'],
        chart: {
          type: 'batches',
          title: '주성분 로트 205를 쓴 두 배치의 셋업 폐기',
          unit: '셋업 폐기 (정)',
          bars: [
            { batch: 850, value: 18516, group: '로트 205' },
            { batch: 851, value: 24254, group: '로트 205', now: true },
            // 852~855(로트 208)는 04:12에 끝나지 않아 값을 싣지 않는다
          ],
        },
        table: {
          head: ['항목', '로트 205', '로트 208'],
          rows: [
            { used: 'R1', cells: ['입도 D90', '170 ㎛', '144'], source: 'actual' },
            { cells: ['입도 D50', '48 ㎛', '39'], source: 'actual' },
            { cells: ['수분', '1.8%', '1.3%'], source: 'actual' },
            { cells: ['함량', '94.1%', '94.5%'], source: 'actual' },
            { cells: ['불순물', '0.28%', '0.29%'], source: 'actual' },
          ],
        },
        extra: {
          title: '부형제 로트, 850~855 모두 같음',
          rows: [
            { k: '전분', v: '로트 15, 수분 1.787% (9개 로트 중 가장 낮음)', source: 'actual' },
            { k: 'SMCC', v: '로트 16, 겉보기 밀도 0.32', source: 'actual' },
            { k: '유당', v: '로트 19', source: 'actual' },
          ],
        },
      },
      {
        id: 'method',
        name: '방법',
        usedBy: ['R2'],
        chart: {
          type: 'compare',
          title: '제조 기록, 셋업 시간',
          bars: [
            { label: '이번', value: 212, text: '212분', strong: true },
            { label: '평소', value: 48, text: '48분' },
          ],
        },
        table: {
          head: ['항목', '이번', '평소'],
          rows: [
            { used: 'R2', cells: ['셋업', '212분', '48분'], source: 'actual' },
            { used: 'R2', cells: ['셋업 중 폐기', '24,254정', '5,709정'], source: 'actual' },
            { used: 'R1', cells: ['시운전', '8회', '4회'], source: 'actual' },
            { cells: ['타정 속도 (천 정/시간)', '160', '120'], source: 'actual' },
            { cells: ['앞 배치', 'Batch 850', 'Code 13'], source: 'actual' },
            { cells: ['연속 생산', '164의 둘째 배치', ''], source: 'actual' },
          ],
        },
        extra: {
          title: '제조지시 및 기록서, 타정',
          rows: [
            { k: '원료 로트가 바뀔 때의 셋업 조건', unconfirmed: true },
            { k: '셋업 완료 판정 기준', unconfirmed: true },
          ],
        },
      },
      {
        id: 'measure',
        name: '측정',
        usedBy: [],
        chart: {
          type: 'ranges',
          title: '공정 중 검사, 최소부터 최대까지',
          rows: [
            { label: '무게', unit: 'mg', lo: 104, hi: 122, now: [111, 114], usual: [111, 115] },
            { label: '경도', unit: 'N', lo: 0, hi: 100, now: [36, 59], usual: [37, 65] },
          ],
        },
        table: {
          head: ['항목', '이번', '평소'],
          rows: [
            { cells: ['무게', '111~114 mg', '111~115'], source: 'actual' },
            { cells: ['무게 편차', '3.51%', '0.97%'], source: 'actual' },
            { cells: ['두께', '3.2~3.4 mm', '3.2~3.3'], source: 'actual' },
            { cells: ['경도', '36~59 N', '37~65'], source: 'actual' },
            { cells: ['경도 평균', '47 N', '49'], source: 'actual' },
          ],
        },
        extra: {
          title: '검사 기록',
          rows: [
            { k: '저울', v: 'BL-07', source: 'mock' },
            { k: '저울 교정 유효기한', v: '2021년 6월', source: 'mock' },
            { k: '무게 편차 값의 원기록', unconfirmed: true },
          ],
        },
      },
      {
        id: 'machine',
        name: '설비',
        usedBy: ['R2'],
        chart: {
          type: 'segments',
          title: '타정기 운전 기록, 멈춤과 운전',
          rows: [
            { label: '셋업', total: 212, stop: 203, run: 9 },
            { label: '본생산', total: 744, stop: 42, run: 702 },
          ],
        },
        table: {
          head: ['항목', '이번', '평소'],
          rows: [
            { used: 'R2', cells: ['셋업 중 멈춤', '203분', ''], source: 'actual' },
            { cells: ['본생산 중 멈춤', '42분', '32분'], source: 'actual' },
            { cells: ['본생산 중 폐기', '658정', ''], source: 'actual' },
            { cells: ['본압 평균', '5.26 kN', '5.11'], source: 'actual' },
            { cells: ['충전 깊이 흔들림', '0.061 mm', '0.057'], source: 'actual' },
            { cells: ['배출력 최댓값', '287 N', '232'], source: 'actual' },
          ],
        },
        extra: {
          title: '설비',
          rows: [
            { k: '타정기', v: 'TP-02', source: 'mock' },
            { k: '작업실', v: '타정 2실', source: 'mock' },
            { k: '교정 유효기한', v: '2021년 3월', source: 'mock' },
            { k: '마지막 세척', v: '2021년 1월 20일', source: 'mock' },
          ],
        },
      },
      {
        id: 'man',
        name: '인력',
        usedBy: [],
        chart: {
          type: 'compare',
          title: '작업 기록, 시운전 횟수',
          bars: [
            { label: '이번', value: 8, text: '8회', strong: true },
            { label: '평소', value: 4, text: '4회' },
          ],
        },
        table: {
          head: ['항목', '이번', '앞 배치 850'],
          rows: [
            { cells: ['셋업 착수', '1월 21일 12:01', '1월 20일 22:35'], source: 'actual' },
            { cells: ['시운전', '8회', '9회'], source: 'actual' },
            { cells: ['셋업', '212분', '74분'], source: 'actual' },
          ],
        },
        extra: {
          title: '작업 기록',
          rows: [
            { k: '작업자', unconfirmed: true },
            { k: '확인자', unconfirmed: true },
            { k: '타정기 셋업 교육 이수', unconfirmed: true },
          ],
        },
      },
      {
        id: 'environment',
        name: '환경',
        usedBy: [],
        // 작업실 온습도와 차압은 레크 자료에 없다. 그래프 없이 확인할 것으로만 둔다
        table: {
          head: ['항목', '이번', '평소'],
          rows: [{ cells: ['제조 시기', '2021년 1월', ''], source: 'actual' }],
        },
        extra: {
          title: '작업실 점검 기록',
          rows: [
            { k: '온도', unconfirmed: true },
            { k: '습도', unconfirmed: true },
            { k: '차압', unconfirmed: true },
          ],
        },
      },
    ],
  },
}
