# SCRUM-147 현재 공정 표시와 실제 기록 전환

대상 이슈: #129 / SCRUM-147. 최신 요구사항에 따라 공정·QA 두 실시간 차트에 동일하게 적용한다. QA readOnly와 편집·승인·분석 권한은 그대로 유지한다.

## 실행 설정

```sh
VITE_AUTH_MODE=real VITE_NOTIFICATION_API=real VITE_API_REAL=monitoring,yieldHistory \
VITE_DEMO_CURRENT_BATCH=true VITE_DEMO_CURRENT_PRODUCT=13 \
VITE_DEMO_CURRENT_CAMPAIGN=920013 VITE_DEMO_CURRENT_BATCH_NO=851 \
npm run dev -- --port 5314 --strictPort
```

기본 enabled는 true다. 미설정·빈 값(공백 포함)·`true`이면 켜지고, 명시적 `false`는 꺼진다. 잘못된 다른 값은 보수적으로 off로 처리한다. 제품·캠페인·배치 기본값은 각각 13·920013·851이며 모두 환경변수로 변경할 수 있다. `.env.local`에도 같은 값을 지정할 수 있다. Vite 환경변수이므로 변경 후 개발 서버 재시작 또는 재빌드가 필요하다. `VITE_DEMO_CURRENT_BATCH=false`로 끄면 서버 표시로 돌아간다. 전체 화면 mock 전환은 하지 않는다.

## 판정과 데이터 경계

- 성공한 기존 active GET 결과에서 대상 제품·운영 중 캠페인이 확인된 경우에만 표시 사본을 만든다. 다른 캠페인·제품·과거 이력·filler에는 적용하지 않는다. 공정·QA 모두 같은 liveDisplayRuns와 demoCurrentBatchDisplay 및 yieldCampaignDisplay 자리 모델을 사용한다.
- 대상이 없으면 그 캠페인의 차트에 대상 번호 한 자리만 보완한다. 서버 예정 배치 또는 전달된 자리와 같은 번호가 있으면 교체한다. 12개 자리 생성은 #113 책임이며 중복 구현하지 않는다.
- 제조지시 `orderId` 존재는 실제 기록의 근거가 아니다. 서버 `예정`이며 시작·종료·수율·사건이 없을 때 보완한다. 알 수 없는 서버 상태는 보수적으로 보존한다.
- `start`/`end`(API work_start/work_end), null이 아닌 수율(0 포함), incidentId, 서버 현재 공정·정상·조치 필요·종결 중 하나라도 있으면 원본을 우선한다. BE campaign_service.batch_state의 사건 → 수율 → work_start 판정과 맞춘다. process_name과 order_id는 예정 제조지시에도 있으므로 실제 작업 근거로 쓰지 않는다.
- 표시 사본은 `demoCurrent`, `displayState`, `state=running`, `yield=null`을 가진다. 원본 객체·serverState·시각·사건·진행률을 생성하거나 수정하지 않는다. 기존 running 원·문구·CSS를 그대로 사용한다.
- `sourceRun`으로 원본 집계를 유지한다. 원본 runs/batchesOf는 카드·선택·과거 이력에 유지한다. 시연 원의 클릭/키보드는 무시하고 aria-disabled를 지정한다. 예정 배치 URL 선택에도 cardSelection을 차단한다. 실제 기록 전환 후에는 원래 같은 batch.no의 선택·카드 경로를 사용한다.
- useYieldDashboard/useYieldLoad/createYieldRequest의 기존 재조회·요청 취소·계정 세대 검증을 유지한다. 새 SSE·폴링·알림 해석·851 이후 자동 이동은 없다. 시연 전환을 별도 저장하지 않아 늦은 표시 상태나 계정 간 캐시가 남지 않는다.
- 재시연은 운영자가 별도로 실제 기록을 제거한 뒤 성공한 GET에서 다시 예정 또는 부재가 확인될 때만 적용된다. FE가 삭제 API를 부르지 않는다. 실제 기록이 남아 있으면 on으로도 덮지 않는다.

## 통합과 배치 자리 모델

후속 작업은 기존 G 브랜치 `feat/SCRUM-147-demo-current-batch-transition`에서 최신 develop을 fetch·merge했다. 기존 HEAD 5e2916c에서 57f22480c9a83f7bde08e859ccdf4e184fdfaa2b로 충돌 없이 fast-forward됐으며 E의 #113 12자리 모델과 G 기존 구현을 모두 보존했다.

Monitoring.vue는 원본 run과 `yieldCampaignDisplay(run).slots`를 demoCurrentBatchDisplay에 전달한다. sourceRun으로 원본 집계·선택·권한을 유지하고 표시 사본만 차트에 전달한다. 같은 번호의 예정 자리/placeholder를 교체해 851을 중복 생성하지 않는다. QA는 기존 read-only prop을 계속 전달하며 표시 적용 조건에서만 역할 제한을 제거했다. 실제 시작·종료·사건 근거가 있는 예정 응답은 공통 자리 모델에서도 미수신으로 지우지 않는다.

## 전체 빌드·배포 경로

저장소의 숨김 파일 포함 Dockerfile/compose/workflow/빌드 스크립트/환경 예제/문서를 검색했다. 이미지 빌드 경로는 루트 Dockerfile 한 개와 `.github/workflows/deploy.yml` 한 개다. 별도 compose 또는 다른 이미지 빌드 정의는 없다. CI의 npm build와 로컬 npm dev/build는 JS 설정의 동일한 기본값을 사용한다.

실제 main의 Deploy workflow 소스와 성공 이력(Deploy #8, run 48691672143, main 173cd7a)을 대조했다. 후속 수정은 이 workflow의 기존 VITE_API_REAL 인자를 보존하면서 아래 네 repository vars를 build-arg로 전달한다. 기존 API·알림·RCA·채팅 real 기본값, 이미지 태그 재사용·push·배포 단계는 바꾸지 않았다.

| 설정 | 미설정/빈 값 기본값 |
|---|---|
| VITE_DEMO_CURRENT_BATCH | true |
| VITE_DEMO_CURRENT_PRODUCT | 13 |
| VITE_DEMO_CURRENT_CAMPAIGN | 920013 |
| VITE_DEMO_CURRENT_BATCH_NO | 851 |

Dockerfile은 build stage에서 네 ARG와 ENV를 선언하고 `${VAR:-기본값}`으로 빈 인자를 처리한다. workflow는 `${{ vars.VAR || '기본값' }}`으로 미설정/빈 repository variable을 처리한다. 문자열 false는 보존된다. `.env.example`에도 동일 설정을 제공한다. `.dockerignore`가 .env 파일을 제외하므로 로컬 설정이 이미지로 유입되지 않는다. k8s/frontend.yaml은 이미 만든 정적 이미지를 실행하며 변경할 필요가 없다.

```sh
# 배포와 같은 플랫폼. 인자 생략 시 on
 docker build --platform linux/amd64 -t fe-demo-on .
# 명시적 off
 docker build --platform linux/amd64 --build-arg VITE_DEMO_CURRENT_BATCH=false -t fe-demo-off .
```

네 값은 Vite 빌드 시 결과물에 들어간다. Kubernetes 런타임 ENV 변경만으로는 적용되지 않는다. 설정 변경 시 새 커밋/새 이미지 태그로 다시 빌드해야 하며 기존 workflow는 동일 SHA 이미지가 있으면 재사용한다. 이번 작업에서는 이미지 registry push·배포·PR 생성·병합을 실행하지 않았다.

## 후속 검증

- 관련 테스트 3파일 / 70개 통과. 설정 미설정·빈 값·true·false, 대상 기본값, 실제 근거 우선, E 12자리·집계·filler 보존 포함.
- lint 오류·경고 0. 전체 테스트 202파일 / 2,737개 통과. 로컬 `.env.local`의 전체 real 설정이 기본 mock 회귀에 유입된 첫 실행은 65개 실패했으며, CI와 같은 기본 테스트 모드로 해당 환경변수만 비워 재실행해 통과했다. 실행 중 G 서버의 실제 모드는 유지했다.
- 공정·QA 각각 격리 브라우저에서 851 부재·예정은 노란 원/현재 공정/비활성, 실제 진행은 서버 현재 공정, 실제 정상 수율 98.300·사건·종결은 서버 표시 우선 확인. 모든 전환의 851 x=117.75, 원본·12자리 유지. QA용 스타일/표시 로직 복제 없음.
- 배포와 같은 linux/amd64 Dockerfile로 인자 생략·빈 인자·false 이미지를 빌드했다. 이미지에서 추출한 정적 결과물의 실제 compiled config를 실행해 true/false 및 대상 13/920013/851을 대조했다. 빈 인자 on 이미지와 false 이미지 정적 결과물을 격리 GET API에 연결해 공정·QA 각각 브라우저 확인: on은 노란 현재 공정, false는 기존 미수신 자리.
- Node 22 로컬 build 성공. 기존 api.js 정적/동적 import와 큰 chunk 경고 유지.
- 실제 G 5314 / BE 8000 재사용. pro·qa 로그인 204와 GET 200으로 양 역할 모두 851 조치 필요/94.002를 확인했다. 실제 공정 브라우저에서도 851이 빨간 실제 수율 표시로 유지됐다. 실제 QA 브라우저의 로그인 전환 검증은 수행하지 않았으며 QA 표시는 격리 응답으로 검증했다. 공유 DB의 삭제·초기화·재적재·업무 쓰기 없음. 사용자의 직접 확인 완료를 대신 선언하지 않는다.
- 자동 배포 job 자체 실행·클러스터 적용·실제 DB 기록 전환·업무 쓰기는 미검증이다. 배포 workflow는 정적 소스/최근 실행 이력과 Docker 빌드 결과로 검증했다.

## 최초 구현 당시 검증 기록

Node 22.16.0 / lockfile npm ci(162 packages), 의존성·lockfile 변경 없음.

- 관련 순수 함수·요청 경계 테스트: 21 passed. 설정 on/off·대상 변경·851 부재/예정·0 수율·시작/종료·진행·정상/조치 필요/종결·사건·E 자리 재사용·원본 집계·filler 보존·재시연·API 실패·계정 세대·늦은 응답.
- lint: 오류/경고 0. 전체 테스트 201 files / 2706 tests passed. build 성공(기존 api.js 정적/동적 import 및 500kB chunk 경고).
- 실제 로컬 BE: 기존 BE-auth-local, 127.0.0.1:8000, health app/database ok. DB 연결 대상·실행 코드·데이터 변경 없음. 로그인 204, users/me 200 공정 역할, campaigns/active 200: Code 13 캠페인 920013에 850 정상 98.400만 반환.
- G 5314 실제 브라우저: 로그인·새로고침·851 부재에서 노란 현재 공정/비활성 원·880~887 유지 확인. 처음 mock 알림이 나온 뒤 실행 환경을 VITE_NOTIFICATION_API=real로 정정하고 재확인했다.
- G 5315 격리 응답 브라우저: BE에 전달하지 않는 임시 Vite middleware. 예정 12자리, 부재, 현재 공정, 정상 98.300, 조치 필요/종결 94.002, 500 오류와 재시도, 401 로그인 이동, 사용자 ID 교체와 새로고침 확인. 예정/정상/일탈/종결/부재의 851 x 좌표 114 유지. 5316 off에서는 흰 예정 원과 현재 공정 문구 없음 확인. 시연 예정 URL `?code=13&batch=851`에서도 카드 GET 없음. 격리 로그에 인증 POST 시도(임시 서버가 405로 거부)가 있으며 batch/card GET·보고서·업무 쓰기 요청은 없다.
- 늦은 응답 경합은 자동 테스트에서 검증했으며 브라우저 네트워크 지연으로 재현하지 않았다. 실제 DB에는 851 기록이 없어 실제 적재 후 전환·실제 업무 흐름은 미검증이다. 새 BE PR #65 DB의 예정 12자리는 격리 응답으로 검증했고 실제 로컬 DB는 업데이트하지 않았다. QA 화면 확장·실제 승인/분석·데모 적재/삭제·스크린샷은 수행하지 않았다.

임시 격리 서버 설정/응답/요청 로그는 /private/tmp/g129-*이며 저장소 커밋에 포함하지 않는다. G 확인 주소는 http://127.0.0.1:5314/#/monitoring?code=13 이다.
