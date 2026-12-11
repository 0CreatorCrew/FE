# SCRUM-147 현재 공정 표시와 실제 기록 전환

대상 이슈: #129. 공정 엔지니어 실시간 차트에만 적용한다.

## 실행 설정

```sh
VITE_AUTH_MODE=real VITE_NOTIFICATION_API=real VITE_API_REAL=monitoring,yieldHistory \
VITE_DEMO_CURRENT_BATCH=true VITE_DEMO_CURRENT_PRODUCT=13 \
VITE_DEMO_CURRENT_CAMPAIGN=920013 VITE_DEMO_CURRENT_BATCH_NO=851 \
npm run dev -- --port 5314 --strictPort
```

기본 enabled는 false다. 정확히 `true`일 때만 켜진다. 제품·캠페인·배치 기본값은 각각 13·920013·851이며 모두 환경변수로 변경할 수 있다. `.env.local`에도 같은 값을 지정할 수 있다. Vite 환경변수이므로 변경 후 개발 서버 재시작 또는 재빌드가 필요하다. `VITE_DEMO_CURRENT_BATCH=false`로 끄면 서버 표시로 돌아간다. 전체 화면 mock 전환은 하지 않는다.

## 판정과 데이터 경계

- 성공한 기존 active GET 결과에서 대상 제품·운영 중 캠페인이 확인된 경우에만 표시 사본을 만든다. 다른 캠페인·제품·과거 이력·QA·filler에는 적용하지 않는다.
- 대상이 없으면 그 캠페인의 차트에 대상 번호 한 자리만 보완한다. 서버 예정 배치 또는 전달된 자리와 같은 번호가 있으면 교체한다. 12개 자리 생성은 #113 책임이며 중복 구현하지 않는다.
- 제조지시 `orderId` 존재는 실제 기록의 근거가 아니다. 서버 `예정`이며 시작·종료·수율·사건이 없을 때 보완한다. 알 수 없는 서버 상태는 보수적으로 보존한다.
- `start`/`end`(API work_start/work_end), null이 아닌 수율(0 포함), incidentId, 서버 현재 공정·정상·조치 필요·종결 중 하나라도 있으면 원본을 우선한다. BE campaign_service.batch_state의 사건 → 수율 → work_start 판정과 맞춘다. process_name과 order_id는 예정 제조지시에도 있으므로 실제 작업 근거로 쓰지 않는다.
- 표시 사본은 `demoCurrent`, `displayState`, `state=running`, `yield=null`을 가진다. 원본 객체·serverState·시각·사건·진행률을 생성하거나 수정하지 않는다. 기존 running 원·문구·CSS를 그대로 사용한다.
- `sourceRun`으로 원본 집계를 유지한다. 원본 runs/batchesOf는 카드·선택·과거 이력에 유지한다. 시연 원의 클릭/키보드는 무시하고 aria-disabled를 지정한다. 예정 배치 URL 선택에도 cardSelection을 차단한다. 실제 기록 전환 후에는 원래 같은 batch.no의 선택·카드 경로를 사용한다.
- useYieldDashboard/useYieldLoad/createYieldRequest의 기존 재조회·요청 취소·계정 세대 검증을 유지한다. 새 SSE·폴링·알림 해석·851 이후 자동 이동은 없다. 시연 전환을 별도 저장하지 않아 늦은 표시 상태나 계정 간 캐시가 남지 않는다.
- 재시연은 운영자가 별도로 실제 기록을 제거한 뒤 성공한 GET에서 다시 예정 또는 부재가 확인될 때만 적용된다. FE가 삭제 API를 부르지 않는다. 실제 기록이 남아 있으면 on으로도 덮지 않는다.

## E와의 소비 계약

G 시작점과 origin/develop은 모두 4468c7e2e0171f48c386815bb0ac7e306e22e188이다. E 원격 HEAD는 68a4528cbd7c299f0a64975cdd8c0961ce50de38, 공통 조상은 614de5a0834d4e43efa13684f74e7a7337bd1391이다. E의 고유 변경은 yieldCampaignDisplay와 차트 자리 소비·표시이며 G는 이를 merge/cherry-pick하거나 미커밋 변경을 복사하지 않았다. #118 filler는 시작점에 포함돼 있다.

겹칠 수 있는 파일은 Monitoring.vue다. E를 후속 통합할 때 원본 run을 유지하고 `demoCurrentBatchDisplay(run, code, config, yieldCampaignDisplay(run, confirmedStart).slots)` 순서로 표시 자리를 전달한다. 반환값의 batches가 G 현재 공정 자리이며 sourceRun은 집계용 원본이다. G 표시 사본을 다시 placeholder로 정규화하면 안 된다. E 모델의 placeholder 플래그는 시연 자리에서 false로 교체한다. 실제 전환 후에는 E의 기존 slots를 차트에 그대로 사용한다. E의 전체 미수신·계획 범위 계약과 QA 변경은 E 책임이며 통합 결과는 별도 검증해야 한다.

## 검증

Node 22.16.0 / lockfile npm ci(162 packages), 의존성·lockfile 변경 없음.

- 관련 순수 함수·요청 경계 테스트: 21 passed. 설정 on/off·대상 변경·851 부재/예정·0 수율·시작/종료·진행·정상/조치 필요/종결·사건·E 자리 재사용·원본 집계·filler 보존·재시연·API 실패·계정 세대·늦은 응답.
- lint: 오류/경고 0. 전체 테스트 201 files / 2706 tests passed. build 성공(기존 api.js 정적/동적 import 및 500kB chunk 경고).
- 실제 로컬 BE: 기존 BE-auth-local, 127.0.0.1:8000, health app/database ok. DB 연결 대상·실행 코드·데이터 변경 없음. 로그인 204, users/me 200 공정 역할, campaigns/active 200: Code 13 캠페인 920013에 850 정상 98.400만 반환.
- G 5314 실제 브라우저: 로그인·새로고침·851 부재에서 노란 현재 공정/비활성 원·880~887 유지 확인. 처음 mock 알림이 나온 뒤 실행 환경을 VITE_NOTIFICATION_API=real로 정정하고 재확인했다.
- G 5315 격리 응답 브라우저: BE에 전달하지 않는 임시 Vite middleware. 예정 12자리, 부재, 현재 공정, 정상 98.300, 조치 필요/종결 94.002, 500 오류와 재시도, 401 로그인 이동, 사용자 ID 교체와 새로고침 확인. 예정/정상/일탈/종결/부재의 851 x 좌표 114 유지. 5316 off에서는 흰 예정 원과 현재 공정 문구 없음 확인. 시연 예정 URL `?code=13&batch=851`에서도 카드 GET 없음. 격리 로그에 인증 POST 시도(임시 서버가 405로 거부)가 있으며 batch/card GET·보고서·업무 쓰기 요청은 없다.
- 늦은 응답 경합은 자동 테스트에서 검증했으며 브라우저 네트워크 지연으로 재현하지 않았다. 실제 DB에는 851 기록이 없어 실제 적재 후 전환·실제 업무 흐름은 미검증이다. 새 BE PR #65 DB의 예정 12자리는 격리 응답으로 검증했고 실제 로컬 DB는 업데이트하지 않았다. QA 화면 확장·실제 승인/분석·데모 적재/삭제·스크린샷은 수행하지 않았다.

임시 격리 서버 설정/응답/요청 로그는 /private/tmp/g129-*이며 저장소 커밋에 포함하지 않는다. G 확인 주소는 http://127.0.0.1:5314/#/monitoring?code=13 이다.
