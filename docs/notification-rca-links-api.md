# RCA 알림의 실제 보고서 목적지 (#39 부분 작업)

Refs #39
Jira: SCRUM-92

## 범위와 고정 기준

B는 알림 진입만 구현한다. 고정 시작 SHA는 `7d59990a91f11e0a09da53b9bf25bcd5f2950b02`(#85 완료보고서 병합)이며 최초 fetch의 origin/develop과 일치했다. C의 RCA 보고서·조회·저장·제출·승인 코드를 가져오지 않는다. A 목록 action·D 계획/공정 조회·공통 인증/SSE/router·본문/업무 로직을 변경하지 않는다. 기존 B5246/5236과 보존 자료를 유지한다.

현재 고정 기준에는 C의 serverRcaReport·ServerRcaReport·전용 설정/정규화 모듈이 없다. generic 보고서 경계 화면만 있으므로 **독립 구현은 완료할 수 있으나 실제 RCA 보고서 화면 연결은 비활성**이다. real 설정을 주어도 C API가 없으면 기존 미연결 안내를 유지한다. 기본/real 빌드에 없는 C 파일의 정적 import를 추가하지 않는다.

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

## C 반영 후 확인 순서

1. 컨트롤타워 지정 SHA에서 C API·generic route의 real 화면 렌더링·역할 가드가 함께 반영됐는지 확인한다. 이 B 브랜치에서 추가 통합하지 않는다.
2. VITE_RCA_REPORT_API=real과 인증/알림 real을 명시한다. all을 사용하지 않는다.
3. 실제 GET 식별자·문서 available·서버 권한과 역할별 보고서 경로를 확인한다.
4. 지정 알림 한 건에 대한 읽음/클릭 허용을 별도 조율한 뒤 실제 화면 도착·목록 query/행 초점 복귀를 검증한다. 현재는 읽음/생성/미읽음 복원을 하지 않는다.
5. 목록 외 출발 복귀는 C 추가 계약 확정 후 별도 연결한다. 알림 방문으로 저장·제출·승인·RCA 실행을 하지 않는다.
