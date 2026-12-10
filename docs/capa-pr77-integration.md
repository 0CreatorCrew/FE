# PR #77 고정 develop 통합 검증

## 기준·중단 지점

- 작업본: /private/tmp/fe-capa-result-query-api
- 브랜치: feat/SCRUM-92-capa-result-query-api
- 첫 부모 예정 HEAD: 59dddfce3da1eb426cc0f7f324bc7755ea3a07da
- 고정 둘째 부모: a705bdaf252bac4987ee13b688b25966dcb0efd6
- merge base: fb2db89fa736bd9946ab38ebc9eb68420d9cdaf9
- 지정 SHA 하나만 fetch한 뒤 `merge --no-commit --no-ff`로 통합했다. a705는 #81 병합 커밋이며 컨트롤타워가 C #76/B #81 포함·선행 CI를 확인한 기준이다. 이전 efa2 기준이나 이후 움직이는 develop을 추가 통합하지 않는다.
- 이 기록은 merge commit·push 전 통합본 자동 검증/사용자 확인 단계다. 이전 분리본 사용자 확인은 이번 통합본 확인이 아니다. 사용자 확인 뒤 tree/해시가 같으면 검증을 재사용해 merge commit·일반 push한다.

평가 쓰기 8db2a528, 완료보고서 쓰기 acd20200, 계획 쓰기 b089d767은 가져오지 않았다. 해당 worktree/브랜치/5198·5199·5200 서버는 유지한다. 이 #77은 평가/조치 GET·화면 보완·QA 9 최종 CAPA 승인·완료보고서 GET/읽기 전용 이동 범위다.

## 실제 충돌: 3파일·6블록

겹친 파일 수와 실제 충돌 수를 구분한다. App.vue/router.js는 자동 병합이며 실제 충돌 파일이 아니다. 충돌 원문·stage 1/2/3 blob·해결 기록은 외부 /private/tmp/capa-d-pr77-integration에 보관한다.

| 실제 파일·블록 | 해결 |
|---|---|
| AGENTS.md 1 (초기 10행) | 선행 인증/목록/SSE/발생/RCA 모드 안내와 D CAPA 개별 키·후속 제외 경계 병기 |
| AGENTS.md 2 (초기 63행) | RCA GET/진행 모듈 목록과 D CAPA 모듈 목록 모두 보존 |
| AGENTS.md 3 (초기 308행) | 선행 RCA/실제 목록 설명과 D 조회·QA 9 검증 기록 모두 보존 |
| README.md 1 (초기 42행) | 선행 독립 모드·실제 목록/발생/RCA 안내에 D 개별 CAPA 키 추가 |
| README.md 2 (초기 472행) | 공유 #68 단락의 실제 7개 필터 보정 유지, D 조회/QA 9 및 선행 발생/RCA 기록 모두 보존 |
| src/api.js 1 (초기 555행) | notificationEvents SSE 등록과 D의 세 GET·QA 9/완료보고서 함수 등록을 각각 보존 |

파일 전체 ours/theirs 덮어쓰기는 하지 않았다. 선행 .env.example·auth/HTTP·알림 #81 이동/읽음·목록/알림/RCA/POST 스트림·수율·발생 승인 핵심 파일은 고정 a705와 전체 일치를 대조한다. App은 인증 복구·공통 알림 session과 D 실제 CAPA 화면의 mock QA 팝업 억제를 함께 유지했다. router는 선행 목록·발생·RCA 경로에 D의 실제 평가/보고서/완료보고서 세 경로만 더한 결과다.

## 최소 호환 보정·통합 fixture

고정 인증은 동일 사용자 재확인에서 사용자·세대를 유지하고 오프라인 복구는 recoverable/recoveryIdentity로 구분한다. D useCapaQuery의 real 조회 조건에 READY·recoverable=false를 명시해 복구 중 임시 사용자 반영 시 조회하지 않게 했다. 공통 auth/HTTP 구현을 새로 만들거나 수정하지 않았다.

capaIntegration.test.js는 실제 고정 createAuthSession/HTTP와 D composable을 연결한다. 동일 사용자 재확인 유지, 같은 세대 오프라인 복구 후 늦은 GET 200/401, 승인 전송 중 인증 중단·서버 처리 후 GET-only 복구, 로그아웃 실패 복구, 계정 변경 재로딩, 사건 전환 중 재조회/이동·toast 차단을 확인한다. 알림/목록/RCA GET SSE와 기존 POST 스트림도 동시에 fixture로 열어 독립 이벤트/취소·GET reader 정리를 확인한다. 첫 실행에서 테스트 간 인증 인스턴스/ApiError 클래스가 섞인 fixture 설정을 수정했고 테스트 기준을 낮추지 않았다.

D QA 9는 `/api/v1/capa/{incident_id}/report/approve`의 본문 없는 POST다. can_edit와 can_approve_report/report_approved_at을 분리하고 본문은 읽기 전용이다. 선행 PATCH·계획/평가/완료보고서 승인·Agent는 추가하지 않는다. 승인 응답 이후 CAPA/완료보고서 GET·식별자 대조·기존 query/state 이동을 유지한다. 실패·중복·409·불명확 결과·GET 실패는 기존 GET-only 재확인 규칙을 유지한다. 클라이언트 취소는 서버 rollback이 아니다.

## 자동 검사·실제 확인 경계

Node 22.16.0/npm 10.9의 실제 package scripts로 통합본을 새로 검사했다. 분리본 결과를 재사용해 통합본 통과로 대신하지 않았다.

- `npm test -- --maxWorkers=2`: 127파일·1,524개 통과.
- 접점 36파일을 지정한 `npm test -- ... --maxWorkers=2`: 574개 통과. 전체에 포함된다.
- 새 통합 fixture 8개와 기존 query 파일에 추가한 1개(총 9개)는 위 전체·관련 수에 포함된다. 합산하지 않는다.
- `npm run lint`: 오류·경고 0.
- `npm run build`: 기본 및 아래 real 모드 모두 통과. 기존 api.js 동적/정적 import 청크 경고가 두 빌드에 남았으며 새 경고·의존성 추가는 없다.
- 선행 핵심 24파일은 a705와, D가 추가한 소스/테스트 13파일 및 화면 6파일은 59dd와 byte 단위 동일하다. 호환 보정 2파일과 새 통합 테스트·기록 외 제품 변경을 추가하지 않았다.

최종 파일 SHA-256·index tree·미해결 index/충돌 표식/공백 검사·보존 대조는 외부 `/private/tmp/capa-d-pr77-integration/verification.json`에 기록한다. 로그·실제 응답·개인 실행 증거는 저장소에 넣지 않는다.

실제 API는 인증·일반 GET과 717 읽기 전용 확인에 한정한다. 평가·조치 목록/CA/PA 상세·CAPA·완료보고서의 사건/제품/배치/문서·null/빈 값·쓰기 불가를 확인한다. pro/qa 인증 및 평가·조치 목록/CA/PA 상세·CAPA·완료보고서·목록·요약·제품·`/incidents/1/report`·RCA 결과와 6M 근거 GET 모두 200을 확인했고 현재 FE 변환기로 Code 17/Batch 717/incident_id=1 대조를 통과했다. CA 평가 배치의 수율 null, PA 평가 배치 0개, 완료 평가/쓰기 불가·최종 CAPA 승인 불가를 확인했다. 발생보고서 검증 스크립트의 최초 `/incidents/1` 404는 현재 FE의 `/incidents/1/report`로 정정한 후 통과한 확인 도구 경로 오류였다. RCA run=null이므로 실제 진행 스트림 성공을 확인한 것은 아니다. 목록/발생/RCA는 제공 모드에 필요한 일반 GET만 확인하며 알림 읽음·클릭·851 진행 SSE·업무 PATCH/승인/Agent·적재·BE/DB/설정·배포는 실행하지 않는다. 알림 #81 이동·활성 스트림·인증 경합은 fixture이며 실제 알림 읽음 성공이나 실제 승인 성공으로 표현하지 않는다.

## D FE 공개 실행 모드·사용자 확인

5194는 이 작업본의 기존 FE임을 cwd/제공 소스로 확인했다. 기존 D FE PID 65635만 정상 종료하고 아래 공개 모드로 재기동했으며 현재 PID는 24393이다. HTTP 200과 제공 API/router/query 소스·모드를 대조했다. 개인 .env 파일은 0개로 이전과 같고 다른 서버·BE는 변경하지 않았다. 5198/5199/5200은 기존 PID 43145/63919/89837을 유지한다.

- VITE_AUTH_MODE=real
- VITE_REPORT_QUERY_MODE=real (선행 기본값을 명시)
- VITE_API_REAL=incidentReport,capaEffectiveness,capaActions,capaAction,capaReport,approveCapaReport,completionReport
- VITE_RCA_READ_API=real
- VITE_NOTIFICATION_API=mock

D 여섯 CAPA 키를 보존하고 실제 목록에서 발생보고서 왕복에 필요한 incidentReport 및 독립 RCA 읽기 모드만 추가한다. 목록 SSE는 인증된 실제 목록 화면에서 자동 등록되는 선행 동작이다. 알림 real/읽음 쓰기는 켜지 않는다. 수율은 mock을 유지해 기존 화면 회귀만 확인하며 보정 코드 자체는 fixture로 검사한다. 통합 기능이 있다고 모두 real로 켜거나 all을 사용하지 않는다. 실제 발생보고서 GET/PATCH/최초 승인 키는 묶여 있으므로 이번 확인은 종결 717의 읽기 전용으로 제한한다.

1. http://127.0.0.1:5194/#/login 에서 qa 로그인.
2. http://127.0.0.1:5194/#/qa/capa/incidents/1/evaluation 직접 진입·새로고침. Code17/Batch717·카드 너비·오른쪽 근거 자료·완료 본문 자연 높이·품질 담당자 제목·읽기 전용/승인 불가 확인.
3. 기존 조치 이행 기록 보기에서 CA/PA 목록·상세, CA의 미측정 null과 PA 빈 후속 자료 표시 확인.
4. http://127.0.0.1:5194/#/qa/capa/incidents/1/report 및 http://127.0.0.1:5194/#/qa/capa/incidents/1/completion 에서 문서·자료·읽기 전용·작성 완료 비활성 확인.
5. http://127.0.0.1:5194/#/qa/reports 의 717 발생보고서를 열어 목록 조건/펼침·복귀를 확인. 직접 경로는 http://127.0.0.1:5194/#/qa/reports/incidents/1/incident 이며 종결 사건의 저장/승인은 하지 않는다.
6. http://127.0.0.1:5194/#/qa/rca/incidents/1 및 http://127.0.0.1:5194/#/qa/rca/incidents/1/sources/material 에서 결과·6M·본문 선택/비교·상단 선택기 제거를 확인. 717의 실행 기록 없음은 활성 스트림 성공이 아니며 851로 바꿔 진행 스트림/분석을 실행하지 않는다. 기존 수율 화면은 mock 범위에서 표시·복귀만 확인한다.
7. 일반 로그인·재진입·새로고침으로 공통 인증 접점을 확인. 오프라인 복구·활성 스트림·알림 #81 능동 이동은 fixture/미검증으로 구분한다.

알림을 클릭하거나 업무 저장·승인·분석·재실행을 하지 않는다. 브라우저·Safari·Playwright·촬영은 에이전트가 수행하지 않는다. 사용자 확인 대기이며 실제 UI/UX·CSS 표시를 자동 검사만으로 완료 선언하지 않는다.

## 마무리·후속 경계

사용자 통합본 확인 뒤 검증 index tree/해시와 커밋 tree·정확한 두 부모를 대조하고 일반 push로 기존 PR #77 head만 갱신한다. PR 본문은 읽기 전용으로 읽고 사용자 반영용 수정안만 제공한다. Refs #39/Jira SCRUM-92와 관련 #38/SCRUM-91 부분 범위를 유지하고 이슈 종료 표현은 쓰지 않는다. PR 생성/수정/병합·댓글/이슈/Notion·배포는 하지 않는다. 실제 승인 성공/성공 후 실제 이동은 계속 미검증이다. 사용자 병합 뒤 실제 develop merge SHA를 확인한 후 평가 후속은 다음 컨트롤타워 지정 SHA까지 기다린다.
