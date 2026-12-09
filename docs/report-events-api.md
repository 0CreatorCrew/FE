# 보고서 목록 변경 SSE 연결

Refs #38
Jira: SCRUM-91

## 기준과 범위

- 작업본 `/private/tmp/fe-report-events-api`, 브랜치 `feat/SCRUM-91-report-events-api`.
- 고정 시작/커밋 직전 HEAD `6a0b4f39397d3c2d1a0e8cad3c74e9833761a600` (#79 병합). 그 기준에 incidents SSE 연결이 없음을 확인하고 추가했다. 원격 develop을 따라 이동하거나 다른 담당 코드를 가져오지 않았다.
- BE `936af649a7b40f2f65002f72a5e4ebcd58899e9c`의 incidents 라우터·IncidentListEvent·IncidentWatchService·background.watch_snapshots·sse 도우미와 실행 OpenAPI의 해당 경로만 확인했다. PID26322의 8000 LISTEN도 확인했다. 공유 BE·DB·설정은 변경/재기동하지 않았다.
- 자동 검사·실제 읽기 확인 후 사용자가 안내된1~6번 브라우저 검증을 완료했다고 회신했다. 기존 선별 commit·일반 push 허용 조건이 충족됐다. 역할별·항목별 세부 관찰 결과를 별도로 수집한 것은 아니다. PR은 초안만 준비한다. C #76 → D #77 우선 통합을 유지하고 후속 통합 SHA는 컨트롤타워가 지정한다.

## 확인된 계약

`GET /api/v1/incidents/events`는 인증 사용자 목록이 바뀌었다는 신호다. 이벤트 이름은 `incidents`, data는 `{"type":"incidents"}`다. 최초 연결과 재연결 직후에도 하나를 보낸다. 이는 새 업무 변경의 증거가 아니다. 목록·문서·요약 수치는 담지 않으며 재조회가 필요하다는 의미로만 쓴다.

실행 OpenAPI는 해당 GET의 Content-Type을 text/event-stream으로 명시하며 cursor/재연결 query 파라미터는 없다. 알림 after_id·notification_id·Last-Event-ID를 보내거나 복원하지 않는다. BE는 retry3000, 변화가 없을 때 약15초마다 `: ping`, 최대600초 뒤 정상 종료를 구현한다. 인증 실패는 연결 입구의 HTTP401이며 별도 인증 SSE 이벤트를 가정하지 않는다. 이번에 실제600초 유지는 관찰하지 않았다.

## 구현과 기존 구조 재사용

- api.incidentEvents → sse.reportEventsStream → 기존 http.open으로 쿠키·요청 번호·인증 만료 경계를 유지한다. 정상200·Content-Type·body와 업무별 프레임을 검증한다. 불완전/알림/POST 프레임을 목록 신호로 사용하지 않는다.
- 알림 줄 파서의 업무 중립 부분만 sseFrames로 옮겼다. notificationFrames의 기존 오류 클래스/호출 인터페이스와 알림 id/retry/after_id, 기존 Agent POST/[DONE] 계약은 유지한다. GET 전송의 취소·reader 정리·45초 idle 경로를 공유하며 업무 data 검증은 분리한다.
- REAL_REPORT_EVENTS는 REAL_AUTH && REAL_REPORT_QUERY다. 별도 all 플래그나 새로운 공통 인증 구조를 추가하지 않는다. useReportEvents는 현재 사용자·역할·인증 세대와 활성 목록 화면만 관찰한다. query·펼침·알림 조작으로 연결을 다시 만들지 않는다. 목록 이탈·비활성화·해제·인증 미확정·실제 로그아웃/전환 시 연결·예약과 늦은 콜백을 버린다.
- 정상 종료/통신·408·429·5xx에는 서버 retry를1~30초로 제한한 backoff로 재연결한다. 401/403/계약 오류는 자동 반복하지 않는다. 재연결의 최초 신호가 GET을 요청하며 onOpen에서 별도 중복 GET을 만들지 않는다. 같은 사용자 인증 재확인에는 연결을 유지하고 일시 인증 실패 후 복구에는 새 연결을 연다.
- createReportQueryRefresh가 SSE·focus·pageshow·#79의 기존 reportListChanges 갱신을50ms로 병합한다. 진행 중 신호는 boolean 예약 하나로 보존하여 완료 후 최신 조건으로 한 번 더 GET한다. 사용자 query 변경은 기존 로더의 취소·늦은 응답 차단을 우선 적용하고 이미 시작한 최신 GET으로 이전 예약을 대체한다. 예약 시점 query를 캡처하지 않는다. 이탈/세대 변경 때 예약을 취소한다.
- 최초 신호보다 GET이 나중에 시작되면 초기 조회에 합친다. 최초 GET이 이미 시작됐거나 끝난 뒤 최초 신호를 받으면 한 번 더 읽는다. SSE의 서버 비교 기준은 연결 시점에 만들어지므로 앞선 GET만 믿고 최초 신호를 버리면 사이의 변경을 놓칠 수 있다. 병렬 취소 폭주 대신 이 후속 GET 하나를 허용한다.
- 기존 api.reportQuery로 현재 조건 목록·필터와 독립적인 역할별 전체 요약·제품 선택지를 함께 읽는다. 이벤트 본문으로 행/건수를 직접 바꾸지 않으며 사건 status가 같아도 문서 상태·updated_at을 반영한다. quiet GET은 기존 자료·loading·입력을 유지하고 실패는 기존 stale/오류 경로로 남긴다. 실패 자체로 무한 GET을 예약하지 않는다.
- 문서4종·표시 상태7개·배열 query·pending·정렬·limit/offset·행 펼침·기존 목록 복귀와 키를 유지한다. 건수 감소의 유효하지 않은 페이지는 기존 incidentPageOffset으로 보정한다. 정상 SSE 수신만으로 첫 페이지로 보내거나 DOM을 스켈레톤으로 대체하지 않는다. UI 컴포넌트/template 구조와 스타일은 유지하며 시각적 초점/스크롤 동작은 사용자 확인 대상이다.

공통 영향은 api.js, sse.js, notificationFrames.js, reportQueryConfig 및 실제 목록 view다. reportQueryLoader·공통 auth/복구·ReportListPanel/Filters·router·수율·#79 승인 구현·전역 알림 구독은 수정하지 않았다. C/D 화면이나 실제 알림 target 이동·새 승인·재분석·polling을 추가하지 않았다.

## 검증 결과

Node22.16.0 / npm10.9.2, lockfile 기준 npm ci. 관련8파일·81테스트, 최종 전체113파일·1,270테스트가 통과했다. 전체에는 #79 갱신/focus/SSE 중첩 테스트와 #74/#75/#79·인증 복구·알림/POST 회귀가 포함된다. lint 오류·경고0, 기본 빌드와 아래 real 설정 빌드가 통과했다. 기존 api.js 정적/동적 import 청크 안내는 남는다.

fixture 검증은 실제 프레임/청크·본문 미사용·권한/프로토콜/idle·재연결·현재 조건·요약·연속 신호·추가 신호·query/페이지 경합·같은 상태의 문서/시각 변경·자료/입력 보존에 필요한 상태·단일 연결/해제·계정/역할/세대/오프라인 복구 격리를 다룬다. 실제 업무 변경 이벤트나 브라우저 동작 검증으로 대신 보고하지 않는다.

전용 FE5206 프록시에서 pro(person7)·qa(person8)의 정상 로그인204·인증/내 정보200·목록/요약/제품200·717 보고서200을 실제 FE 모듈로 확인했다. 각 역할의 첫 SSE는 HTTP200, text/event-stream;charset=utf-8, no-cache, X-Accel-Buffering:no, retry3000과 최초 incidents 신호·heartbeat를 확인했다. 진단 클라이언트의 첫 연결을 정상 취소한 뒤 구독 소스의 재연결과 두 번째 실제 연결의 최초 신호·읽기 전용 GET을 확인했다. 이는 브라우저의 실제 Offline/온라인 복구 관찰과 다르다. 역할별 두 연결, 총 네 진단 연결을 닫고 임시 세션을 로그아웃했다.

실제 보고서는 사건1 / Code17 / Batch717 / INC-SIM-17-717 / 완료, 양쪽 can_edit=false·can_approve=false다. 업무 PATCH·승인·읽음·Agent/RCA 시작/재시도/취소·851/852 적재/변경은0회다. 실제 업무 변경 후 새 이벤트는 생성/관찰하지 않았다. 최초 이벤트·heartbeat를 변경 이벤트로 보고하지 않는다. 근거는 커밋 밖 `/private/tmp/app-b-events-api-results.json`, `/private/tmp/app-b-events-openapi.json`과 검사 로그에 보관한다.

## 전용 실행과 사용자 확인 기록

- cwd `/private/tmp/fe-report-events-api`, Vite PID52659, `127.0.0.1:5206`, `/api` 프록시 `http://127.0.0.1:8000`.
- 공개 모드: VITE_AUTH_MODE=real, VITE_REPORT_QUERY_MODE=real, VITE_NOTIFICATION_API=real, VITE_API_REAL=monitoring,yieldHistory,incidentReport. 인증·목록/요약·목록 SSE·전역 알림 HTTP/SSE·발생보고서·수율을 real로 선택하며 나머지 미연동 업무는 기존 mock/미연결이다. all은 사용하지 않는다.
- 5198은 이미 사용 중이어서 건드리지 않고 빈5206을 사용했다. 기존5192·승인5196 서버와 모든 다른 작업본은 보존했다.
- 공유 계정 pro(공정/7), qa(품질/8)를 기존 비밀번호로 한 역할씩 쓴다. 비밀번호·쿠키·토큰·인증 헤더는 출력/기록하지 않는다.

전체 URL:

- 로그인: http://127.0.0.1:5206/#/login
- 공정 목록: http://127.0.0.1:5206/#/reports?q=717
- QA 목록: http://127.0.0.1:5206/#/qa/reports?q=717
- 공정 발생보고서: http://127.0.0.1:5206/#/reports/incidents/1/incident
- QA 발생보고서: http://127.0.0.1:5206/#/qa/reports/incidents/1/incident

사용자가 아래 안내된1~6번 브라우저 검증을 완료했다고 회신했다. 회신 범위로만 기록하며 역할별·항목별 세부 관찰을 따로 수집했다고 표현하지 않는다. 아래는 안내 범위의 기록이다:

1. 로그인 후 해당 역할 목록에서717을 검색하고 복수 필터·정렬·페이지 설정과 행 펼침·검색 입력/초점을 확인한다. 문서4종·표시 상태7개·역할별 전체 요약을 확인한다.
2. 개발자 도구 Network에서 현재 pending인 `/api/v1/incidents/events`가 하나인지 확인한다. 과거 완료/취소된 기록 행은 활성 연결로 세지 않는다. query·펼침 변경으로 연결이 늘지 않아야 한다.
3. 전역 `/api/v1/notifications/events`는 별도 한 연결이다. 알림 읽음을 실행하지 않고 목록 SSE와 분리돼 있는지 확인한다.
4. 발생보고서를 목록에서 열어717 식별자·완료·읽기 전용을 확인한다. 목록 이탈 시 incidents 연결이 닫히고 전역 notifications 연결은 별개로 유지돼야 한다. 상단 보고서 관리로 복귀하면 조건·펼침·복귀 문맥이 유지되고 incidents 연결은 하나만 새로 열린다.
5. 목록에서 Network Offline 후 창 초점/기존 인증 확인을 통해 오류 상태를 확인하고 온라인으로 돌린다. 일시 인증 실패 동안 보호 요청·스트림이 중단되고 동일 사용자 재확인 뒤 목록/요약·구독이 복구돼야 한다. 검색/필터/페이지/펼침 문맥을 확인한다. 실제 브라우저 복구·초점·스크롤은 앱이 관찰하지 않았다.
6. 다른 역할로 로그인/전환하여 이전 자료·연결·예약이 섞이지 않는지 확인한다. 같은 절차를 해당 역할 경로에서 확인한다. 실제 회신 범위만 완료로 기록한다.

업무 쓰기·승인·알림 읽음·Agent 실행으로 이벤트를 생성하지 않는다. 브라우저·Safari·Playwright를 앱이 실행/조작/촬영하거나 권한을 요청하지 않았다. 실제 업무 변경 후 자동 갱신은 별도 조율 전까지 미검증이다.


## 커밋 직전 검증본 대조

현재19파일은 저장된 검증본 해시와 모두 일치했다. 이후 변경은 이 문서의 사용자 확인 상태뿐이며 실행 코드·테스트는 그대로다. 기존 자동 검사 결과를 유지하고 전체 검사를 반복하지 않는다. 최종 index의19파일 내용을 검증본과 대조하고 index tree를 기록한 뒤 독립 기능 커밋·일반 push한다. 최종 SHA·tree·원격 일치 여부는 완료 보고를 따른다. 실제 업무 변경 후 새 이벤트·자동 갱신은 여전히 실서버 미검증이다.
