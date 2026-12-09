# 발생보고서 상세 조회·임시저장 API

- 이슈: Refs #38, Jira: SCRUM-91. 이 문서는 기존 GET·PATCH 단위의 기록이다. 이후 최초 승인 연결은 [승인 연결 기록](incident-approval-api.md)을 따른다.
- FE 기준: `fb2db89fa736bd9946ab38ebc9eb68420d9cdaf9` (PR #71 병합 후 develop).
- BE 계약: `b545028a2bfb020e4b821d40552f3b8942a2ed44`의 `app/api/v1/incidents.py`, `app/schemas/incident.py`, `app/services/incident_report_service.py`, `app/models/incident.py`, `tests/db/test_incident_report.py`를 읽어 대조했다. 기존 로컬 실행 BE의 checkout은 `dae5673`이며 최신 계약 소스와 실행 검증 기준을 구분한다.
- 작업본: `/private/tmp/fe-incident-report-api`, `feat/SCRUM-91-incident-report-api`.
- 다른 채팅의 알림 SSE worktree와 보고서 목록 worktree·수율 서버는 변경하지 않는다.

## 화면과 필드 대응

기준 커밋의 IncidentReport·ReportEditor·필드 정책을 사용한다. 다섯 절의 순서·이름·행·표·목차·보기 탭·미리보기·행 편집·스켈레톤·실패 UI와 scoped CSS를 유지한다. 별도 편집기·입력 영역·요약 카드·상태 패널을 추가하지 않는다.

| 기존 영역 | 서버 출처 |
|---|---|
| 문서번호·제품·배치·상태 | incident_no, sections.basic의 product_code/product_name/batch_no, status_label |
| 1 기본 정보 | basic의 발생·발견·보고 시각, 보고자, 제품·배치·공정·설비·유형·부서 |
| 2 발생 및 수율 상세 | occurrence의 측정 수율, 비교 배치 수·평균, 차이, 현장 점검, 발생 내용 |
| 3 수율 기준·판정 | occurrence의 투입·회수 kg, yield_basis의 공정 경계·하한·상한·판정 |
| 4 기존 편집 항목 | quality_impact.initial_assessment |
| 5 초기 조치 | initial_action의 내용·담당자·시각·완료 여부·처분 |
| 절별 채움 | 각 절의 filled |

BE 모델의 initial_assessment 주석은 ‘초기 원인 추정, 공정 및 제품 품질 영향’이며 서비스가 4절 quality_impact로 반환한다. 따라서 기존 ‘초기 원인 추정 및 공정 영향’ 항목만 이 필드에 연결한다. 서버의 다른 PATCH 필드는 새로 편집 가능하게 만들지 않는다. 기존 발생보고서에 손실 입력 행이 없으므로 raw occurrence.losses는 보존하되 임의로 새 영역을 만들거나 저장하지 않는다.

serverIncident에 원본 권한·식별자·상태·updated_at·approved_at·approver·missing_fields·documents·절·원래 필드 값을 보존한다. null·미제공은 표시용 칸에서 ‘기록 없음’ 또는 편집 빈 칸을 사용하며 숫자 0·빈 문자열은 원본과 구분한다. 다른 사건의 mock 본문을 채우지 않는다. 서버 시각은 시간대가 포함된 값을 사용하며 화면 시계로 대체하지 않는다.

## 연결과 권한

- `VITE_AUTH_MODE=real`, `VITE_API_REAL=incidentReport`. `saveIncidentReport` 선택도 같은 GET/PATCH 모드를 켠다. `all`은 다른 미연동 업무도 켜므로 권장하지 않는다.
- 수율과 함께 확인할 때 `VITE_API_REAL=monitoring,yieldHistory,incidentReport`.
- `api.incidentReport`와 `api.saveIncidentReport`가 별도 API·변환 모듈로 연결된다. 공통 http/auth/App 구조와 알림 상태·구독은 수정하지 않았다.
- `GET /api/v1/incidents/{incident_id}/report`, `PATCH /api/v1/incidents/{incident_id}/report`만 사용한다. prefix·쿠키·요청 번호·인증 만료는 기존 http.js를 쓴다.
- can_edit=true, 허용 업무 상태(발생보고서 작성 중·확인 중), 승인 시각 없음, 공정 역할이 모두 맞아야 편집한다. can_edit=false를 승인 완료로 바꾸지 않는다. QA는 can_edit 응답과 무관하게 읽기 전용이다.
- can_approve는 원본에 보존한다. 실제 승인은 기존 버튼을 비활성화하고 title로 후속 범위를 안내한다. API 경계에서도 승인 요청을 거부한다. 저장·조회가 flow.confirmed·Agent·사건 상태를 변경하지 않는다.

## 식별자와 복귀

공정 `/reports/incidents/{incident_id}/incident`, QA `/qa/reports/incidents/{incident_id}/incident`에서 같은 기존 화면을 사용한다. 새로고침·직접 진입도 GET으로 사건을 확인한다. query에 code·batch·docNo가 있으면 응답과 모두 대조한다. 사건 ID를 배치·문서 번호에서 추측하지 않는다.

기존 `/reports/{batch}`는 실제 batch card의 사건 ID를 조회한 뒤 보고서를 받으며 제품·배치·문서 일치를 확인한다. 사건이 없으면 기존 실패 UI를 쓴다. 실제 보고서에 한해서만 고정 Batch 851 가드를 우회하며 mock RCA·다른 보고서의 기존 가드는 유지한다.

수율 카드의 실제 incident_id와 제품·배치·문서 정보로 기존 ‘발생 보고서 보기’를 연결한다. 공정·QA와 실시간·이력의 기존 경로·기간·선택 query를 복귀에 보존한다. 종결 배치도 조회 가능한 실제 사건이 있으면 같은 보고서 버튼을 사용한다. mock 경로·승인 흐름은 기본 모드에서 유지한다.

보고서 목록 브랜치 `feat/SCRUM-91-report-query-api`의 당시 HEAD는 `9ddaa417230e9ba82fe70a4663199f9ff809a912`이며 아직 develop에 미병합이다. 목록을 가져오거나 재구현하지 않았다. 그 브랜치의 사건 경로·`reportQueryTarget`(personId/incidentId/kind/documentNo/productCode/batchNo/returnTo) 형식과 `reportQueryListFocus`를 받아 기존 query를 그대로 복귀시킨다. 다른 사용자·사건의 진입 정보와 query 불일치는 거부한다. 목록 자체의 실연동과 통합 후 화면 확인은 별개다.

## 저장과 경합

1. GET 원본을 저장 기준 사본으로 두며 mock 저장소를 읽거나 업로드하지 않는다.
2. 기존 4절 값의 변경분만 `{initial_assessment: ...}`로 보낸다. 무변경은 PATCH와 목록 무효화를 생략한다. 비운 기존 문자열은 명시적 빈 문자열로 보내며, UI에서 null을 새로 만드는 동작은 없다. 처음 받은 null을 빈 입력으로 표시했을 뿐이면 저장하지 않는다. losses·잠긴 값·로컬 revision·updated_at·표시 메타데이터는 보내지 않는다.
3. 행 change와 화면 이탈 저장은 같은 진행 중 Promise를 공유한다. PATCH 후 GET으로 본문·권한·상태를 갱신한다. 추가 입력은 남겨 두고 다음 저장 또는 화면 이탈에서 별도 변경분으로 저장한다.
4. PATCH 실패는 입력·dirty를 보존하고 기존 피드백 영역에서 사유와 재시도를 제공한다. 401·403·409는 추가 쓰기를 잠그고 권한·상태를 다시 조회한다. 404·422·통신 실패도 실제 오류를 유지한다. real 오류를 mock 성공으로 바꾸지 않는다.
5. PATCH 성공 후 GET 실패는 ‘서버 저장은 완료됐지만 재조회하지 못했습니다’로 구분하며 재시도는 GET만 보낸다. 저장 응답의 변환 실패도 PATCH가 성공 응답한 경계와 구분한다. 미확인 상태에서 PATCH를 자동 반복하지 않는다.
6. 사건·계정·인증 세대·권한 변경·화면 해제에 요청을 취소한다. 단조 증가 세대로 A→B→A와 취소 무시 응답을 차단한다. 인증이 확정되지 않았거나 로그아웃 중이면 숨겨진 저장을 시작하지 않는다. 이전 사용자의 입력은 새 사용자에게 복원하지 않는다.
7. 실제 성공한 PATCH만 기존 reportListChanges로 목록 갱신을 알린다. 검색·필터·정렬·페이지·스크롤 상태를 초기화하지 않는다.

BE는 expected_revision·ETag·조건부 갱신 계약을 제공하지 않는다. updated_at은 표시용이며 잠금 버전으로 보내지 않는다. 이 화면 내부의 요청 순서는 통제하지만 다른 탭·사용자의 동시 수정까지 막지 못하며 마지막 저장이 반영될 수 있다. 통신이 끊긴 PATCH의 실제 반영 여부는 재조회로 확인해야 한다. 브라우저 새로고침·종료는 SPA 이탈 가드가 실행되지 않으므로 change 저장·재조회가 끝난 뒤 새로고침한다.

## 사용자 확인 환경과 한계

전용 서버: `127.0.0.1:5211`, 실제 cwd `/private/tmp/fe-incident-report-api`, Vite PID `98103`. 터미널 HTTP로 전용 서버·Vue 모듈 변환 200을 확인했다. 다른 서버의 PID·바인딩·설정을 바꾸지 않았다.

- 로그인: http://127.0.0.1:5211/#/login
- 공정 실제 자료: http://127.0.0.1:5211/#/reports/incidents/1/incident
- QA 실제 자료: http://127.0.0.1:5211/#/qa/reports/incidents/1/incident
- 이력 진입: http://127.0.0.1:5211/#/monitoring/history?code=17&batch=717&span=0 및 http://127.0.0.1:5211/#/qa/monitoring/history?code=17&batch=717&span=0

BE8000 직접·FE5211 프록시에서 기존 pro·qa 계정의 로그인 204, 사용자·목록·발생보고서 GET 200과 본문 제품·배치·사건·문서 일치를 확인한 뒤 임시 세션을 로그아웃했다. 실제 조회되는 자료는 Code 17 / Batch 717 / 사건 1 / INC-SIM-17-717이며 status=완료, 두 계정 모두 can_edit=false·can_approve=false다. 로그인 정보·쿠키는 출력하거나 커밋하지 않았다.

이 완료 자료에서 다섯 절·실제 값·미제공 표현·읽기 전용·공정/QA 경로·새로고침·이력 복귀를 사용자가 확인한다. 편집·저장 확인에는 담당 공정 계정에 할당되고 can_edit=true이며 승인 전 허용 상태인 사건이 추가로 필요하다. 그런 격리된 자료에서 기존 4절 텍스트만 고쳐 다른 칸이나 탭으로 포커스를 옮겨 change 저장을 완료하고, 오류가 없고 재조회가 끝난 뒤 새로고침하여 값 유지와 잠긴 항목·QA 편집 불가를 확인한다.

실제 쓰기 가능한 격리 DB/사건 fixture가 준비되지 않아 실제 PATCH는 미수행이다. 기존 사건을 수정·초기화·승인·생성하지 않았다. 요청·변환·저장·경합·오류·권한은 자동 테스트의 격리 transport fixture로 확인한다. 사용자 지시에 따라 브라우저 검증 미수행. UI 일치·실제 클릭·브라우저 콘솔·접근성·브라우저별 화면 동작을 검증했다고 표현하지 않는다.


## 자동 검사 기록

이번 구현에서 Node 22.23.5와 npm 10.9.11로 lockfile 기준 npm ci를 실행했다. 전체 95개 파일·969개 테스트, 관련 최종 회귀 8개 파일·74개 테스트, 린트 오류·경고 0, 기본 빌드와 인증·수율·발생보고서·알림을 함께 켠 real 빌드가 통과했다. 기존 api.js의 정적·동적 import 청크 분리 안내는 남으며 빌드는 성공한다. diff 검사와 기존 네 화면/편집기의 style 블록 동일성도 확인했다. 이는 화면 동작·UI 일치 검증 결과가 아니다.
