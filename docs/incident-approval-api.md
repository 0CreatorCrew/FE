# 발생보고서 최초 승인 API 연결

Refs #38
Jira: SCRUM-91

## 기준과 현재 상태

- FE 고정 기준/커밋 직전 HEAD: `ae732aa35b80a8b056cb2f973d04ac332d895f97` (#78).
- 작업본: `/private/tmp/fe-incident-approval-api`, `feat/SCRUM-91-incident-approval-api`. 사용자 조회 확인 회신에 따라 검증된 이번 범위만 선별 커밋·기능 브랜치 일반 push한다.
- BE 계약: `936af649a7b40f2f65002f72a5e4ebcd58899e9c`의 incidents 라우터·스키마·IncidentReportService와 중단 지시 전에 받은 실행 OpenAPI를 대조했다. 계약 차이는 없었다.
- A의 복구 완료 보고 후 일시 중단을 해제했다. 승인 전용 FE는 `/private/tmp/fe-incident-approval-api`, Vite PID `29966`, `127.0.0.1:5196`에서 실행 중이다. `/api` 프록시는 `http://127.0.0.1:8000`이다. 기존 SSE 작업본·5192 서버(PID `87449`)는 보존했다.
- 정상 인증·필요 GET 진단은 종료했고 두 진단 세션은 로그아웃했다. 진단용 SSE는 열지 않았다. 공유 BE·DB와 다른 담당 작업본은 수정하지 않았다. 사용자가 안내된 브라우저 조회 검증을 완료했다고 회신했다. 역할별·항목별 세부 관찰을 별도로 수집한 것은 아니며 기존 브라우저 세션 복원·알림 자동 재연결은 검증하지 않았다.
- 자동 검사와 사용자의 안내된 조회 화면 검증 완료 회신으로 기존 선택 commit·일반 push 조건이 충족됐다. C #76 → D #77 이후 develop 통합 시점은 별도 조율한다. PR은 초안만 제공한다.

## 구현

기존 IncidentReport·ReportEditor·승인 버튼 위치·다섯 절·보기 탭·목차·행·목록 복귀를 유지한다. 최초 승인은 공정 역할, 서버 can_approve=true, 승인 시각 없음, 현재 인증 확정 상태를 함께 요구한다. can_edit와 표시 상태 문자열로 승인 권한을 추론하지 않는다. QA는 읽기 전용이다. 이미 승인된 RCA 실패 사건의 can_approve=true는 재시작 권한일 수 있으므로 차단한다.

미저장 값은 기존 4절 initial_assessment PATCH 경로로 저장한다. 진행 중 저장을 공유하고, 그 사이 추가 입력(기존 값으로 되돌리는 경우 포함)이 남으면 보존한 채 승인을 멈춘다. 저장 후 승인 직전 GET으로 동일 사건·제품·배치·문서·현재 사용자·권한을 대조한다. 그 GET 동안 생긴 입력도 저장 없이 승인하지 않는다. POST 중에는 추가 입력과 쓰기를 잠그며 중복 클릭은 같은 Promise를 공유한다.

`POST /api/v1/incidents/{incident_id}/approve`에 본문 없이 실제 조회 사건 ID만 전송한다. 202와 필수 승인 정보·사건 ID·RCA run 형식을 확인한다. 배치·문서·알림 ID를 대용하지 않는다. 승인 202 사본의 approved_at·approver·updated_at·상태를 보존하고 후속 GET으로 갱신한다. GET 실패나 모순된 미승인 응답으로 확정된 승인을 되돌리지 않는다.

- rca가 있으면 승인 응답 당시 run.status를 표시한다. 202를 분석 완료로 표시하지 않는다.
- rca_error가 있으면 승인 유지와 RCA 자동 시작 실패를 구분한다.
- 별도 RCA 시작 POST, mock agent.start, flow.confirmed, mock 승인 저장을 실행하지 않는다. 현재 화면에 남고 기존 목록/대시보드 복귀를 사용한다.
- 422 missing_fields를 기존 오류 영역에 필드명으로 안내한다. 현재 편집 범위 밖 필드를 새로 편집 가능하게 하지 않는다.
- 401·403·404·409를 구분한다. rca_running 409를 이 요청의 성공으로 단정하지 않는다.
- 전송 후 통신·timeout·취소·5xx·성공 응답 해석 실패는 결과 불명확으로 잠그고 GET만 수행한다. GET으로 승인 기록을 읽어도 모르는 RCA 상태를 만들지 않는다. 권한·상태 오류도 이 화면에서 재승인하지 않으며 422만 값 확인 후 명시적 재시도가 가능하다.
- 오류 후 다시 불러오기·focus·인증 복구·재마운트는 POST를 자동 호출하지 않는다. 이 화면의 불확실 잠금은 메모리에만 있으며 다른 탭·새 마운트의 수동 호출까지 전역 차단하는 계약은 없다. BE idempotency/조건부 요청 계약은 추가하지 않았다.
- 사용자·사건·인증 세대 변경/로그아웃/화면 해제 후 늦은 응답과 후속 GET·목록 무효화를 폐기한다. 이전 사용자의 입력을 다음 사용자에게 복원하지 않는다. 입력은 현재 화면의 메모리에 보존하며 브라우저 종료·새로고침의 영구 초안 저장을 추가하지 않는다.

실제 승인 목록 갱신은 현재 사용자·사건 세대 확인 뒤 기존 reportListChanges를 사용한다. api.js의 기존 무조건 mutation 래퍼는 real 승인에만 적용하지 않아 늦은 승인 응답이 다른 사용자의 목록을 무효화하지 않게 한다. quiet 갱신·배열 query·검색·필터·정렬·페이지·초점과 기존 알림 SSE 구조를 변경하지 않는다. incidents SSE·실제 알림 문서 이동·CAPA 승인·재분석 기능은 추가하지 않는다.

대시보드는 기존 승인 비활성 상태를 유지하고, 상세 발생보고서에서 저장·권한을 확인한 뒤 승인하도록 기존 title 안내만 수정했다. 공통 http/auth/SSE/ReportEditor/router/목록/수율 코드는 변경하지 않았다. api.js와 incidentReportConfig는 공통 파일 통합 시 조율 대상이다.

## 자동 검증과 남은 실제 확인

Node 22.16.0 / npm 10.9.2, lockfile 기준 npm ci를 사용했다. 관련 8파일·119테스트, lint 오류·경고 0, 기본 빌드와 auth/notification/report-query real 및 monitoring,yieldHistory,incidentReport 모드 빌드가 통과했다. 빌드에는 기존 api.js 정적/동적 import 청크 안내가 남는다. 최종 전체 108파일·1,216테스트가 통과했다(47.61초). 모든 승인·PATCH 검증은 fixture/가짜 transport이며 실제 업무 쓰기 성공 자료가 아니다.

`git diff --check`, 의존성/lockfile 불변, ReportEditor·발생보고서 scoped style 불변, 공통 auth/http/SSE/router 불변, 빈 index와 변경 파일 비밀 패턴 없음도 확인했다. 이는 시각적 UI 일치나 브라우저 동작 검증이 아니다.

검증 범위: 본문 없는 실제 사건 경로·202·불완전 응답·timeout, 역할/권한 분리, 저장 실패와 추가 입력, 중복·경합, rca_error와 승인 유지, 422/권한/상태/rca_running, 결과 불명확과 GET만 재확인, 계정/사건/로그아웃/오프라인/해제 이후 늦은 응답·무효화 차단, real API의 mock 상태/Agent/RCA POST 미호출, 기존 GET/PATCH·navigation·배열 query·알림 SSE 회귀.

복구 후 승인 전용 FE5196 프록시를 통해 pro(person_id=7)·qa(person_id=8)의 정상 로그인204·인증 상태/내 정보200·목록/요약/제품200·발생보고서200·로그아웃204와 로그아웃 상태를 확인했다. 역할별 필요한 10요청만 사용했고 업무 쓰기는 0회다. 실제 incident_id=1 / Code 17 / Batch 717 / order_id=2 / 문서 INC-SIM-17-717 / 완료가 일치한다. 두 역할 모두 can_edit=false·can_approve=false이며 5절 본문을 실제 FE 매핑으로 읽었다. approved_at=2020-08-26T17:40:00+09:00, updated_at=2020-09-08T11:00:00+09:00이다. 717을 실제 승인 성공 자료로 사용하지 않는다.

실제 목록 검색 결과(717 검색 1건)에서 만든 공정·QA 문서 target과 serverIncidentBack을 검증했다. 검색·복수 표시 상태/유형/제품·정렬·페이지 조건·opened=incident:1 및 사용자별 reportQueryListFocus가 보존된다. 직접 상세 진입의 식별자 대조도 별도로 확인했다. 이는 실제 FE 모듈과 응답을 이용한 데이터 검증이며 사용자 화면의 클릭·스크롤·초점 복귀 관찰은 아니다. HTML·발생보고서 Vue 변환과 설정 모듈200, 실제 실행 모드도 확인했다. 비밀값은 출력/기록하지 않았다. 증거: `/private/tmp/app-b-approval-api-results.json`.

공개 실행 모드: VITE_AUTH_MODE=real, VITE_NOTIFICATION_API=real, VITE_REPORT_QUERY_MODE=real, VITE_API_REAL=monitoring,yieldHistory,incidentReport. 인증·실제 발생보고서·목록·수율·알림을 real로 선택했으며 all은 사용하지 않는다. 다른 미연동 업무와 RCA/CAPA 본문은 기존 mock/미연결 범위다. 새 터미널 인증 성공은 기존 브라우저 세션 복구의 증거가 아니며 자동 재연결은 별도 관찰 전 미확인이다.

사용자 확인은 아래 조회 범위만 안내한다. 업무 저장·승인·Agent 실행·알림 읽음은 안내하지 않는다. 브라우저·Safari·Playwright는 실행/조작하지 않았다.

실제 승인·RCA 자동 시작 성공은 미검증이다. A의 승인 가능한 사건 준비와 C의 실제 진행 수신 준비 후 컨트롤타워가 별도 조율해야 한다. 851/852 적재·상태 변경·RCA 재시도·알림 읽음·BE/DB 조작은 수행하지 않았다.

## C 연결 조건

B 단위의 고정 기준에서 `/reports/incidents/:incidentId/rca`는 미연결 안내이며 `/rca/:batch`는 mock 화면이다. 현재 C 통합본에는 `/rca/incidents/:incidentId`와 QA 대응 경로의 결과·6M·기존 실행 조회가 함께 있다. 승인 후 자동 이동을 새로 추가하지 않으며 mock 경로로 보내지 않는다.

전달 식별자는 실제 incident_id와 승인 응답의 rca.run.run_id(UUID)·run_no·status·started_at이다. run_no·배치 번호·알림 ID는 incident_id가 아니다. rca_error 또는 rca=null이면 실행 식별자를 만들지 않는다. 현재 C 통합본은 결과 GET `/api/v1/rca/{incident_id}`와 기존 실행 GET `/api/v1/rca/{incident_id}/events`를 유지하며 `/progress` 호출을 추가하지 않는다. 보고서 GET·승인 응답 당시 상태로 최신 진행을 단정하지 않는다. 이번 B 구현은 진행 구독이나 실제 C 라우팅을 추가하지 않는다.


## 사용자 조회 화면 확인 기록

아래는 사용자에게 안내한 조회 범위다. 사용자가 이 브라우저 조회 검증을 완료했다고 회신했으며 역할별·항목별 세부 관찰 결과를 따로 수집했다고 표현하지 않는다. 공유 계정 pro(공정/person_id=7), qa(품질/person_id=8)를 한 역할씩 사용하는 조건이었다. 비밀번호는 이 문서에 기록하지 않는다.

- 로그인: http://127.0.0.1:5196/#/login
- 공정 직접 상세: http://127.0.0.1:5196/#/reports/incidents/1/incident?code=17&batch=717&docNo=INC-SIM-17-717
- QA 직접 상세: http://127.0.0.1:5196/#/qa/reports/incidents/1/incident?code=17&batch=717&docNo=INC-SIM-17-717
- 공정 목록: http://127.0.0.1:5196/#/reports?q=717&product_code=17&sort=batch&order=asc&limit=50&offset=0
- QA 목록: http://127.0.0.1:5196/#/qa/reports?q=717&product_code=17&sort=batch&order=asc&limit=50&offset=0

1. pro로 로그인하고 공정 직접 상세에서 사건1·Code17·Batch717·문서번호·완료·다섯 절 실제 본문을 확인한다. 기존 목차/보기 탭/행/헤더 배치가 유지되고 편집과 승인이 열리지 않아야 한다. 이미 승인된 완료 사건이라 승인 버튼은 숨겨진다. 직접 URL은 본문·식별자 확인이며 목록 복귀 검증을 대신하지 않는다.
2. 공정 목록 URL에서 조건과 717 행을 확인하고 펼친 뒤 발생보고서를 연다. 상단 ‘보고서 관리’로 복귀하여 검색·제품·정렬·페이지 크기/offset과 행 펼침이 유지되는지 확인한다. 기존 행으로 초점이 복귀하는지도 확인한다. 필요하면 복수 제품/표시 상태/유형을 선택한 뒤 같은 왕복을 확인한다.
3. qa로 전환하여 QA 직접 상세와 QA 목록에서 각각 같은 조회·왕복을 확인한다. QA도 읽기 전용이며 승인 버튼이 없어야 한다.

커밋 직전 검증 상태: 자동 검사·실제 조회 완료 / 사용자의 안내된 브라우저 조회 검증 완료 회신 수신 / 실제 업무 쓰기 미실행. 검증본과 index tree를 대조한 뒤 허용된 선택 commit·기능 브랜치 일반 push를 진행한다. 최종 SHA·tree·push 결과는 완료 보고를 따른다.


## 변경 파일과 검증본

- 소스 7개: src/api.js, src/incidentApproval.js, src/incidentReportApi.js, src/incidentReportConfig.js, src/incidentReportData.js, src/incidentReportState.js, src/views/IncidentReport.vue.
- 테스트/fixture 6개: src/api.incidentReport.test.js, src/api.serverIncident.test.js, src/incidentApproval.test.js, src/incidentApprovalState.test.js, src/incidentReportConfig.test.js, tools/fixtures/incidentReport.js.
- 문서 4개: AGENTS.md, README.md, docs/incident-report-api.md, docs/incident-approval-api.md.

재개 시 저장된 검증본의 17개 파일·HEAD·브랜치와 모두 일치했다. 이후 변경은 이 실행/조회 기록 문서뿐이며 소스·테스트는 동일하다. 따라서 기존 자동 검사 결과를 유지하고 전체 검사를 반복하지 않았다. 이번 사용자 확인 회신 뒤에는 문서의 확인 상태만 갱신한다. 소스·테스트는 그대로 유지하며 commit 전 최종 검증본과 index 일치·무관한 변경·비밀값을 다시 확인한다.

부분 PR 초안: `/private/tmp/app-b-approval-pr-draft.md`. PR 생성/수정/병합은 수행하지 않았다.
