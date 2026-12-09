# 평가 임시저장·승인 고정 develop 통합

## 기준·현재 중단 지점

- 작업본: /private/tmp/fe-capa-effectiveness-write-api
- 브랜치: feat/SCRUM-92-capa-effectiveness-write-api
- 통합 전 HEAD: 8db2a528da275c77471d3494191e375edeed9404
- 고정 develop/MERGE_HEAD: 4b1fa6180a8bb1b48550d4927ed75ebb66878edf
- merge base: 59dddfce3da1eb426cc0f7f324bc7755ea3a07da
- 고정 develop tree: e4f5fc94b45bcc79b08aeb59eedaeba0c53580f1 (#77 병합 결과)
- 웹 D가 고정 SHA의 CI 48241061281·Secret Scan 48241061291 completed/success를 확인해 전달했다. 이전 진행 중 상태를 현재 상태로 재사용하지 않는다.

시작 상태는 로컬·원격 8db2a528/clean·진행 중 Git 작업 없음이었다. 이전 평가 검증 기록의 13파일 해시가 현재 HEAD와 같음을 확인한 후 고정 커밋 하나만 fetch하여 `merge --no-commit --no-ff`로 통합했다. #77 조상 변경은 이번 신규 기능으로 합산하지 않는다. 완료보고서 acd20200·계획 b089d767 후속은 가져오지 않았다.

이 단계는 자동 검사 뒤 이번 5198 통합본 사용자 확인 대기다. merge commit·push·PR 초안 작성/생성은 아직 하지 않는다. 이전 분리본 확인을 이번 통합본 확인으로 확대하지 않는다. 사용자 확인 뒤 동일한 tree/해시이면 검증을 재사용해 첫 부모 8db2a528·둘째 부모 4b1fa618의 merge commit·기존 평가 브랜치 일반 push를 한다. 움직이는 develop을 추가 통합하지 않는다.

## 실제 충돌·보존 근거

실제 충돌은 **2파일·4블록**이다. api.js는 자동 병합됐으며 실제 충돌 파일이 아니다. 원문·stage 1/2/3 blob·블록별 해결은 외부 `/private/tmp/capa-effectiveness-integration/actual-conflicts.json`, `unmerged-index.txt`, `resolutions.json`에 기록한다. 전체 파일 ours/theirs 덮어쓰기는 하지 않았다.

| 파일·원래 행 | 해결 |
|---|---|
| AGENTS.md 10 | 선행 목록/발생/RCA/SSE·#77 API 안내와 평가 쓰기 두 키 병기 |
| AGENTS.md 305 | 선행 RCA/목록/알림 이동/발생 승인 설명을 유지하고 CAPA 조회·평가 쓰기 범위를 구분 |
| AGENTS.md 357 | #77 당시 통합 기록과 평가 후속 기록을 모두 보존하고 절 번호 구분 |
| README.md 771 | 선행 발생/RCA/#77 기록과 평가 후속 전체 기록을 함께 보존 |

고정 develop 대비 평가 후속 기존 13경로와 이 통합 문서만 다르다. 고정 선행 파일 484개는 byte 단위로 동일하다. `.env.example`, App/router, 공통 auth/HTTP, #77 READY·recoverable GET 보정, 알림 #81·목록/SSE·발생 승인·수율·RCA/POST 스트림과 #77 QA 9·완료보고서 GET을 유지한다. 평가 기존 actions/data/API·필드 입력 저장·폼/화면·fixture 8파일도 8db2a528과 같다. 평가 화면/폼 CSS는 기존 평가 HEAD와 동일하다. API별 real 등록은 각각 1회이며 기존 라우트를 추가·중복 등록하지 않았다. 새 의존성·package/lock 변경은 없다.

## 필요한 인증 호환 보정

변경 제품 코드는 `useCapaEvaluationWrite.js`에 한정한다. 조회의 READY·복구 완료 조건을 후퇴시키지 않고 평가 owner도 recoverable 동안 차단한다. 동일 사용자 재확인은 현재 인증의 세대/입력을 유지하며 오프라인 실패 때 요청을 취소하고 입력을 이 사용자·사건의 보관 영역에 남긴다. 복구 후는 GET으로만 재확인한다.

동일 사용자의 오프라인 복구는 인증 버전이 유지된다. 승인 후 이동 promise가 대기 중인 동안 인증 중단/복구가 발생하면 같은 owner 문자열이 다시 만들어질 수 있어 이전 성공 toast가 살아나는 경합을 신규 fixture로 재현했다. owner 생성 세대(ownerTurn)를 함께 대조해 이전 콜백·toast를 차단했다. 공통 인증·HTTP·서버 계약을 변경하지 않는다.

기존 평가 인증 테스트의 hoisted auth mock 초기화는 통합 모듈에서 대기 상태가 돼 해당 테스트 프로세스만 종료했다. 테스트마다 실제 createAuthSession을 먼저 만들고 동적 auth 대역을 주입·정리하도록 바꿨다. 동일 사용자 재확인은 입력 유지, 계정 변경은 문서 재로딩/이전 자료 비노출이라는 현재 공통 인증 계약으로 기대 결과를 맞췄다. 별도 사용자·사건 입력 보관 격리와 늦은 PATCH 차단 검증은 유지했다. 검증 기준을 낮추거나 공통 인증을 이전 코드로 되돌리지 않았다.

추가 7개는 GET/PATCH의 늦은 200/401(4), 승인 중단 후 서버 승인 유무(2), 이동 대기 중 같은 사용자 복구(1)를 실제 인증/HTTP와 격리 fetch로 검사한다. 수정 전 마지막 toast 경합 1개 실패를 기록했고 보정 후 전부 통과했다. 선행 #77 통합 테스트 9개와 기존 평가 후속 60개는 이번 추가 7개로 다시 계산하지 않는다.

## 저장·승인 계약 유지

- PATCH `/api/v1/capa/{incident_id}/effectiveness`: 변경한 evidence_summary·review_opinion·overall_judgment만 보낸다. null·빈 문자열·미변경을 구분한다.
- POST `/api/v1/capa/{incident_id}/effectiveness/approve`: 요청 본문 없음. 필요한 PATCH 성공과 요청 당시 입력/현재 입력 일치를 확인한 뒤 승인한다.
- can_edit·can_approve를 분리하고 조치 완료·pending_actions·capa_running·missing_fields·review.approved_at·업무 상태를 따른다.
- 저장 중 추가 입력은 늦은 PATCH/GET이 덮지 않는다. 실패·새 편집·권한 상실·미저장 입력이 있으면 승인하지 않는다. 중복 요청·계정/사건/이탈·늦은 응답을 격리한다.
- 409 capa_actions_pending/capa_running, 422 missing_fields, 인증/권한/통신 실패를 기존 피드백으로 구분한다. 실패를 mock 성공으로 대체하지 않는다.
- 불명확 승인·재조회/이동 실패는 GET으로 확인하고 POST를 자동 반복하지 않는다. 서버 승인과 다음 CAPA 보고서의 식별자/상태를 대조한 뒤 기존 QA 9 경로로 이동한다.
- 계획 승인·QA 9 최종 CAPA 승인·완료보고서 종결 승인·Agent를 연쇄 호출하지 않는다. 취소는 서버 rollback이 아니다.

## 이번 통합본 검사

Node 22.16.0/npm 10.9.2의 실제 package scripts로 새로 실행했다. 분리본 1,059개 결과를 대신 사용하지 않았다.

- 전체 `npm test -- --maxWorkers=2`: **129파일·1,591개 통과**.
- 관련 38파일 지정 `npm test -- ... --maxWorkers=2`: **641개 통과**.
- 이번 추가 7개와 평가 후속 기존 60개는 전체·관련 수에 포함된다. 합산하지 않는다. 좁은 접점 3파일·75개도 포함 관계다.
- `npm run lint`: 오류·경고 0.
- `npm run build`: 기본 및 아래 real 실행 모드 모두 통과. 기존 api.js 정적/동적 import 청크 경고 유지, 새 경고 없음.
- 미해결 index·충돌 표식·공백·등록·민감값/개인 설정·증거 파일 제외와 최종 index tree·파일 SHA-256은 외부 verification.json에 기록한다.

## 실제 API·5198 모드

5198 cwd와 제공 소스를 확인한 후 기존 PID 43145만 정상 종료하고 이 작업본 FE를 공개 모드로 재기동했다. 현재 PID는 50079다. 개인 `.env` 파일은 없으며 설정 파일·다른 FE·BE는 변경하지 않았다.

```text
VITE_AUTH_MODE=real
VITE_REPORT_QUERY_MODE=real
VITE_API_REAL=incidentReport,capaEffectiveness,capaActions,capaAction,capaReport,approveCapaReport,completionReport,saveCapaEffectiveness,approveCapaEffectiveness
VITE_RCA_READ_API=real
VITE_NOTIFICATION_API=mock
수율=mock
```

기존 평가 8키를 유지하고 실제 목록→발생보고서 왕복에 필요한 incidentReport와 독립 RCA 읽기 모드를 명시했다. 알림 real/all과 완료보고서·계획 후속 쓰기는 켜지 않는다. incidentReport는 GET/저장/최초 승인 키가 묶여 있어 사용자 확인은 종결 717 읽기로 제한한다. 실제 목록 진입 시 목록 변경 SSE는 선행 동작대로 자동 구독하지만 에이전트가 실제 스트림을 요청·능동 검증하지 않았다.

실제 pro/qa 인증과 717 평가·조치 목록/CA·PA 상세·CAPA·완료보고서·발생보고서·목록/요약/제품·RCA 결과 GET은 모두 200이다. 현재 FE 변환기로 Code17/Batch717/incident_id=1, 승인 완료·can_edit=false·can_approve=false·can_approve_report=false를 확인했다. CA 평가 수율 null·PA 평가 배치 0개, dirty 필드 없음·입력 잠금·평가/최종 승인 불가도 대조했다. RCA run=null은 활성 SSE 성공이 아니다.

실제 업무 PATCH·평가/다른 승인 POST·알림 클릭/읽음·851 상태/진행 SSE·Agent·DB/BE 변경·배포·브라우저 조작은 하지 않았다. 활성 저장/승인·실패·경합·승인 후 이동, 인증 복구 및 스트림 능동 시나리오는 fixture 범위다. 실제 저장/승인 성공과 성공 후 실제 이동·UI/UX는 미검증이다.

## 이번 통합본 사용자 확인 절차

1. http://127.0.0.1:5198/#/login 에서 qa 로그인.
2. http://127.0.0.1:5198/#/qa/capa/incidents/1/evaluation 직접 진입·새로고침. Code17/Batch717 자료, 카드 너비 분배·오른쪽 근거 자료·본문 자연 높이·품질 담당자 제목·읽기 전용을 확인한다. 창 너비 변경 시 잘림/겹침도 확인한다.
3. 임시저장/유효성 평가 완료 비활성 확인. ‘조치 이행 기록 보기’에서 CA/PA 목록·상세·null/빈 자료와 모달 닫기/복귀를 확인한다. 공유 사건의 실제 저장·승인 클릭을 하지 않는다.
4. http://127.0.0.1:5198/#/qa/capa/incidents/1/report 에서 기존 QA 9 CAPA 보고서 자료·본문 읽기 전용·작성 완료 비활성을 확인한다. http://127.0.0.1:5198/#/qa/capa/incidents/1/completion 에서는 기존 완료보고서 조회·읽기 전용과 복귀를 확인한다.
5. http://127.0.0.1:5198/#/qa/reports 에서 717 발생보고서를 열고 목록 조건/펼침·복귀를 확인한다. 직접 경로는 http://127.0.0.1:5198/#/qa/reports/incidents/1/incident 이다. RCA/CAPA/완료 문서의 목록 링크는 선행 metadata 경계를 유지한다.
6. 일반 로그인·재진입·새로고침으로 공통 인증 접점을 확인한다. 능동 오프라인/계정 경합·활성 저장/승인/이동은 fixture 검증이며 사용자 조회만으로 입증하지 않는다. 알림 클릭·저장·승인·분석/재실행은 안내하지 않는다.

이전 분리본 사용자 확인은 이번 확인이 아니다. 통합본 화면 확인 회신 전 merge commit/push하지 않는다. 사용자 확인 뒤 tree/해시 대조와 일반 push를 마친 후 실제 템플릿에 맞는 부분 PR 초안·비교 링크를 제공한다. Refs #39/Jira SCRUM-92이며 전체 이슈 종료 표현은 사용하지 않는다. PR 생성/수정/병합·댓글/이슈/Notion은 수행하지 않는다.

실제 쓰기 검증은 컨트롤타워가 확인한 incident_id·담당 QA·CAPA 진행 중·저장 시 can_edit=true·can_approve=true·actions_done=true·pending_actions=[]·capa_running=false·필수값 충족·approved_at=null·다음 CAPA 보고서 GET 가능 조건이 필요하다. 이를 만들기 위한 DB·업무 상태·851/852·Agent 조작은 하지 않는다. 사용자 PR 병합 뒤 실제 develop SHA를 확인하며 완료보고서 후속은 다음 컨트롤타워 고정 SHA까지 대기한다.
