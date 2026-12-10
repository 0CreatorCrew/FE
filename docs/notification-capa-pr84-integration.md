# PR #84 고정 develop 통합 검증

Refs #39
Jira: SCRUM-92

상태: **미커밋 통합 검증본·사용자 확인 대기**. 실제 조회는 공유 BE 연결 거부로 미완료다. 자동 검사 성공을 실제 조회/브라우저 확인 성공으로 확대하지 않는다.

## 고정 기준과 작업본 복구

- worktree `/private/tmp/fe-notification-capa-links-api`, branch `feat/SCRUM-92-notification-capa-links-api`.
- HEAD/예상 부모1 `95d06ae29e486e667033c746a53ce720d2ed7822`.
- 고정 develop/MERGE_HEAD/예상 부모2 `8fd48a7df4b487a6fb42d49c8f8f641d638f700d`.
- 시작 시 작업 디렉터리와 기존5236 프로세스는 없었고 Git 등록은 prunable이었다. 해당 worktree의 보존된 index493개 항목이 HEAD의 파일 mode/blob과 모두 일치하고 MERGE_HEAD가 없음을 확인했다. 기존 등록·브랜치·index를 사용해 동일 경로의 누락 파일만 checkout-index로 복구한 뒤 clean을 확인했다. 다른 작업본을 만들거나 prune/reset/브랜치 변경하지 않았다.
- 고정 SHA만 fetch한 뒤 `merge --no-commit --no-ff`를 실행했다. 원격 develop의 이동과 무관하게 기준을 바꾸지 않았다. PR #84의 원격 head는95d06ae로 확인했고 PR 메타데이터/본문은 수정하지 않았다.

## 실제 충돌·해결과 의미상 접점

실제 로컬 merge 충돌은 `src/views/QaCapaEvaluation.vue`의 import **1파일·1블록**이다. GitHub dirty 표시나 양쪽 수정 파일 목록으로 충돌을 대신 판정하지 않았다.

- B의 auth·notificationCapaBack을 유지한다.
- D의 useCapaEvaluationWrite·EVALUATION_JUDGMENTS를 유지하고 obsolete useCapaEffectiveness·CAPA_QUERY_REASON import를 제거한다.
- D 평가 폼/template/style·저장/승인·입력/권한/오류 코드는 고정 develop 그대로다. B의 변경은 import와 기존 back 계산 접점이다.
- 기존 useCapaEvaluationWrite가 history를 캡처하고 capaIncidentTarget이 notificationDocumentOrigin을 전달하므로 평가 승인 뒤 CAPA·완료 문서 이동에 B 복귀 정보가 보존된다. 기존 테스트에2개 통합 사례를 추가해 PATCH/POST는 전부 fixture로만 검사했다. 목록의 배열 query/행 초점, 다른 사용자/역할의 복귀 거부, 저장 실패 입력 보존, 직접 진입의 기존 복귀를 확인했다.
- B 알림3종·incident 이동·읽음/중복/취소/사용자 경계를 보존한다. 공정을 QA3종으로 보내거나 RCA 결과/진행 화면으로 보고서를 대신 연결하지 않는다.

## B 원복·D 날짜·A 수율의 분리 보존

- `capaFinalReportData.js`와 `useCapaFinalReport.js`는 B HEAD·고정 develop과 byte 단위 동일하다. CA-R1-01/PA-R1-01 접두사를 유지한다. B 유형 치환/순번·자체 날짜 formatter·27항목 추가 매핑·추가 평가 GET을 넣지 않았다.
- D reportDateTime·reportDatePresentation과 공통 보고서/목록/원문 적용을 그대로 보존한다. 원본·baseline·dirty·PATCH/승인 상태는 표시 어댑터와 분리한다. B 원복을 이유로 D 한국시간 표시를 제거하지 않는다.
- D 평가 저장/승인·입력 보존 코드와 API는 고정 develop과 동일하다.
- A 수율 복귀 갱신·배치 상세·완료 일탈 공정 아이콘 관련10파일을 고정 develop과 비교해 동일함을 확인했다.
- 공통 auth/http·오프라인 복구·알림/목록/RCA GET SSE 및 일반 Agent POST 스트림 코드를 보존했다. 스트림 검사는 fixture이며 실제 진단 SSE를 열지 않았다.
- develop에서 들어온 파일/줄 수는 B 신규 기능량으로 합산하지 않는다. B 통합 보완은 실제 충돌 import 결합·기존2개 회귀 추가·통합 기록이다.

## 통합본 새 검사

- Node22.16.0/npm10.9.2, 고정 lockfile로 npm ci.
- 관련14파일·274테스트 통과.
- 전체133파일·1,674테스트 통과. B 단독116개/1,543개 결과를 재사용하지 않았다.
- lint 오류·경고0, 기본/해당 real 빌드 통과. 기존 api.js 정적/동적 import 청크 안내는 남는다.
- 미해결 index·충돌 표식·staged/unstaged 공백 오류·범위·비밀 패턴 검사는 최종 manifest와 함께 기록한다. 사용자 확인 전 commit/push하지 않는다.

## 실제 조회 시도와 중단 상태

2026-12-09 17:02:37 KST, 분리된 pro·qa 진단 로그인은 FE5236에서 HTTP500이었다. 해당 FE proxy 로그에서 `connect ECONNREFUSED 127.0.0.1:8000`을 확인했다. 실제 서버 인증 실패 응답으로 단정하지 않으며, 인증이 성립하지 않아 알림/미읽음/717 문서 GET을 수행하지 않았다. 비밀번호·쿠키·토큰·인증 헤더를 출력하지 않았다.

공유 BE/DB·설정·다른 서버/작업본은 감사·변경·재시작하지 않았다. 851 평가 GET·업무 PATCH·저장·승인·종결·Agent·알림 읽음/생성·문서 생성·진단 SSE는0이다. 진행 중인 진단 요청은 없으며 FE dev 서버만 유지한다. BE 담당 복구 완료 보고를 받은 뒤 허용된 인증/알림/717 GET을 재개한다. 그 전 사용자에게 브라우저 검증을 실행하도록 요청하지 않는다.

## 전용 FE와 공개 모드

복구된 동일 cwd에서 빈5236에 대상 FE만 기동했다. **PID12612 / port5236**, `/api`·`/health` proxy → `http://127.0.0.1:8000`. 실행 모듈의200과 실제 공개 env를 확인했다.

```
VITE_AUTH_MODE=real
VITE_NOTIFICATION_API=real
VITE_REPORT_QUERY_MODE=real
VITE_API_REAL=monitoring,yieldHistory,incidentReport,capaReport,approveCapaReport,capaEffectiveness,capaActions,capaAction,completionReport,saveCapaEffectiveness,approveCapaEffectiveness
```

all을 사용하지 않는다. D 평가/최종 CAPA의 기존 real 키를 명시해 통합 코드를 유지하며 실제 쓰기는 수행하지 않는다. 다른 업무를 활성화하지 않는다.

## BE 복구·B GET 성공 후 안내할 쓰기 없는 사용자 확인

기존 공유 qa(person8/품질)와 기존 비밀번호를 사용한다. 지금은 BE 연결 거부로 실행 대기인 절차다.

- 로그인: http://127.0.0.1:5236/#/login
- CAPA: http://127.0.0.1:5236/#/qa/capa/incidents/1/report?code=17&batch=717&docNo=CAPA-SIM-17-717
- 평가: http://127.0.0.1:5236/#/qa/capa/incidents/1/evaluation?code=17&batch=717&docNo=CAPA-SIM-17-717
- 완료: http://127.0.0.1:5236/#/qa/capa/incidents/1/completion?code=17&batch=717&docNo=CR-SIM-17-717
- 기존 발생보고서: http://127.0.0.1:5236/#/qa/reports/incidents/1/incident?code=17&batch=717&docNo=INC-SIM-17-717
- QA 목록: http://127.0.0.1:5236/#/qa/reports?q=717
- QA 수율: http://127.0.0.1:5236/#/qa/monitoring?code=17&batch=717
- 필요시 기존 pro 조회 회귀: http://127.0.0.1:5236/#/reports?q=717 및 http://127.0.0.1:5236/#/monitoring?code=17&batch=717

1. qa 로그인 후717 세 문서를 직접 조회한다.
2. Code17·Batch717·문서번호·현재 서버 권한과 완료 사건의 읽기 전용 여부를 확인한다.
3. CA-R1-01/PA-R1-01 원래 표기를 확인한다.
4. D 공통 한국시간 날짜 표시를 확인한다.
5. 직접 진입의 기존 복귀, 목록 검색/복수 query/펼침 문맥과 기존 발생보고서 왕복을 확인한다. 알림 출발 복귀의 결합은 fixture와 구분한다.
6. 수율·배치 상세·완료 일탈 아이콘 보존을 조회만 확인한다.

알림 지금 확인하기·읽음/모두 읽음·저장·승인·작성 완료·평가 완료·종결·Agent는 누르지 않는다. 직접 문서 조회를 실제 알림 클릭 성공으로 표현하지 않는다. 기존 분리본 확인을 이번 통합본 확인으로 대신하지 않는다. 실제 QA 클릭·읽음·이동 결합은 계속 실서버 미검증이다.

## 다음 허용 단계

BE 복구 후 B 실제 GET 확인과 이번 통합본 사용자 조회 확인이 모두 완료되면, 검증본·최종 index tree를 대조하고 예상 부모95d06ae/8fd48a7의 merge commit·동일 기능 브랜치 일반 push를 진행한다. 사용자 회신 전 commit/push하지 않는다. reset/rebase/force·다음 develop 통합·새 기능·PR 생성/본문 수정/병합/댓글은 하지 않는다. #84 본문 수정안만 사용자에게 제공한다. D 완료보고서 후속 기준/병합 시점은 컨트롤타워가 지정한다.
