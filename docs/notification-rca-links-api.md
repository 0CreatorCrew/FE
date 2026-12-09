# RCA 알림의 실제 보고서 목적지 (#39 부분 작업)

Refs #39
Jira: SCRUM-92

## 독립 구현 당시 범위와 고정 기준

B는 알림 진입만 구현한다. 고정 시작 SHA는 `7d59990a91f11e0a09da53b9bf25bcd5f2950b02`(#85 완료보고서 병합)이며 최초 fetch의 origin/develop과 일치했다. C의 RCA 보고서·조회·저장·제출·승인 코드를 가져오지 않는다. A 목록 action·D 계획/공정 조회·공통 인증/SSE/router·본문/업무 로직을 변경하지 않는다. 기존 B5246/5236과 보존 자료를 유지한다.

독립 구현 시작 기준에는 C의 serverRcaReport·ServerRcaReport·전용 설정/정규화 모듈이 없다. generic 보고서 경계 화면만 있으므로 **독립 구현은 완료할 수 있으나 실제 RCA 보고서 화면 연결은 비활성**이다. real 설정을 주어도 C API가 없으면 기존 미연결 안내를 유지한다. 기본/real 빌드에 없는 C 파일의 정적 import를 추가하지 않는다.

## 확인한 C 계약 (읽기 전용)

확인 소스: `/Users/kyj/Documents/skala-worktrees/fe-rca-qa-approve-api-recovery`의 api.js, rcaReportConfig/Api/Data/Navigation.js, reportQueryNavigation.js, router.js, ReportQueryBoundary.vue, ServerRcaReport.vue 및 docs/rca-report-edit-api.md. 확인 시 HEAD는 `66af12dcb6da3c3f9f12250c9d00e230b8a3b862`, MERGE_HEAD는 `85d425483cf15a9b47c390f4ecac835ccc544c4b`였다. C 작업본에는 미커밋 통합·표시 보정(staged49/unstaged6/untracked4)이 있다. 이를 병합된 C 구현이나 확정된 후속 통합 SHA로 간주하지 않는다. 확인 파일 해시는 제품 저장소 밖의 이번 검증 자료에 기록했다.

- 공정 `/reports/incidents/:incidentId/rca`, QA `/qa/reports/incidents/:incidentId/rca`.
- `VITE_RCA_REPORT_API=real`은 결과/6M/진행용 VITE_RCA_READ_API 및 기존 VITE_API_REAL과 별개다.
- C는 기존 `serverReport` generic route에서 `ReportQueryBoundary.vue`가 real 모드+kind=rca일 때 실제 ServerRcaReport를 렌더링한다. QA meta와 기존 role guard를 사용한다.
- `api.serverRcaReport({ incidentId, incidentNo?, code?, batch?, docNo?, rcaId? }, { signal })`은 전용 GET의 정규화 보고서를 반환한다.
- 정규화 식별자: realRcaReport, incidentId, incidentNo, rcaId, docNo, code, batch. 원본 DTO는 serverRcaReport에 보존되며 documents에서 kind=rca/available/document_no를 확인할 수 있다.
- 선택 query code/batch/docNo/rcaId는 실제 응답과 일치해야 한다. 알림/RCA/배치 ID를 incidentId로 대신 쓰지 않는다.

## B 활성화·식별자 검사

notificationNavigation의 수신자·현재 역할·배치 card·주문·공정·사건 목록 대조를 재사용한다. 읽음 응답의 갱신 target과 중복/인증/패널/취소 경계는 기존 알림 center/capture를 그대로 사용한다.

RCA 분기는 report=rca에서만 동작한다. real 모드·C 함수 존재를 먼저 확인하고, 실제 사건을 찾은 뒤 C generic route의 정확한 path/params·serverReport meta·역할·컴포넌트·redirect 여부를 확인한 후 전용 API를 부른다. resolve가 값을 반환했다는 사실만으로 활성화하지 않는다. 응답 후에도 route 계약을 재확인한다. C가 향후 route 계약을 바꾸면 B를 재검토하며, 미확인 route나 mock/결과/6M/진행 화면으로 우회하지 않는다.

GET은 실제 incidentId와 사건번호·제품·배치 기대값을 전달한다. 정규화/원본 양쪽의 사건·RCA ID·문서번호·제품·배치와 boolean 권한·유일한 RCA 문서·available=true를 대조한다. 권한은 방문에 의해 변경하지 않는다. 403/404·unavailable·없는 route는 기존 미연결 안내, 401/기타 HTTP/응답 식별자 오류는 기존 오류 흐름으로 처리한다. 별도 직접 fetch나 업무 API를 추가하지 않는다.

## C가 지원하는 복귀와 한계

목록 출발에서만 C의 기존 `history.state.reportQueryTarget`을 전달한다. personId/incidentId/kind=rca/incidentNo/productCode/batchNo/documentNo 및 역할별 목록 returnTo를 사용한다. 배열 query는 복사하고 C의 기존 reportQueryReference/reportQueryBack이 검색·복수 필터·정렬·페이지·opened와 reportQueryListFocus를 복원한다.

**목록 외 알림 출발은 일반 이전 화면 복귀가 미지원**이다. C의 rcaReportOrigin은 실제 RCA 결과 경로 전용이고 notificationDocumentOrigin은 현재 RCA 화면이 소비하지 않는다. B는 이를 임의로 만들지 않고 state={}로 직접 문서 진입 계약을 사용하며 C의 역할별 목록 fallback을 유지한다. 일반 알림 출발 경로/query로 돌아가려면 C가 사용자·역할·사건·제품/배치를 검증하는 추가 소비 계약을 제공해야 한다. 이 확장은 이번 B 범위에 구현하지 않는다.

## BE 대조·검증 구분

BE 고정 `936af649a7b40f2f65002f72a5e4ebcd58899e9c`의 notification schema와 rca router/schema/service를 대조했다. NotificationTarget의 report=rca와 incident_id를 사용하며 GET `/api/v1/rca/{incident_id}/report`는 인증 사용자 프로필을 받아 RcaReportResponse를 반환한다. 사건/보고서 미생성은404다. documents는 workflow 문서 메타데이터이며 편집·제출·승인 권한과 분리한다. 저장/제출/승인은 별도 경로이고 B에서 호출하지 않는다.

2026-12-09 19:55:03 KST 분리된 pro(person7/공정)·qa(person8/품질) 진단 인증 후 BE8000 GET `/api/v1/rca/1/report`가 모두200이었다. 사건1/INC-SIM-17-717, Code17/Batch717, rca_id=1/RCA-SIM-17-717, 문서 available=true, 완료·can_edit/can_submit/can_approve=false를 확인했다. 진단 인증 세션만 종료했다. 이 GET은 실제 C 화면이나 알림 클릭 성공의 증거가 아니다.

자동 검사는 C 계약을 주입한 fixture 성공과 C 미반영 비활성을 구분한다. 갱신된 target·ID 대조·available/권한/오류·모드/함수/route 부재·목록 state·중복/읽음 실패/이동 실패·취소/계정/역할/세대/오프라인·기존 incident/QA3종·건수/SSE/인증 복구를 검사한다. 모든 fixture 읽음/업무 대역은 실서버 요청과 별개다.

실제 읽음 POST·알림 클릭/문서 이동 결합·C 통합 후 화면/복귀·활성 문서 UI·배포는 미검증이다. 실제 업무 PATCH·승인·RCA 시작·Agent·진단 events·BE/DB 변경·브라우저 조작은 하지 않는다. 사용자 지시에 따라 C 미반영/화면 확인 대기를 독립 구현의 commit/push 조건으로 추가하지 않는다. 새 PR은 생성하지 않고 부분 초안만 제공한다.

## 독립 구현 당시 C 반영 후 확인 계획 (현재 결과는 아래)

1. 컨트롤타워 지정 SHA에서 C API·generic route의 real 화면 렌더링·역할 가드가 함께 반영됐는지 확인한다. 이 B 브랜치에서 추가 통합하지 않는다.
2. VITE_RCA_REPORT_API=real과 인증/알림 real을 명시한다. all을 사용하지 않는다.
3. 실제 GET 식별자·문서 available·서버 권한과 역할별 보고서 경로를 확인한다.
4. 지정 알림 한 건에 대한 읽음/클릭 허용을 별도 조율한 뒤 실제 화면 도착·목록 query/행 초점 복귀를 검증한다. 현재는 읽음/생성/미읽음 복원을 하지 않는다.
5. 목록 외 출발 복귀는 C 추가 계약 확정 후 별도 연결한다. 알림 방문으로 저장·제출·승인·RCA 실행을 하지 않는다.


## nullable step_no 후속 보정

고정 BE `936af649a7b40f2f65002f72a5e4ebcd58899e9c`에서 NotificationTarget.step_no와 Notification.step_no 저장 모델은 nullable이다. to_item은 조회 step_no를 그대로 전달하고 목록 list_for와 읽음 mark_read 응답이 같은 변환을 사용한다. nullable은 필드 생략·문자열·잘못된 숫자를 허용한다는 뜻이 아니다. FE notificationData는 명시적 null만 이미 수용하므로 이 변환기는 수정하지 않았다.

생성/관계의 구분:
- 수율 생성 YieldEventRequest.step_no는 int이며 get_step(order_id,step_no) 검증 뒤 요청 값을 저장한다.
- 진행 알림 notify_report는 사건의 int step_no를 저장한다. 저장 모델이 nullable이라는 이유만으로 이 정상 생성 경로가 null을 만든다고 단정하지 않는다.
- repository의 target incident_id는 notification의 order_id/step_no와 사건을 비교하는 scalar 조회다. 같은 배치/공정에 사건 하나라는 제약은 없으며, BE는 유형 우선/최신 순으로 한 건을 반환한다.
- 공정 null에서는 이 SQL equality가 사건을 확정할 근거가 되지 않는다. 수신자·batch·order·process_name만으로 특정 사건을 추가 확정할 계약도 확인하지 못했다.

B 공통 알림 이동의 최소 보정:
1. 확정된 양의 정수 incident_id + step_no=null: 현재 사용자의 사건 목록에서 해당 ID만 찾고 주문·제품·배치를 대조한다. 선택된 실제 사건의 공정 번호도 양의 정수인지 확인한다. 알림에 공정 비교값이 없는 것만 허용하며 사건·문서·권한·available 검사는 그대로 수행한다. 다른 사건/배치 ID를 대신 사용하지 않는다.
2. step_no가 있으면 기존 양의 정수와 사건 공정 일치를 유지한다.
3. incident_id와 step_no가 모두 null이면 추가 관계 근거가 부족하므로 기존 미연결 안내를 유지한다. 검색 결과가 우연히 하나여도 사건을 선택하지 않으며 불필요한 배치/사건/문서 GET을 시작하지 않는다.
4. 필드 누락(undefined)·0·음수·소수·NaN·문자열은 null과 구분해 기존 식별자 오류로 처리한다.

2026-12-09 20:07:32 KST BE8000의 현재 pro·qa 목록 GET(limit200)에서 pro3건/qa4건을 확인했다. 두 응답 모두 다음 페이지 cursor가 없었고, 확인한 7건의 step_no는 모두3으로 **실제 null 반환은 관찰하지 못했다**. 정상 진단 인증/목록 GET과 진단 세션 종료만 수행했다. null 알림 생성·DB 수정·실제 읽음 POST는 하지 않았다.

null+확정 사건의 이동, null+미확정 안내, 잘못된 값·후보/문서/권한 오류·갱신된 읽음 target·중복/취소/늦은 응답·기존 5종 목적지는 BE 스키마 근거 fixture다. 실제 null 읽음 응답이나 실서버 null 알림 클릭 성공으로 보고하지 않는다. C 미반영의 RCA 비활성·모드/함수/route 게이트와 목록 외 C 복귀 미지원 조건은 그대로다. C 통합 후 실제 화면/목록 복귀와 실제 읽음/클릭 결합은 별도 확인이 필요하다.


## #88 고정 develop 결합 검증 (2026-12-09)

위 C 미반영·비활성 설명은 독립 구현 당시 기록이다. B HEAD `33dfe8bc8848cf24dda43ea6dcb8e080b5091ac0`에 고정 develop `21532f969bbe58152837b6776a5cad3611f9dff6`을 no-commit/no-ff로 통합했다. 시작 fetch의 origin/develop은 이 고정 SHA와 일치하며 #85 완료보고서·#86 목록 문서 연결·#88 C RCA 보고서를 포함한다. #88 병합 후 CI/Secret Scan 성공은 컨트롤타워 전달값이며 이번 기능 HEAD 검사와 별개다. 다른 후속 브랜치를 추가 통합하지 않는다.

실제 로컬 merge의 충돌은 0파일·0블록이었다. 기존 B nullable 처리와 RCA 목적지 로직이 C 계약과 맞아 제품 실행 코드의 추가 호환 수정은 필요하지 않았다. 추가 변경은 이 문서·README/AGENTS의 현재 지원 상태와 notificationRcaNavigation.test.js의 통합 회귀다. 유입된 develop 변경을 B 신규 구현량으로 계산하지 않는다.

### 실제 C 선택·HTTP·복귀 계약

- api.js의 serverRcaReport는 VITE_RCA_REPORT_API=real에서 실제 구현을 선택하고 인증 READY·역할·사용자·복구 상태를 확인한다. 함수 존재만으로 real 지원을 판단하지 않는다.
- rcaReportApi.js는 실제 incident_id로 `/rca/{incident_id}/report`를 조회하며 http.js의 `/api/v1` 앞머리를 거친 최종 요청은 **GET /api/v1/rca/{incident_id}/report**다. B의 직접 fetch 우회는 없다.
- C 정규화 응답의 realRcaReport·incidentId·incidentNo·rcaId·docNo·code·batch와 원본 serverRcaReport의 식별자·권한·유일한 RCA document/available을 대조한다. B의 null 공정+확정 사건 허용과 공정/사건 모두 null 차단은 유지한다.
- 실제 router의 serverReport/qa meta와 공정·QA 사건 보고서 경로를 확인하고 ReportQueryBoundary가 real 모드에서 ServerRcaReport를 선택하는 것을 소스로 대조했다. 결과·6M·진행 화면으로 우회하지 않는다.
- 목록 출발은 C가 소비하는 reportQueryTarget만 전달한다. 실제 rcaReportRouteIdentity·serverRcaReportBack·reportQueryBack으로 검색·배열 query·페이지·opened·사용자별 행 초점을 검사했다. 다른 사용자에게 이 문맥을 넘기지 않는다.
- 목록 외 출발은 C의 역할별 기존 목록 fallback을 사용한다. notificationDocumentOrigin이나 결과 화면 전용 rcaReportOrigin을 임의로 만들어 일반 출발 복귀처럼 처리하지 않는다.

### 새 결합본 자동 검사

Node 22.16.0·기존 lockfile의 npm ci 후 관련 7파일·160테스트, 전체 149파일·2,060테스트, lint 오류/경고 0, 기본 빌드와 선택 real 빌드가 통과했다. 이전 1,825개 결과를 재사용하지 않았다. 기존 api.js 정적/동적 import 병용 안내는 남지만 빌드는 성공했다.

새 통합 회귀 16개는 C의 실제 api.js·HTTP 도우미·정규화·router·복귀 helper를 사용하고 transport만 fixture로 대체한다. 공정/QA와 null/양의 공정, 최종 GET 경로·본문 없음·credentials, 권한/available/문서·제품·배치·사건 불일치, 모드 off의 함수 존재, 401/403/404, 취소와 실제 abort 전달, 목록 외 역할별 fallback을 검사한다. 기존 회귀는 함수/route 부재·미확정 사건·잘못된 값·중복·읽음 실패·늦은 응답·계정/역할·기존 목적지·건수/SSE/인증과 #85/#86을 포함한다. 최초 시험의 AbortSignal 객체 동일성 기대는 HTTP의 timeout 병합 계약에 맞게 동작 검증으로 수정했으며 제품 코드는 변경하지 않았다.

고정 develop과 비교해 C API/라우트/화면/업무 모듈, 공통 편집기·표·근거·표시, A 목록 연결, #85 완료보고서 저장/종결 모듈의 내용을 보존했다. C 보고서 화면의 기존 사용자 확인은 그 변경 없는 화면 범위에 한해 재사용하며, 이번 알림 진입·복귀나 실제 클릭 확인으로 확대하지 않는다.

### 전용 FE·허용된 실제 조회

전용 FE는 이 비임시 작업본의 5256에서 제공한다. 인증·알림·목록·RCA 보고서는 real이며 VITE_RCA_REPORT_API=real, VITE_RCA_READ_API=real을 개별 선택한다. VITE_API_REAL은 monitoring/yieldHistory/incidentReport와 기존 CAPA·평가·완료보고서의 개별 키를 사용하며 all은 사용하지 않는다. `/api` 프록시는 공유 BE8000이다. 기존 B5236/5246과 다른 서버·작업본은 변경하지 않았다.

2026-12-09 **20:52:44.950~20:52:45.074 KST**, 5256 프록시를 통한 별도 진단 세션에서 pro(person7/공정)·qa(person8/품질)의 정상 인증, 알림 목록/전체 미읽음 수와 **GET /api/v1/rca/1/report 200**을 확인했다. 사건1/INC-SIM-17-717·Code17/Batch717·rca_id1/RCA-SIM-17-717·완료·RCA 문서 available=true와 edit/submit/approve=false가 양쪽에서 일치했다. 진단 세션만 정상 종료했으며 브라우저 사용자 세션과 분리했다.

pro의 전체 미읽음은 0이며 717 RCA 알림은 없었다. qa는 전체 미읽음 2, 717 RCA 알림 ID3(수신자8, 이미 읽음, read_at=2020-08-28T16:00:00+09:00)이 있었다. target은 report=rca·incident_id1·order_id2·batch717·step3이다. 문서 GET과 incident/batch/report 및 RCA 문서 관계를 대조했다. 이번 허용 범위 밖의 batch card/사건 목록 GET은 수행하지 않아 order/step의 전체 실서버 조회 연결은 fixture 검증과 구분한다. 알림 목록에 포함된 851 RCA 알림을 이유로 851 보고서 GET을 호출하지 않았다.

확보한 실제 717 DTO도 변경 없이 C의 read 정규화에 재생해 식별자·권한·문서 보존을 확인했다. 이는 저장된 응답을 transport 대역으로 전달한 검증이며 추가 HTTP나 사용자 화면 관찰이 아니다. 실제 응답의 step_no=null은 이번에도 관찰하지 못했으며 null 조합은 BE 스키마 근거 fixture다.

### 실행 URL·남은 확인

- 로그인: http://127.0.0.1:5256/#/login
- 공정 717: http://127.0.0.1:5256/#/reports/incidents/1/rca?code=17&batch=717&docNo=RCA-SIM-17-717&rcaId=1
- QA 717: http://127.0.0.1:5256/#/qa/reports/incidents/1/rca?code=17&batch=717&docNo=RCA-SIM-17-717&rcaId=1

C 화면의 직접 조회를 일괄 재요청하지 않는다. 이번 실제 화면 도착·복귀·알림 클릭/읽음/이동 결합은 사용자에게 새로 관찰받지 않았으므로 미검증이다. 선택적인 쓰기 없는 확인은 해당 역할의 직접 URL과 기존 목록 복귀까지만 가능하며 목록 출발 state·실제 알림 클릭의 증거가 되지 않는다. 실제 알림 클릭은 읽음 쓰기와 구분해 별도 조율해야 하며 이번에 안내하거나 실행하지 않는다. 알림/업무 버튼을 조작하지 않는다.

실제 읽음 POST·업무 PATCH·저장·제출·승인·Agent·RCA 실행/events·알림 생성·BE/DB 변경·브라우저 조작은 하지 않았다. 이번 지시의 자동 검사·허용 조회 후 merge commit/일반 push 권한을 적용하며 별도 사용자 확인 대기를 추가하지 않는다. PR은 초안만 제공하고 생성·수정·병합·댓글은 하지 않는다.
