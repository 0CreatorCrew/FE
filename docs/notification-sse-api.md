# 현재 알림 SSE·오프라인 인증 복구 통합본 (2026-12-09)

상태: **알림 SSE·오프라인 인증 복구 미커밋 통합 검증본, 사용자 확인 대기**.

## 기준·인계·실제 충돌

대상은 `/private/tmp/fe-notification-sse-api`, `feat/SCRUM-92-notification-sse-api`다. 사용자에게 기존 담당의 쓰기 종료 확인을 받은 뒤 인계했다. 시작은 HEAD `2d5d253dc6df8b42d50d695791fb076af6d81155`, staged/unstaged/untracked=0/0/0, MERGE_HEAD 없음, 5192 리스너 없음이었다. 필요한 fetch 후 고정 develop `74201e1b4eddc8c67445a8be237ad8c0530e96a2`를 `merge --no-commit --no-ff`로 통합했다. 기준을 다른 SHA로 옮기지 않았으며 commit/push는 하지 않는다.

실제 충돌은 `.env.example` 1, `AGENTS.md` 5, `README.md` 2, `src/App.vue` 1, `src/api.js` 1, `src/auth.js` 1, `src/router.js` 1블록이다. 사전 확정한 충돌 목록이 아니라 실제 merge 결과다. 파일 전체 ours/theirs 선택을 하지 않고 다음 의미를 결합했다.

- App: 기존 recovery 안내·인증 완료 gate·useAuthRecovery와 #74 목록 높이를 함께 유지한다.
- api: 기존 알림 이벤트 DTO·전용 GET 스트림과 develop 실제 목록·수율·#73 발생보고서 API를 함께 유지한다.
- auth: #74 동일 사용자 quiet 재확인과 기존 오프라인 recoveryError/backoff·checking Promise 소유권을 결합한다.
- router: 기존 초기/최종 인증 미확정 차단과 #74 실제 목록·발생보고서 경로 및 #73 모드 가드를 함께 유지한다.
- 설정·문서: 독립된 인증/알림/목록/업무 모드와 양쪽 기능·후속 경계를 함께 기록한다.

## 기존 구현과 이번 호환 수정

기존 구현은 notificationFrames의 event/id/data/retry 파서, sse.js의 전용 GET 스트림·45초 idle 취소, notificationSubscription의 after_id·1~30초 재연결·단일 job, notificationState의 중복/역전/읽음/전체 건수 보호, authRecovery의 online/focus/visibilitychange·3/6/12/24/30초 실패 backoff다. 같은 기능을 다시 작성하지 않았다.

이번 호환 수정은 정상 동일 사용자 재확인을 그대로 조용히 수행하고, 일시 인증 실패에서 알림 수명을 안전하게 중단/재개하는 부분이다. 미확정 동안 user/role을 해제해 보호 화면·쓰기를 차단하고 주소·query는 유지한다. 마지막 확인 사용자만 recoveryIdentity로 구분해 비공개 알림 자료·읽음·cursor는 보존하되 SSE job·예약·진행 GET/읽음 요청은 취소한다. 비활성 center.load/loadMore/visit/toggle도 새 요청·쓰기를 시작하지 않는다. 동일 personId·role·인증 세대로 서버 확인이 끝나야 해당 cursor에서 단일 SSE와 목록·전체 건수 GET을 재개한다. 401·미로그인·명시적 로그인/로그아웃·계정/역할/저장 영역 변경은 기존 경계대로 폐기·재로딩한다. 과거 요청·이벤트의 늦은 결과는 epoch/job 검사로 버린다. 정상 상태 polling이나 POST 자동 재실행은 추가하지 않았다.

#74의 목록·display_status·실제 발생보고서·배열 복귀·quiet 로더·초점 처리와 #75 수율 화면/응답 계산은 고정 develop 원문을 보존했다. 주요 23개 파일은 고정 SHA와 동일함을 대조했다. 일반 Agent POST 스트림과 parseEvents 구현도 원문과 동일하다. 공통 영향은 App/api/auth/router와 기존 알림 center/state/subscription/UI 바인딩에 한정된다. 다른 담당 작업본·미커밋 변경은 가져오지 않았다.

## 현재 공유 BE 계약·실행 증거

공유 BE는 `http://127.0.0.1:8000`, `/api/v1`, 전달된 고정 SHA `936af649a7b40f2f65002f72a5e4ebcd58899e9c`, DB `skala_verify_a:54339`를 그대로 사용한다. BE·DB 업데이트/설정 변경/재시작/적재를 하지 않았다. 현재 로컬 라우터·스키마·서비스와 실행 OpenAPI의 필요한 두 스트림만 대조했다.

- 알림 `GET /api/v1/notifications/events`: 쿠키의 사용자, `event: notification`, `id: notification_id`, JSON `{type:"notification",content:NotificationItem,unread_count}`. Last-Event-ID → after_id → 연결 이후 생성분 순이다. after_id는 0 이상 알림 ID이며 사건 ID가 아니다.
- 연결 최초 `retry: 3000`, `: ping` heartbeat 약 15초, 약 600초 후 서버 종료. 클라이언트는 EOF·일시 장애에 제한된 재연결을 사용한다. 600초 자연 종료는 이번에 기다리지 않았으며 재연결은 fixture로 확인했다.
- 목록 변경 `GET /api/v1/incidents/events`는 별도 `incidents` 신호다. 이번에 새 FE 연결을 추가하지 않았다. 실제 문서 target 이동·발생보고서 승인도 별도다.

두 역할 × BE 직접/FE 프록시에서 로그인204·상태/내 정보/알림 목록/전체 건수/실제 목록·요약/발생보고서 GET200·로그아웃204를 확인했다. pro=person_id7, 알림 1개·최대 notification_id1; qa=person_id8, 알림 2개·최대 notification_id3; unread_count는 모두0이다. 실제 사건은 1 / Code17 / Batch717이며 두 역할 can_edit/can_approve=false다.

각 조합에서 cursor 없는 SSE와 마지막 ID after_id(pro1/qa3)의 재연결을 각각 열어 약16초 heartbeat까지 확인하고 닫았다. HTTP200, Content-Type=text/event-stream, Cache-Control=no-cache, X-Accel-Buffering=no, retry3000을 확인했다. 관찰 중 신규 이벤트는0건이다.

추가 읽기 전용 재전송에서는 pro after_id=0 → 저장된 notification_id1, qa after_id=2 → 저장된 notification_id3만 받았다. 실제 event/type=notification, 프레임 ID=payload notification_id, recipient_id 일치를 확인했다. QA의 notification_id3과 incident_id1은 별도다. 이 결과는 기존 알림 replay와 cursor 필터 확인이며 새 알림 생성·신규 수신 성공이 아니다. 모든 진단 연결은 닫았고 비밀번호·쿠키·토큰·인증 헤더는 출력하거나 증거 파일에 저장하지 않았다.

## 현재 자동 검사와 한계

Node22.16.0에서 새 전체 **106파일·1,153테스트**, lint 오류·경고0, 기본 빌드·해당 real 빌드 통과. 기존 879/896/1,069개 결과를 재사용하지 않았다. 기존 중복·cursor·역전·읽음·취소·계정 전환·POST 스트림 회귀와 함께, 정상 재확인에서 연결/역할 세대 유지, 오프라인 pause/resume의 cursor/읽음 보존, 비활성 요청·쓰기 차단, 미로그인/401/다른 사용자 폐기, 공정·QA 실제 상세 경로와 복수 query의 실패/복구 회귀를 포함한다. 실제 DOM·초점·브라우저 Offline은 자동 테스트의 증명 범위가 아니다.

새 알림 생성, 실제 미읽음 클릭, 업무 저장/승인/Agent 실행은 수행하지 않았다. 새 이벤트 표시·승인 후 수신·10분 종료·실제 브라우저 복구·단일 활성 연결은 남은 확인 사항이다. 완료 사건717을 편집/승인 가능하게 안내하거나 851/852가 존재한다고 가정하지 않는다.

## 현재 FE와 사용자 확인

실행 cwd `/private/tmp/fe-notification-sse-api`, PID87449, `127.0.0.1:5192`. 실제 제공 모듈에서 다음 공개 모드를 확인했다.

```text
VITE_AUTH_MODE=real
VITE_NOTIFICATION_API=real
VITE_REPORT_QUERY_MODE=real
VITE_API_REAL=monitoring,yieldHistory,incidentReport
```

all이나 미연동 업무는 켜지 않는다. 명시한 수율·발생보고서 모드는 고정 develop의 지원 기능이다. 알림 SSE는 App의 useNotificationSession → center의 live 구독이며 화면/센터별 새 구독이 아니다. 진단 연결과 브라우저 연결은 별개다.

| 화면 | 전체 URL |
|---|---|
| 로그인 | http://127.0.0.1:5192/#/login |
| 공정 목록 | http://127.0.0.1:5192/#/reports |
| QA 목록 | http://127.0.0.1:5192/#/qa/reports |
| 공정 발생보고서 | http://127.0.0.1:5192/#/reports/incidents/1/incident |
| QA 발생보고서 | http://127.0.0.1:5192/#/qa/reports/incidents/1/incident |
| Code17 전체 이력·717 | http://127.0.0.1:5192/#/monitoring/history?code=17&span=0&batch=717 |
| QA 전체 이력·717 | http://127.0.0.1:5192/#/qa/monitoring/history?code=17&span=0&batch=717 |

기존 pro/qa 공유 비밀번호를 사용한다. 다음 순서는 각 역할에서 확인하며 회신받기 전까지 사용자 확인 대기다.

1. 로그인 후 목록과 종을 확인한다. 현재 pro 목록은 저장 알림1개, qa는2개, 미읽음0이므로 배지가 없을 수 있다. 센터를 열고 닫기만 하며 읽음/확인/문서 이동 버튼을 눌러 이벤트를 만들지 않는다.
2. 목록에서 검색717, 상태 완료+RCA 진행 중, 제품17+13 등 실제 717을 포함하는 복수 조건을 설정하고 주소·조건을 기록한다. 처리 필요는 끈다. 목록→발생보고서 열기→복귀에서 #74 문맥이 유지되는지도 별도로 확인한다.
3. 상세 주소 자체의 배열 query는 예를 들어 `/reports/incidents/1/incident?code=17&batch=717&docNo=INC-SIM-17-717&product_code=17&product_code=13`이며 QA는 앞에 /qa를 붙인다. 직접 진입은 본문/오프라인 주소 유지용이고 목록에서 연 왕복 검증을 대신하지 않는다.
4. DevTools Network를 Offline으로 바꾼 뒤 다른 브라우저 탭으로 갔다가 돌아온다. visible 상태의 visibilitychange/focus가 auth.ensure(true)를 호출한다. 인증 GET 실패 전까지 기다린다(진행 GET의 기존15초 timeout이 별도로 걸릴 수 있다). 기존 LoadFail로 보호 화면·알림이 가려지되 원래 상세 path·복수 query를 유지해야 한다.
5. No throttling으로 돌리고 같은 탭으로 복귀한다. online/focus/visibilitychange 또는 실패 때만 있는 3/6/12/24/30초 backoff가 GET 재확인을 한다. 재로그인/새로고침 없이 auth/status authenticated=true와 users/me200 뒤 원래 path/query·화면과 notifications·unread-count 및 SSE가 복원돼야 한다. navigator.onLine 값 자체를 성공 근거로 보지 않는다.
6. Network에서 현재 Pending/열려 있는 `/api/v1/notifications/events`가1개인지 확인한다. 종료된 과거 요청 이력은 활성 연결 수에 넣지 않는다. 화면 이동·센터 열기/닫기로 연결이 늘지 않아야 한다. incidents/events는 이번 FE에서 새로 열지 않는다.
7. 명시적 로그아웃 후 다른 계정으로 로그인한다. 이전 수신자의 자료·cursor·예약이 섞이지 않아야 한다. 같은 127.0.0.1의 다른 FE도 쿠키를 공유하므로 검증 중 다른 FE 탭의 동시 계정 전환은 피한다.
8. #75 수율 정상/종결 요약·축·717 상세 완료 배지와 #74 실제 발생보고서 읽기 전용·목록 복귀를 확인한다. 새 알림이 없으면 연결/복구와 신규 표시 검증을 구분한다. 업무 저장·승인·Agent·알림 읽음으로 이벤트를 만들지 않는다.

브라우저·Safari·Playwright·촬영·권한 요청은 에이전트가 수행하지 않았다. 사용자 확인 이후에도 이번 지시만으로 commit/push/PR/다음 기능을 실행하지 않는다.

---

# 이하 통합 전 구현·검증 이력

아래 0892fd2·2d5d253 단계의 BE/FE 주소·테스트 수·사용자 안내·PR 초안은 과거 기록이다. 위 현재 통합본 결과와 구분하며 재사용하지 않는다.

# 알림 SSE 연결과 확인

작업본은 `/private/tmp/fe-notification-sse-api`, 브랜치는 `feat/SCRUM-92-notification-sse-api`다. 시작 시 없던 경로·브랜치를 FE origin/develop `974bcf8ecfb9988035e08ffdce10846357d7ce1c`에서 만들었다. #70·#72는 이 base에 포함돼 있으며 별도 인증·UI merge는 없다. 다른 작업본·서버·미커밋 변경은 가져오거나 수정하지 않았다. 수율 PR #71 작업은 이번 범위가 아니다.

## 오프라인 복귀 수정

대상 worktree와 브랜치는 위와 같고 수정 시작 HEAD는 `0892fd21a5d4ea103e323631e1b6617b6c95f051`이었다. 미커밋·staged·untracked 변경이 없었다. 원격 head도 같았으며 해당 head의 PR은 전체 상태 검색에서 조회되지 않았고 당시 develop `fb2db89`에도 SSE head가 포함되지 않았다. 기존 SSE 브랜치에서 수정하며 다른 작업·develop 통합은 하지 않았다.

정적으로 확인한 경로는 인증 restore/fail의 사용자·역할 정리, App 복귀 확인의 role 조건, 미확정 시 알림 정리가 이어지는 것이다. 수정 전 격리 테스트에서 인증 GET의 ApiError(0) 뒤 authRouteRedirect가 원래 상세 주소 대신 /login을 반환했다. 같은 실행에서 기존 SSE 단독 재연결10개 테스트는 통과했다. 이것은 사용자 브라우저 증상의 유일한 원인을 입증한 것은 아니다.

인증 GET의 네트워크/시간 초과·408·429·5xx는 recoveryError로 구분한다. 역할·사용자·알림을 숨기되 로그인/로그아웃 확정으로 보지 않고 현재 경로와 query를 보존한다. 기존 LoadFail을 사용하며 새 상태 카드·팝업은 없다. 정상 상태와 로그인/로그아웃 POST 실패에는 자동 복구 예약이 없다. 실제401·미로그인 응답과 명시적 로그인/로그아웃은 이전 복구·예약·늦은 응답을 무효화한다. 역할이 이미 비워진 복구 중 명시적 로그아웃도 인증 경계를 종료한다.

useAuthRecovery는 online·focus·visibilitychange를 보고 진행 중 ensure를 공유한다. DevTools Offline의 online 이벤트나 navigator.onLine을 복구 증거로 사용하지 않는다. 인증 GET의 일시 실패 때만 3·6·12·24·30초로 backoff하고 숨겨진 창은 복귀 때 확인한다. 정상 상태에는 타이머가 없어 새 고정 polling이 아니다. 서버 상태와 내 정보 GET이 모두 성공한 같은 사용자는 새로고침 없이 원래 화면과 알림 목록·전체 건수·단일 SSE를 복원한다. 기존 계정 변경 시 사용자별 저장소 격리는 유지한다. 로그인·읽음·분석·승인 POST는 자동 재실행하지 않는다.

라우터의 초기/최종 가드도 인증 미확정 이동을 막는다. 기존 checking Promise를 세대별로 정리해 취소를 무시한 이전 요청이 새 확인을 막거나 새 요청 공유를 해제하지 못하게 했다. SSE 단독 실패와 인증 유지 경로는 기존 SSE 재연결을 쓰며 알림 cursor·읽음 보호 코드는 바꾸지 않았다.

이번 수정본은 Node22에서 관련10파일124개·전체89파일896개 테스트, lint 오류·경고0, 기본/real build·diff 검사를 통과했다. 기존879개 결과를 재사용하지 않았다. 인증 GET 복구·SSE 단독 실패·GET 내 정보 실패·401·로그아웃·계정 변경·중복 이벤트·취소 무시·원래 공정/QA query 보존을 격리 검증했다. 기존 Vite 정적/동적 import 청크 안내는 남으며 빌드는 성공했다.

5192의 PID92626과 이 worktree cwd·바인딩을 확인했고 재시작하지 않았다. 터미널 GET에서 수정 authRecovery.js·auth.js·App.vue·router.js가 모두200이고 새 복구 코드 및 real 인증/알림 설정이 제공되는 것을 확인했다. 이 결과는 사용자 브라우저의 Offline 재현이나 자동 복구 성공을 검증한 것은 아니다. 이번 차수에 인증 로그인·읽음 등 실서버 POST·브라우저·Safari·촬영은 실행하지 않았다.

사용자 재확인:

1. [5192 로그인](http://127.0.0.1:5192/#/login)에서 준비된 실제 계정으로 로그인하고 [공정](http://127.0.0.1:5192/#/monitoring) 또는 [QA](http://127.0.0.1:5192/#/qa/monitoring)에서 현재 경로·query와 종 목록을 확인한다.
2. 개발자 도구 Network를 Offline으로 바꾸고 오류를 확인한다. 인증 GET 실패가 아직 없다면 다른 탭에 갔다 돌아와 재확인을 유발한다. 이전 사용자 업무 화면·알림이 가려지고 기존 다시 불러오기 안내가 보이되 주소는 유지돼야 한다.
3. No throttling으로 복구한다. 새로고침·재로그인 없이 인증 재확인과 알림 복구를 기다린다. 이벤트가 있으면 바로 확인하며, 이벤트가 없어도 다음 backoff는3~30초다. 진행 중 GET은 기존15초 제한 시간을 가질 수 있어 그 시간은 별도다. navigator.onLine 값만으로 성공을 판단하지 않는다.
4. Network에서 GET /api/v1/auth/status의 authenticated=true와 GET /api/v1/users/me200 이후 GET /notifications·/notifications/unread-count200 및 하나의 활성 GET /notifications/events200을 확인한다. 끊긴 이전 events 기록이 여러 개 있는 것과 현재 활성 연결 여러 개를 구분한다. 목록·서버 전체 건수·읽음 상태와 원래 경로/query가 유지돼야 한다.
5. 실제 서버가 authenticated=false 또는401을 반환하면 로그인 안내를 유지하고 보호 화면·SSE를 재개하지 않아야 한다. 이것은 연결만 복구하면 되돌아오는 네트워크 실패와 다르다. 실제 세션 만료·브라우저 Offline 복구와 새 미읽음 경합은 사용자 확인 전까지 미검증이다.

## 계약과 선택

BE 원격 develop `b545028a2bfb020e4b821d40552f3b8942a2ed44`의 notifications 라우터·스키마·서비스와 repository·공통 SSE 직렬화를 대조했다. 실제 로컬 실행본은 BE-auth-local `dae5673`이며 체크아웃·코드·DB·실행 서버를 바꾸지 않았다. 소스에 경로가 있는 사실과 인증된 실행 응답 확인을 구분한다.

- GET `/api/v1/notifications/events`는 쿠키로 수신자를 결정한다. `event: notification`, `id: notification_id`, JSON `{type: "notification", content: NotificationItem, unread_count}`다. `: ping`, retry 지시, 약600초 후 연결 종료가 있다.
- 서버 cursor 우선순위는 Last-Event-ID, after_id, 생략 시 연결 이후 생성분이다. 이 구현은 검증한 숫자를 after_id로 보낸다. 알림 ID는 연속 번호로 가정하지 않는다. 이벤트는 ID 오름차순, 목록은 created_at 내림차순·동일 시 ID 내림차순이다.
- fetch 스트림을 선택해 기존 http.js의 쿠키·요청 번호·401 세대 검사를 사용한다. EventSource와 달리 HTTP 상태·콘텐츠 유형·취소를 직접 판별한다. 기존 sse.js의 POST 분석·[DONE] 처리는 바꾸지 않는다.
- 전용 프레임 판독은 UTF8 청크·CRLF·여러 data 줄·heartbeat·retry를 처리하고 끝나지 않은 이벤트는 반영하지 않는다. 이벤트 종류·프레임 ID·payload ID·기존 DTO·수신자를 검증한다. 잘못된 이벤트 다음 ID까지 cursor를 전진하지 않는다.

## 수명과 경합

기존 App의 인증 watch가 확정된 서버 personId와 세대를 같은 알림 센터에 전달한다. real에서만 하나의 구독을 시작하고 센터 닫기·라우트 이동·중복 활성화로 연결을 추가하지 않는다. 로그인 미확정·재확인·만료·로그아웃·계정 전환·폐기는 연결·재연결 예약·cursor를 정리한다. A→B→A의 첫 A가 취소를 무시해도 현재 상태를 바꾸지 못한다.

첫 목록을 받은 뒤 그 목록의 가장 큰 ID를 시작점으로 연결한다. 빈 목록은0이다. 그 사이 생성된 알림도 after_id로 회수한다. 이후에는 처리한 유효 이벤트의 ID만 사용한다. 연결할 때마다 기존 목록·전체 건수를 GET으로 맞추며, 복구 조회는 이미 읽어 온 페이지와 다음 페이지 cursor를 유지한다. 모든 페이지를 자동 조회하지 않는다.

신규 항목은 기존 notificationState에 ID로 병합하고 서버 발생 시각·ID 순서로 정렬한다. SSE 수신만으로 페이지 cursor를 변경하지 않는다. SSE로 받은 항목과 읽음 성공 항목은 늦은 첫 쪽 응답이 누락시켜도 유지하며, 읽음·read_at·확인된 incident_id가 오래된 미읽음 사본으로 되돌아가지 않는다. 별도의 알림 목록·건수 저장소는 없다.

SSE unread_count는 알림 생성 때의 사본이고 서버 전역 버전이 없다. 따라서 이벤트 건수를 바로 덮어쓰거나 +1/-1 하지 않는다. 이벤트마다 예약을 합친 전체 건수 GET을 하고, 진행 중에 새 이벤트가 오면 끝난 뒤 한 번 더 확인한다. 읽음 쓰기가 있으면 그 뒤에 조회한다. 이벤트 뒤에 도착한 오래된 목록·건수·읽음 건수는 반영하지 않는다. 다른 탭의 읽음 push를 보장하지 않으며 기존 창 복귀 시 인증 재확인·목록 조회로 맞춘다. 이 예약은 사건에 따른 조회이며 새 주기 polling이 아니다.

EOF·네트워크·408·429·5xx는 서버 retry를 최소1초·최대30초로 제한하고 장애 반복 시 간격을 늘린다. heartbeat가45초 동안 없으면 연결을 취소한다. 401은 기존 인증 만료 처리로 연결하고, 403·404·422·잘못된 콘텐츠/프로토콜은 자동 반복하지 않는다. 기존 센터 LoadFail·재시도로 다시 연결할 수 있다. 연결 오류는 목록을 지우거나 건수를0으로 만들지 않으며 새 연결 상태 UI·반복 토스트·팝업은 추가하지 않았다.

## 실행과 확인된 범위

새 서버는 PID92626, cwd `/private/tmp/fe-notification-sse-api`, 바인딩 `127.0.0.1:5192`를 확인했다. 5190·5186은 이번 서버로 안내하지 않는다. 실행 명령은 다음과 같으며, 실행 중이면 중복 시작하지 않는다.

```bash
VITE_AUTH_MODE=real VITE_NOTIFICATION_API=real VITE_API_REAL= npm run dev -- --host 127.0.0.1 --port 5192 --strictPort
```

초기 SSE 커밋0892fd2는 Node22.23.5에서 npm ci를 수행했고 관련9파일89개·전체87파일879개 테스트, lint 오류·경고0, 기본/real build·diff 검사가 통과했다. 기존 api.js 정적·동적 import 병용에 관한 Vite 청크 안내는 남으며 빌드는 성공한다. 취소·중복·순서 역전·초기 빈 목록·재연결·401·계정 격리·POST 스트림은 격리된 응답으로 검증했다.

전용 FE의 `/`200, 프록시 `/health`200/database=ok, 미인증 GET notifications/events401을 확인했다. 최초 인증 검증은 자격 증명 접근 범위 때문에 자동 승인 검토가 거절했으나, 사용자가 기존 로컬 시험 스크립트의 pro·qa 비밀번호 접근과 임시 로그인을 구체적으로 허용한 뒤 해당 범위로 재개했다. 비밀번호·쿠키는 출력·파일 저장·커밋하지 않았다.

두 계정 모두 로그인204, 내 정보·알림 GET200, 인증 SSE200, Content-Type=text/event-stream; charset=utf-8, Cache-Control=no-cache, X-Accel-Buffering=no, retry 지시와 heartbeat를 확인했다. 각 연결은 약16.1초 후 닫고 로그아웃204를 확인했다. 관찰 중 이벤트는0건, 미읽음 수도0이었다. 이 GET은 이번 프록시를 통한 BE 원응답 확인이며 새 FE 구독 코드의 브라우저 실행 증거가 아니다. 실제 신규 수신·미읽음 클릭·10분 연결 종료 후 복구·운영 환경은 미검증이다. 이를 만들기 위한 알림 생성·demo·읽음·분석·승인 요청은 호출하지 않았다. 브라우저·Safari·촬영은 수행하지 않았다.

## 사용자 수동 확인

준비된 실제 로컬 공정·QA 계정과 서버 비밀번호가 필요하다. mock 역할 선택만으로 실제 SSE를 조회할 수 없다. 이번 서버가 사용하는 BE는 위 로컬 실행본이다.

| 전체 URL | 조작 | 기대 결과와 볼 위치 |
|---|---|---|
| [로그인](http://127.0.0.1:5192/#/login) | 실제 pro 계정으로 로그인 | 공정 화면 진입. 서버에서 확정한 사용자로 조회·구독 |
| [공정 대시보드](http://127.0.0.1:5192/#/monitoring) | 종을 열어 기존 목록·시각·읽음을 보고 [전체 건수](http://127.0.0.1:5192/api/v1/notifications/unread-count)와 비교 | 전체0이면 숫자 배지 없음. 읽은 항목 유지. 별도 API 탭을 본 뒤 돌아오면 인증 재확인 후 센터 다시 열기 |
| 같은 공정 화면 | 센터를 닫고 실제 새 알림을 기다린 뒤 다시 열기 | 실제 신규 자료가 있을 때 배지와 목록 갱신. 같은 ID는 한 번만 표시. 닫기·Esc만으로 읽음·업무 상태가 변하지 않음 |
| 같은 공정 화면 | 개발자 도구 Network에서 events 연결을 확인하고 일시적으로 오프라인 후 복귀 | 하나의 유효 연결이 제한된 간격으로 복구. after_id는 같은 사용자 cursor. 목록·전체 건수 재확인. 연결 이력만으로 신규 알림 누락 여부를 단정하지 않음 |
| 같은 공정 화면 | 미읽음이 실제 있을 때 확인 버튼을 누르기 | 읽음 성공 뒤 항목 유지·전체 건수 재확인. 실제 문서 경로는 기존 미연결 안내. 늦은 이벤트와 겹치는 경우는 별도 관찰 필요 |
| [QA 대시보드](http://127.0.0.1:5192/#/qa/monitoring) | 공정 로그아웃 후 실제 qa 로그인, 종을 확인한 뒤 다시 공정 로그인 | 현재 수신자의 목록·이벤트만 표시. 이전 계정의 목록·오류·cursor·예약이 남지 않음 |

mock 모드는 별도 비어 있는 포트를 확인한 뒤 `VITE_AUTH_MODE=mock VITE_NOTIFICATION_API=mock VITE_API_REAL= npm run dev -- --host 127.0.0.1 --port <빈 포트> --strictPort`로 사용자가 실행한다. 기존 보완 알림·센터·팝업을 유지하며 실제 GET events를 요청하지 않아야 한다. 이 별도 mock 서버는 에이전트가 실행하지 않았다.

실제 신규·미읽음 자료가 없으면 수신 전후·실제 읽음과 늦은 이벤트·복구 누락 검증은 미수행으로 남긴다. 자료 생성을 위해 테스트 동작을 자동 호출하지 않는다. 캡처는 기존 공정·QA 센터와 종 배지의 수신 전후만 남기며, 재연결·중복·계정 격리가 정적 캡처만으로 증명된다고 하지 않는다. 초기 UI 사용자 확인을 이번 SSE 검증으로 재사용하지 않는다.

## PR 초안

제목: `[FE/Feat] 알림 SSE 실시간 수신 및 재연결 연동`

Base는 develop, head는 feat/SCRUM-92-notification-sse-api다. PR 생성·병합·댓글·이슈 종료·Notion 수정은 하지 않는다. #39 전체 완료가 아니다.

```markdown
## 🔗 관련 이슈

Refs #39
Jira: SCRUM-92

## ✨ 작업 내용

인증된 공정·QA의 기존 알림 상태에 GET SSE를 연결했습니다.
초기 조회와 연결 사이 생성분, cursor 재연결, 중복과 늦은 응답을 처리합니다.
읽음 상태를 보존하고 오래된 이벤트 건수는 전체 GET으로 다시 확인합니다.
사용자·인증 세대 변경 시 연결과 예약을 폐기하고 기존 mock·POST 분석 스트림을 유지합니다.
새 UI·팝업·polling·실제 문서 진입·분석 실행은 추가하지 않습니다.

## ✅ 체크리스트

- [x] 관련89개·전체879개 테스트
- [x] Node22 lint·기본/real build·diff 검사
- [x] 전용 FE·health200 및 미인증 SSE401 터미널 확인
- [x] 로컬 pro·qa 인증 SSE 헤더·retry·heartbeat 확인 및 연결 종료·로그아웃
- [ ] 실제 신규·미읽음·복구 및 사용자 브라우저 확인
```
