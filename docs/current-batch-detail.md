# #154 현재 공정 배치 상세 검증

- 이슈: #154 / Jira: SCRUM-162
- head: feat/SCRUM-162-current-batch-detail
- base: develop
- 통합한 origin/develop: 3657cc2fabe72633631c9f2e45b956b867f0864d
- 작업본: /Users/kyj/.codex/worktrees/scrum162-current-batch/FE

## 구현

현재 공정 선택 차단을 해제하고 Monitoring → BatchTimeline standalone → BatchCase 경로를 재사용한다. 서버/표시 상태가 있으면 이를 우선하고 mock은 기존 running 상태를 사용한다. 배치 번호나 수율로 현재 공정을 추정하지 않는다.

칭량·혼합은 서버 카드가 제공하는 상태를 유지하고 자료가 없으면 완료로 만들지 않는다. 타정·코팅·포장은 미확정 회색으로 표시한다. 수율 숫자·단위·비교 요소와 우측 전체 값은 감추고 수율 하한 기준을 막대 중앙에 표시한다. 실제 데이터와 계산은 변경하지 않는다. 서버 카드가 없는 기존 시연 배치는 카드 조회를 보내지 않는다. 정상·사건 배치는 기존 경로를 유지한다.

## 실행

기존 실행 서버는 유지했다. Node 22에서 다음과 같이 이 작업본에서 실행한다. 상대 /api/v1과 저장소의 localhost:8000 프록시를 사용하며 BE 설정은 바꾸지 않는다.

```sh
# mock
VITE_AUTH_MODE=mock VITE_REPORT_QUERY_MODE=mock VITE_NOTIFICATION_API=mock VITE_RCA_READ_API=mock VITE_RCA_REPORT_API=mock VITE_API_REAL= npm run dev -- --host 127.0.0.1 --port 5353 --strictPort

# 실제 API (all 대신 기존 지원 기능만 지정)
VITE_AUTH_MODE=real VITE_REPORT_QUERY_MODE=real VITE_NOTIFICATION_API=real VITE_RCA_READ_API=real VITE_RCA_REPORT_API=real VITE_API_REAL=incidentReport,capaReport,monitoring,yieldHistory,capaActions,capaAction,capaEffectiveness,completionReport npm run dev -- --host 127.0.0.1 --port 5354 --strictPort
```

## 2026-12-11 담당자 검증

- npm run lint 성공.
- npm test: 208파일 / 2,826테스트 성공.
- npm run build 성공. 기존 동적/정적 import 및 큰 번들 경고는 남아 있다.
- 브라우저 mock QA: 현재 Batch 852 → 정상 Batch 850 → 852, 우측 8개 값 공란, 수율 공란, 후속 공정 회색, Enter 선택, 접기/펼치기 확인.
- 브라우저 mock 공정: Batch 852 직접 진입, 실제 viewport 625px에서 문서 가로 넘침 없음, 새로고침 후 배치/공란 유지 확인. viewport 원복.
- 브라우저 API 공정·QA: 기존 시연용 현재 Batch 884에서 같은 공통 상세·공란 확인. API 공정 Batch 850의 98.400%, 하한 95.000, 차이 3.400%p, 95,000정, 설비·시각·원료 및 5개 완료 상태 유지 확인.
- 신규 업무 자료 생성·승인·분석 실행·DB 변경 없음. 스크린샷 촬영 없음.

## 한계와 사용자 확인

API의 현재 공정으로 브라우저 확인한 884는 기존 filler 시연 배치이며 실제 제조 배치 카드가 아니다. 실제 현재 제조 배치가 제공될 때 칭량·혼합의 서버 상태를 추가 확인해야 한다. 해당 상태 변환과 원본 보존은 자동 테스트로 확인했다.

API QA 새로고침 도중 로그인 화면으로 돌아가 실제 세션 재검증/새로고침 완료는 미확인이다. 원인을 확정하지 않았고 인증/공유 BE 설정을 변경하지 않았다. 기존 정상·일탈·종결 업무 전체의 브라우저 회귀도 이번 검증 범위에서 모두 수행한 것은 아니다.

사용자 확인: 해당 역할 로그인 후 아래 주소에서 현재 공정 → 접기 → 정상 850 → 접기 → 현재 공정 재선택, 새로고침 및 역할 전환을 확인한다.

- API QA: http://127.0.0.1:5354/#/qa/monitoring?code=13&batch=884
- API 공정: http://127.0.0.1:5354/#/monitoring?code=13&batch=884
- mock QA: http://127.0.0.1:5353/#/qa/monitoring?code=13&batch=852
- mock 공정: http://127.0.0.1:5353/#/monitoring?code=13&batch=852

## 칭량·혼합 표시 후속 보완

사용자 요청에 따라 기존 filler·demoCurrent·mock 현재 공정 시나리오는 칭량·혼합에 완료 체크와 완료 문구를 표시한다. 실제 서버 카드의 상태가 있으면 그 값을 우선하며, 실제 배치의 미제공 상태는 완료로 추정하지 않는다. API QA Batch 884 브라우저에서 앞 두 공정 완료와 후속 세 공정 회색·우측 공란 유지를 확인했다.

현재 공정 수율 막대는 중앙 하한 기준 왼쪽에 기존 danger-soft, 오른쪽에 기존 primary-tint를 사용한다. 결과 미확정 수율 점·숫자·비교 값은 계속 표시하지 않는다.

하한 표시 후속 요청: 현재 공정 막대 중앙 아래에도 확정된 하한값을 소수점 셋째 자리로 표시한다(예: 하한 95.000). 기존 배치/캠페인 하한을 사용하며 95를 고정하지 않는다. 하한 미제공 시 기존 수율 하한 문구를 유지한다. 수율 결과·우측 값은 공란을 유지한다.

미수행 공정 표시 후속 요청: 현재 공정의 타정·코팅·포장은 기존 yieldProcessSteps의 수행 전 변환과 기존 공정 띠 small 영역을 재사용해 회색 수행 전 문구를 표시한다. 별도 컴포넌트·CSS는 추가하지 않는다.

## 2026-12-11 16:02 API 재로그인 확인

API 공정 화면에서 타정·코팅·포장 수행 전 표시를 확인했다. 로그아웃 후 QA 계정으로 다시 로그인해 같은 884 상세에서도 세 문구와 체크 마크 없음, 칭량·혼합 완료 체크, 하한 95.000, 빨강/파랑 막대, 우측 공란을 브라우저로 확인했다. 884는 기존 FE 시연 배치이므로 실제 제조 배치의 선행 공정 상태 검증과는 구분한다. 앞서 세션 만료로 미확인한 수행 전 표시 검증은 완료했다.
