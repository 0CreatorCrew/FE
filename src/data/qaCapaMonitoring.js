import asset0 from '../assets/qa-capa-plot-0.svg'
import asset1 from '../assets/qa-capa-plot-1.svg'
import asset2 from '../assets/qa-capa-plot-2.svg'
import asset3 from '../assets/qa-capa-plot-3.svg'
import asset4 from '../assets/qa-capa-plot-4.svg'
import asset5 from '../assets/qa-capa-plot-5.svg'
import asset6 from '../assets/qa-capa-plot-6.svg'
import asset7 from '../assets/qa-capa-plot-7.svg'
import asset8 from '../assets/qa-capa-plot-8.svg'
import asset9 from '../assets/qa-capa-plot-9.svg'
import asset10 from '../assets/qa-capa-plot-10.svg'
import asset11 from '../assets/qa-capa-plot-11.svg'
import asset12 from '../assets/qa-capa-plot-12.svg'
import asset13 from '../assets/qa-capa-plot-13.svg'
import asset14 from '../assets/qa-capa-plot-14.svg'
import asset15 from '../assets/qa-capa-plot-15.svg'
import asset16 from '../assets/qa-capa-plot-16.svg'

// 좌표는 Figma 도형의 위치다. 확인되지 않은 과거 배치 수치로 환산하지 않는다.
export const plotSymbols = { dot: asset2, ring: asset3, current: asset4, comparisonDot: asset6, comparisonCurrent: asset5 }
export const monitoringCharts = [
  {
    name: '주 타정압(주압축력)',
    current: '16',
    unit: 'kN',
    tags: ['R1'],
    plot: { line: asset0, comparison: asset1, y: [15.91, 13.78, 18.03, 14.85, 15.91, 55.75], comparisonY: [15.91, 13.78, 18.03, 14.85, 15.91, 58.33] },
  },
  {
    name: '타정 속도',
    current: '120,000',
    unit: '정/시간',
    tags: [],
    plot: { line: asset7, comparison: asset8, y: [37.12, 33.94, 40.3, 37.12, 33.94, 34.54], comparisonY: [37.12, 33.94, 40.3, 37.12, 33.94, 37.12] },
  },
  {
    name: '과립 수분',
    current: '1.2',
    unit: '%',
    tags: ['R2'],
    plot: { line: asset9, comparison: asset10, y: [15.91, 14.85, 16.97, 15.38, 15.91, 55.75], comparisonY: [15.91, 14.85, 16.97, 15.38, 15.91, 58.33] },
  },
  {
    name: '공급 속도',
    current: '30',
    unit: 'rpm',
    tags: [],
    plot: { line: asset11, comparison: asset12, y: [37.12, 35, 38.18, 37.12, 36.06, 34.54], comparisonY: [37.12, 35, 38.18, 37.12, 36.06, 37.12] },
  },
  {
    name: '정제 중량 편차',
    current: '0.98',
    unit: '%',
    tags: [],
    plot: { line: asset13, comparison: asset14, y: [42.42, 39.24, 37.12, 41.36, 40.3, 36.66], comparisonY: [42.42, 39.24, 37.12, 41.36, 40.3, 39.24] },
  },
  {
    name: '정제 경도',
    current: '70',
    unit: 'N',
    tags: ['R1', 'R2'],
    plot: { line: asset15, comparison: asset16, y: [15.91, 13.79, 18.03, 15.91, 15.91, 55.75], comparisonY: [15.91, 13.79, 18.03, 15.91, 15.91, 58.33] },
  },
]
