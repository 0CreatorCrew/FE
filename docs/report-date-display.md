# 평가 통합본의 보고서 날짜·시간 표시 보완

## 기준과 보존

작업본은 `/private/tmp/fe-capa-effectiveness-write-api`, 브랜치는 `feat/SCRUM-92-capa-effectiveness-write-api`다. HEAD `8db2a528da275c77471d3494191e375edeed9404`, MERGE_HEAD `4b1fa6180a8bb1b48550d4927ed75ebb66878edf`를 유지한다. 수정 전 index tree `712a1f435ce1ced189127820face189b90fb1713`와 추적 498파일 해시 일치를 확인했다. 당시 staged/unstaged/untracked는 128/0/0이었다.

이번 변경은 사용자 5198 확인 중 발견한 날짜 표시 보완이다. 기존 통합·문서 충돌 해결·READY/recoverable GET 조건·평가 owner 생성 세대·입력/저장/승인·QA 9 계약은 재구현하지 않는다. 이전 사용자 확인은 보완 필요 상태이며 수정본의 확인 완료로 간주하지 않는다. commit/push·추가 통합은 하지 않는다. 수정 후 새 해시/index tree는 외부 `/private/tmp/capa-report-date-display/verification.json`에 기록한다. 이전 검증 기록·해시는 이전 기준으로 보존한다.

## 공통 처리·역할별 적용

공통 `reportListDate`는 문자열 통과·OS 로컬 시간 표시였고, 실제 목록은 T를 공백으로 바꾸기만 했다. 새 작은 formatter `reportDateTime.js`를 만들고 기존 `reportListDate`는 이를 재사용한다. `reportDatePresentation.js`는 명시한 날짜 행 이름·RCA start/end fieldId·표 날짜 열에만 formatter를 적용한다. 의견·조치 내용·일반 본문에서 날짜처럼 보이는 문자열을 추측 변환하지 않는다.

| 보고서/위치 | 처리 |
|---|---|
| 발생보고서, 공정·QA | 공통 ReportEditor의 발생 기간·발견/보고·초기 조치 실시 일시, 잠긴 행·미리보기·이어서 보는 절·원문 |
| RCA 보고서, 공정·QA | 기존 공통 편집기/PDF 양식의 조사/시작/종료 일시와 rca.start/rca.end 필드, 잠긴 행·미리보기·원문 |
| CAPA 보고서, QA 및 공통 읽기 전용 미리보기 | 전용 CapaReportBody·capaReportRaw의 작성일·기한·상태 갱신/실제 완료일·평가 진행일시·평가 승인일 표시 |
| 완료보고서, QA 및 공통 읽기 전용 미리보기 | completionReportPresentation의 발생 기간·최초 발견·보고·조치 확인일, 원문·parts의 잠긴 값 |
| 관련 기록 모달/표 | 공통 ReportReadOnlyTable의 날짜 항목과 기한/상태 변경일/측정 시각 열, CA/PA 후속 배치 work_end |
| 공정·QA 보고서 목록 | 실제 사건 updated_at 표시와 기존 mock 문서 changed/updatedAt 표시. 요약 카드에는 날짜 칸이 없어 추가하지 않음 |

Raw/‘원문’은 API 원시 JSON 뷰가 아니라 보고서 본문의 Markdown 표현이므로 동일하게 표시한다. API 응답·원시 JSON 증거는 바꾸지 않는다. 실제 RCA 보고서의 `GET /rca/1/report` 원본은 조회했지만 현재 FE 실제 사건 보고서 라우트는 기존 ReportQueryBoundary 안내다. 이번에 RCA 실제 보고서 API/라우트를 새로 연결하지 않는다. 공통 기존 RCA 보고서 양식의 적용은 fixture로 검증하며 현재 717 RCA 결과 화면을 RCA 보고서 본문 확인으로 대신하지 않는다.

작성/수정/검토/승인/종결 메타데이터는 기존 표시 위치만 처리한다. 예를 들어 최상위 updated_at·승인 기록과 완료보고서 qa_review.written_at/qa_approved_at은 원본에 보존하고, 원래 없던 승인/종결 날짜 행을 추가하지 않는다. QA 의견 본문에 있는 임의 날짜는 의견으로 남긴다. 보고서 본문에 편집 가능한 datetime 전용 입력은 없으며 기존 textarea의 원래 값·이벤트는 그대로다. 날짜 값을 입력/저장 직렬화로 되돌리는 로직을 추가하지 않는다.

## 파싱 근거와 정책

로컬 BE `936af649a7b40f2f65002f72a5e4ebcd58899e9c`의 다음 계약을 읽기 전용으로 확인했다.

- `app/core/timezone.py`: 공장 기록·서버 시각의 DB TIMESTAMP는 tz 없는 KST 벽시계 값. `to_kst`는 naive를 KST로 해석한다.
- `app/schemas/base.py`: CustomModel은 datetime을 KST offset(+09:00)을 붙여 직렬화한다.
- incident/rca_report/capa/completion schema: 발생·조사·승인 일시는 datetime, CAPA written_date/due_date/status_updated_date/actual_done_date는 date다.

일반 Date.parse에 임의 문자열을 맡기지 않는다. 연·월·일/윤년·시·분·초·offset을 먼저 검사하고 명시적 Z/offset을 실제 시각으로 계산한 뒤 Intl.DateTimeFormat의 `timeZone: Asia/Seoul`, `hourCycle: h23`로 표시한다. OS 로컬 시간대는 사용하지 않는다. 형식은 `YYYY-MM-DD HH:mm`, 초/소수초는 반올림 없이 생략한다. 자정은 00:00이다.

- timezone 없는 보고서 datetime은 위 BE 계약에 따라 KST로 해석한다. 계약 미확인 zone 옵션은 누락 처리한다. 실제 이번 717 datetime은 +09:00 응답이었다.
- 날짜 전용 값은 날짜로 남기고 시간/시간대 변환을 붙이지 않는다.
- 기존 탭/PDF의 확인된 `YYYY.MM.DD HH:mm`, `YYYY-MM-DD HH:mm`, `YYYY년 M월 D일 HH:mm`과 주석·조치 ID/평가 승인 접두사를 처리한다. 축약 기간의 시각/월일은 확인된 같은 날짜/연도 문맥만 확장한다. 연도가 빠진 12월→1월 축약은 다음 해를 추측하지 않고 기록 없음으로 둔다.
- 기간의 양쪽 완전한 datetime은 독립 해석하고 양쪽 날짜를 모두 표시한다. 한쪽 누락은 그쪽만 기록 없음으로 표시한다.
- null/빈 값/잘못된 날짜·알 수 없는 timezone/지원하지 않는 형식은 기록 없음이다. 2월 30일·24:00·초 60 등을 자동 보정하지 않는다. `-00:00`은 offset 미확정이라 받아들이지 않는다. 현재 시각·epoch로 대체하지 않는다. 명시적으로 전달된 유효한 숫자 epoch만 기존 mock 저장 시각으로 처리한다.
- 임의 자유 서술·미확인 구문·시간대 해석을 복원하는 범용 자연어 파서는 아니다. 해당 입력 원본은 저장 자료에 남고 표시 한계는 이 문서로 보고한다.

## 원본·업무 상태 보존과 공유 접점

표시 함수는 row.v, 서버 응답, baseline, 승인 기록, 정렬 필드를 덮어쓰지 않는다. completion parts는 원래 행을 참조하며 별도 v만 표시용이다. 공통 편집기/CAPA 전용/표의 textarea :value와 edit/save 이벤트는 원본을 사용한다. API·router·auth/HTTP·평가 쓰기/QA 9 actions/data·기존 5198 평가 카드/높이/제목은 이전 검증 해시와 동일하다. 편집기/CAPA/공통 표 CSS도 동일하다.

컨트롤타워 공유 접점은 ReportEditor.vue, ReportReadOnlyTable.vue, CapaReportBody.vue, completionReportPresentation.js, capaReportLayout.js, reportListUi.js, incidentReports.js와 새 formatter/표시 어댑터다. B 발생/목록·C RCA·D CAPA/완료보고서와 후속 담당 브랜치가 이 파일을 통합할 때 표시/입력 분리를 보존해야 한다. 기존 notificationRow(mock)도 reportListDate를 가져가므로 그 날짜 구분자는 같은 표준 형식을 따른다. real 알림의 별도 상대일/오전오후 함수·읽음/이동/스트림 코드는 바꾸지 않는다.

## 이번 검사와 실제 717 대조

검사는 Node 22.16.0/npm 10.9.2 실제 package scripts로 최종 수정본에서 새로 실행했다. 이전 1,591개 결과를 수정본 결과로 대신하지 않는다. 최종 전체는 131파일·1,627개, 관련 회귀는 52파일·816개가 통과했다. 새 날짜 테스트 두 파일 36개는 전체/관련 수에 포함되므로 합산하지 않는다. lint 오류·경고 0, 기본/해당 real 빌드 통과이며 기존 api.js 청크 경고만 유지된다. 미해결 index/표식·공백·민감값 검사와 새 해시/tree는 외부 verification.json에 기록한다.

UTC Z/+09:00/다른 offset의 동일 시각, 날짜/월/연도 경계, 00:00, 초/소수초 생략, 기간/누락, invalid/날짜 전용/naive 정책, 기존 한국어·점 구분·주석·축약과 이중 변환, 네 보고서 매핑/본문, 실제 목록 원본, dirty/PATCH/승인 권한 보존을 검사한다. UTC·America/Los_Angeles·Asia/Seoul 자식 Node 프로세스에서도 같은 결과를 확인한다. 초기에 남아 있던 기존 점 구분 기대값을 새 요구 형식으로 바꾸고 원본 불변 검사를 유지했다. 테스트의 Node process import lint 오류와 신규 fixture의 RCA/CAPA 문서 구성 오류는 수정했다. 검증 기준을 낮추거나 업무 동작을 바꾸지 않는다. 기존 api.js 청크 경고는 구분해 유지한다.

5198 프록시의 pro/qa 인증과 717 발생/RCA 보고서/CAPA/완료보고서/평가·목록 GET은 200이며 모든 쓰기 권한은 불가다. 필요한 날짜 필드만 다음과 같이 대조했다. 이름·인증 자료는 보고하지 않는다.

| 원본 | 표시 |
|---|---|
| occurred_from: 2020-08-26T10:08:00+09:00 | 2020-08-26 10:08 |
| occurred_to/discovered_at: 2020-08-26T17:12:00+09:00 | 2020-08-26 17:12 |
| reported_at: 2020-08-26T17:30:00+09:00 | 2020-08-26 17:30 |
| 발생 기간 | 2020-08-26 10:08 ~ 2020-08-26 17:12 |
| CAPA 평가 approved_at: 2020-09-07T14:00:00+09:00 | 2020-09-07 14:00 |
| CAPA written_date: 2020-08-31 | 2020-08-31 |
| RCA started_at / ended_at | 2020-08-27 09:00 / 2020-08-28 15:00 |
| updated_at: 2020-09-08T11:00:00+09:00 | 2020-09-08 11:00 |

FE 변환 후 원본 JSON/읽기 전용/최종 승인 불가도 확인했다. 실제 저장/승인/알림 읽음·851 상태/진행 SSE·Agent·BE/DB·배포·브라우저는 실행하지 않았다. UI/UX와 실제 표시 높이는 사용자 재확인 대기다.

## 5198 재확인 순서

5198은 기존 PID 50079를 유지하며 HMR로 수정 소스를 제공한다. 서버/설정 재기동·변경 없이 실제 제공 formatter와 편집기 소스를 GET으로 대조했다. 기능 모드는 이전 통합본과 같다: 인증·목록·incidentReport·기존 D CAPA/QA 9·평가 두 쓰기 키 및 RCA 읽기 real, 수율/알림 mock. shared 사건의 실제 쓰기는 하지 않는다.

1. http://127.0.0.1:5198/#/login 에서 qa 로그인.
2. http://127.0.0.1:5198/#/qa/capa/incidents/1/completion 직접 진입·새로고침. 발생 기간 양쪽 날짜, 최초 발견 17:12, 보고 17:30을 확인한다. 편집기/원문/미리보기는 제공되는 탭 범위에서 같은 표시여야 한다. 기존 잠금에 따라 미리보기만 제공되는 경우 탭 동작을 바꾸지 않는다.
3. http://127.0.0.1:5198/#/qa/reports/incidents/1/incident 에서 같은 발생/발견/보고 일시를 확인한다. pro는 http://127.0.0.1:5198/#/reports/incidents/1/incident 를 사용한다.
4. http://127.0.0.1:5198/#/qa/capa/incidents/1/report 에서 작성일 2020-08-31은 날짜만, 평가 승인 2020-09-07 14:00은 분까지 표시되는지 확인한다. 실제 원문 T/Z/offset/초가 없어야 한다.
5. http://127.0.0.1:5198/#/qa/capa/incidents/1/evaluation 에서 기존 카드/본문 높이/품질 담당자 제목/읽기 전용·버튼 비활성을 재확인하고 조치 기록 모달의 기한·측정 시각을 확인한다.
6. http://127.0.0.1:5198/#/qa/reports (공정은 http://127.0.0.1:5198/#/reports)에서 최근 갱신이 같은 형식인지 확인한다. 목록 조건·복귀·일반 재진입을 확인한다.
7. 현재 실제 717 RCA 보고서 본문 UI는 미연동 안내이므로 새 경로를 약속하거나 851 분석으로 열지 않는다. 기존 RCA 보고서 공통 경로의 날짜 표시 적용은 자동 fixture 범위다. 실제 RCA 보고서 UI 확인은 그 연결 단위에서 별도 수행한다.

보고서/평가/QA 9의 실제 저장·승인·알림 클릭·분석/재실행은 하지 않는다. 수정 전 사용자 확인을 수정본 확인 완료로 간주하지 않는다. 재확인 회신 전 merge commit·push하지 않으며, 확인 후 새 tree/해시를 대조해 기존 허용 절차로 마무리한다.
