# QA 알림의 CAPA·유효성 평가·완료보고서 연결

Refs #39
Jira: SCRUM-92

> 이 문서는 B 단독 브랜치의 구현·원복본 검증 기록이다. 고정 develop 통합본의 현재 상태·새 검증·사용자 확인 조건은 [PR84 통합 기록](notification-capa-pr84-integration.md)을 따른다.

## 기준과 범위

- worktree `/private/tmp/fe-notification-capa-links-api`, branch `feat/SCRUM-92-notification-capa-links-api`, 고정 시작 HEAD `4b1fa6180a8bb1b48550d4927ed75ebb66878edf` (#77 병합).
- #81 통합본 pro 알림 ID4의 실제 읽음·발생보고서 이동·목록 복귀는 사용자 전달에 따라 완료로 기록한다. 해당 검증본에는 추가 변경·commit을 하지 않는다.
- 고정 기준에 포함된 D의 CAPA·평가·완료 GET과 화면을 재사용한다. 이 문서의 신규 범위는 알림 목적지 결정·식별자 대조·사용자별 복귀다. D 미병합 평가/계획/완료 쓰기는 가져오지 않았다.
- BE 계약 `936af649a7b40f2f65002f72a5e4ebcd58899e9c`의 실제 라우터·스키마·report_workflow와 대조했다. 공유 BE·DB·설정·기존 서버·C/D 작업본은 변경하지 않았다.

## 역할·문서별 지원

| report | QA 실제 목적지 | 실제 GET (/api/v1) | 공정 역할 |
|---|---|---|---|
| incident | /qa/reports/incidents/{incident_id}/incident | /incidents/{incident_id}/report | 기존 /reports/incidents/{incident_id}/incident 보존 |
| capa | /qa/capa/incidents/{incident_id}/report | /capa/{incident_id} | 미연결 안내 유지 |
| effectiveness | /qa/capa/incidents/{incident_id}/evaluation | /capa/{incident_id}/effectiveness | 미연결 안내 유지 |
| completion | /qa/capa/incidents/{incident_id}/completion | /completion/{incident_id} | 미연결 안내 유지 |
| rca | 실제 보고서 미연결 안내 유지 | 이 단위에서 추가하지 않음 | 기존 안내 유지 |

평가는 서버의 documents.effectiveness가 available일 때 CAPA 번호를 문서번호로 사용한다. CAPA는 capa_no, 완료는 completion_no와 본문 및 documents의 번호를 대조한다. 목록은 기존 문서 4종을 보존하며 평가 문서를 추가하지 않는다. RCA 결과·근거·진행 화면으로 보고서를 대체하지 않는다.

## 이동·읽음·복귀 계약

- 기존 center와 notificationState의 읽음·중복 entry·취소·순서 역전·SSE replay·미읽음 건수 처리를 재사용한다. 미읽음은 읽음 응답의 갱신 target.report/incident_id, 이미 읽음은 기존 GET 재확인의 최신 target으로 결정한다.
- notification_id는 읽음 요청의 식별자다. 배치·order_id·알림 ID를 사건 ID로 대신하지 않는다. 기존 batch card와 incidents 전체 페이지에서 제품·배치·order·step·실제 사건 관계를 대조한다. null 사건은 단일 관계일 때만 해소한다.
- QA 세 문서의 실제 API 변환기가 real·incident_id·문서 스키마를 확인한다. navigation은 제품·배치·종류·문서번호·documents.available·권한 필드와 실제 route metadata를 추가 대조한다. CAPA plan.incident_no와 완료 basic.linked_documents의 incident 문서번호도 확인한다.
- 403·404·unavailable·미지원 route는 기존 미연결 안내, 불일치는 기존 오류 처리로 남긴다. 실제 실패를 mock 성공으로 대체하지 않는다. 인증 401·그 밖 조회 오류는 기존 오류 경계로 전달한다.
- 사용자·역할·인증 세대·패널·출발 경로를 기존 capture가 검증하며 GET 취소·늦은 응답·push 직전 경계를 보존한다. 이동 실패는 읽음·입력·패널을 보존하고 읽음을 되돌리지 않는다.
- 새 `notificationDocumentOrigin`은 personId·role·incidentId·제품·배치·문서종류·출발 path·배열 query 사본을 담는다. QA 세 화면의 기존 breadcrumb 계산에서 우선 사용하며 현재 사용자/역할·사건·제품·배치를 재확인한다. 다른 계정·역할·사건이면 query 없이 QA 목록으로 복귀한다. 목록 복귀는 기존 reportQueryListFocus를 전달한다.
- 공통 접점은 사전 보고 후 최소 변경했다: capaFinalReportNavigation의 context 전달 키 추가, QaCapaReport/QaCompletionReport의 breadcrumb·fromDashboard 계산, QaCapaEvaluation의 breadcrumb 계산. 기존 본문·template/style·저장/승인/평가/종결 로직·API/router/auth/SSE는 수정하지 않았다. 알림에서 진입한 내역이 없으면 D의 기존 복귀 동작을 유지한다.
- 방문 자체는 쓰기를 발생시키지 않는다. 기존 real 화면의 조회 composable만 실행하며 기존 업무 버튼은 그대로다. 알림 수신/방문으로 편집·승인 권한을 부여하지 않는다.

## 실행 모드

전용 FE 포트 5236, cwd는 위 worktree. `/api` 프록시는 `http://127.0.0.1:8000`.

```
VITE_AUTH_MODE=real
VITE_NOTIFICATION_API=real
VITE_REPORT_QUERY_MODE=real
VITE_API_REAL=monitoring,yieldHistory,incidentReport,capaReport,capaEffectiveness,capaActions,capaAction,completionReport
```

`all`을 사용하지 않는다. 인증·알림 HTTP/SSE·목록/요약·발생보고서·QA 세 문서/조치 조회는 real이다. capaActions/capaAction은 D의 평가 내 조치 이행 기록 조회에 필요하다. 승인 real 키는 이 조회 실행에 추가하지 않았다. D의 미병합 쓰기·기타 업무는 이 설정으로 활성화하지 않는다.

## 실제 GET 확인

2026-12-09 pro 15:19:55.734169 KST / qa 15:19:55.840730 KST, 별도 진단 세션으로 FE5236 프록시를 사용했다.

- pro person7 공정 엔지니어, qa person8 품질 담당자 정상 인증과 내 정보 확인.
- 두 계정의 알림 목록·전체 미읽음 GET 200. pro0 / qa2. QA 현재 알림 종류는 incident/rca뿐으로 CAPA·평가·완료 대상은 없었다. 새 알림을 만들거나 읽음을 변경하지 않았다.
- 사건1 / INC-SIM-17-717 / Code17 / Batch717 / order_id2 / step_no3 일치.
- 사건1의 발생보고서·CAPA·평가·완료 GET 모두 양쪽 200. CAPA/평가 문서번호 CAPA-SIM-17-717, 완료 CR-SIM-17-717. documents.available=true, status=완료, can_edit=false·can_approve=false, missing_fields=[]. CAPA can_approve_report=false.
- API상 pro도 문서 조회가 가능하지만 신규 세 목적지는 QA 전용이므로 공정을 보내지 않는다.
- auth/login·logout 외 실제 POST0, 읽음 POST0·업무 PATCH0·Agent0·진단 SSE0. 별도 세션 정상 로그아웃, 사용자 브라우저 세션 접근 없음. 커밋 밖 근거 `/private/tmp/app-b-capa-links-get.json`.
- 일반 GET은 문서 생성·식별자·권한 확인이다. 읽음 응답과 실제 브라우저 이동 결합을 확인한 것은 아니다.

## 자동 검사 및 사용자 확인 상태

Node22.16.0/npm10.9.2에서 lockfile 기준 npm ci 후 최초 관련8파일·158테스트와 전체128파일·1,543테스트가 통과했다. 사용자 요청으로 CAPA 후속 표시 보완을 원복한 뒤 최초11파일 검증본과 내용 해시가 모두 일치함을 확인했다. 원복 후 관련7파일·116테스트, lint 오류·경고0, 기본/해당 real 빌드·diff 검사를 다시 통과했다. 전체1,543테스트는 동일 최초 검증본의 기존 결과이며 원복 후 전체를 재실행한 결과로 표현하지 않는다. 기존 api.js 정적/동적 import 청크 안내는 남는다. 이후 사용자가 원복본의 안내된 브라우저 조회 확인을 완료했고 문제가 없었다고 회신했다. 역할별·항목별 세부 관찰을 별도로 수집했다고 확대하지 않는다. 실제 QA 알림 클릭·읽음·문서 이동 결합은 fixture/transport 검증이며 실서버 미검증이다. 소스·테스트가 사용자 확인본과 같으므로 전체 검사를 반복하지 않고 문서 상태만 갱신한 뒤 이번 범위만 선별 commit·일반 push한다.

## 쓰기 없는 사용자 확인 절차

기존 공유 계정 qa(person8, 품질 담당자)와 기존 비밀번호를 사용한다. 비밀번호를 문서/보고에 남기지 않는다.

- 로그인: http://127.0.0.1:5236/#/login
- CAPA: http://127.0.0.1:5236/#/qa/capa/incidents/1/report?code=17&batch=717&docNo=CAPA-SIM-17-717
- 평가: http://127.0.0.1:5236/#/qa/capa/incidents/1/evaluation?code=17&batch=717&docNo=CAPA-SIM-17-717
- 완료: http://127.0.0.1:5236/#/qa/capa/incidents/1/completion?code=17&batch=717&docNo=CR-SIM-17-717
- QA 발생보고서: http://127.0.0.1:5236/#/qa/reports/incidents/1/incident?code=17&batch=717&docNo=INC-SIM-17-717
- QA 목록: http://127.0.0.1:5236/#/qa/reports?q=717
- 공정 회귀용 로그인 pro(person7), 목록 http://127.0.0.1:5236/#/reports?q=717 , 발생보고서 http://127.0.0.1:5236/#/reports/incidents/1/incident?code=17&batch=717&docNo=INC-SIM-17-717

1. qa 로그인 후 세 문서 직접 URL을 차례로 연다. Code17·Batch717·각 문서번호·실제 본문과 기존 UI를 확인한다. 완료 사건의 읽기 전용·비활성 업무 버튼을 확인한다.
2. 직접 URL에는 알림 출발 state가 없으므로 기존 D 복귀 계약을 사용한다. CAPA·완료는 기존 보고서 관리, 평가는 기존 CAPA로 복귀하는 동작을 확인한다. 이것을 알림 출발 문맥 복귀 성공으로 확대하지 않는다.
3. QA 목록에 검색·필터·펼침을 둔 뒤 기존 발생보고서를 열고 보고서 관리로 돌아와 기존 문맥 보존을 확인한다. 목록의 CAPA/완료 범용 안내 경로는 이번 작업에서 변경하지 않았고 실제 본문 경로로 대체하지 않는다.
4. 필요하면 pro로 로그인해 기존 발생보고서·목록 회귀를 확인한다. pro에게 QA 세 문서 경로 진입을 안내하지 않는다.
5. 종/알림센터는 열고 닫기만 한다. 모든 [지금 확인하기]·모두 읽음은 누르지 않는다. 본문 편집·저장·승인·작성 완료·평가 완료·종결·Agent 조작은 하지 않는다.

문서가 없으면 404/미생성 안내를 정상 상태와 구현 오류로 구분한다. 이번 GET에서는717 세 문서가 모두 존재했다. 직접 URL 조회는 알림 클릭 성공이 아니며 현재 QA 세 종류 알림이 없어 실제 클릭·읽음 결합·알림 출발 복귀는 별도 대상/읽음 영향 조율이 필요하다. 사용자의 원복본 쓰기 없는 조회 확인 완료 회신을 받았으며 기존 선별 commit·일반 push 조건이 충족됐다. PR 생성·수정·병합은 사용자가 수행하고 D 후속 고정 통합 기준·병합 시점은 컨트롤타워가 조율한다. 브라우저·Safari·Playwright 조작·촬영·권한 요청은 하지 않았다.


이번 commit 범위는 QA 알림3종 목적지·실제 식별자 대조·기존 사용자별 복귀·관련 회귀/문서다. 원복한 조치 유형 접두사/순번·날짜 formatter·27항목 추가 매핑·CAPA 표시용 추가 평가 GET 및 해당 후속 회귀 변경은 포함하지 않는다. CAPA 원본 변환·업무 로직·API 계약은 고정 시작 HEAD와 동일하다. 원복 전 백업·인증 정보·로그·진단 증거 파일은 커밋하지 않는다.
