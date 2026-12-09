# 알림의 실제 사건·문서 이동 연결

Refs #39
Jira: SCRUM-92

> 이 문서는 #81 선행 구현 당시의 기록이다. 고정 #77 이후 QA CAPA·평가·완료 연결과 최신 검증 범위는 [QA 후속 기록](notification-capa-links-api.md)을 따른다.

## 기준과 현재 상태

- worktree `/private/tmp/fe-notification-navigation-api`, branch `feat/SCRUM-92-notification-navigation-api`.
- 고정 시작/커밋 직전 HEAD `d1f0a35fa8911442da99fe701978e4329ab76bd6` (#80 병합). 기존 서버와 C/D 작업본을 변경하거나 미병합 코드를 가져오지 않았다.
- BE 고정 소스 `936af649a7b40f2f65002f72a5e4ebcd58899e9c`의 NotificationTarget·목록/읽음 서비스·batch card·incidents 계약과 실행 OpenAPI를 대조했다. 계약 차이는 없었다. 공유 BE/DB/설정은 변경·재기동하지 않았다.
- 구현·자동 검사·쓰기 없는 실제 GET 확인 후 사용자가 안내된 브라우저 조회 검증을 완료했다고 회신했다. 역할별·항목별 세부 관찰 기록을 별도 수집한 것은 아니다. 기존 선별 commit·일반 push 조건이 충족됐다. 실제 클릭·읽음 쓰기·이동 결합 성공은 fixture 검증이며 실서버 미검증이다.

## 문서별 지원과 C/D 의존성

| report | 고정 기준의 실제 역할별 목적지/식별자 | 지원·연결 상태 | 남은 조건 |
|---|---|---|---|
| incident | 공정 /reports/incidents/{incident_id}/incident, QA /qa/reports/incidents/{incident_id}/incident. 실제 사건ID와 제품·배치·문서 대조 | 실제 연결 | REAL_INCIDENT_REPORT, 현재 인증·역할, 담당 목록/본문·실제 route 검증 |
| rca | 실제 RCA 보고서 경로 없음. /reports/incidents/{id}/rca 및 QA 대응은 안내 전용. batch 보고서는 mock | 미구현 목적지, 기존 안내 유지 | C의 실제 **보고서** 경로·real 조회·권한/식별자 계약 확정과 선행 병합 후 재검증 |
| capa | 사건 CAPA 경로는 안내 전용, 기존 QA 제출/실행 식별자 경로는 mock | 미구현 목적지, 기존 안내 유지 | D의 실제 문서 경로/식별자·GET 확정과 선행 병합 |
| effectiveness | 실제 평가 본문 경로 없음, 기존 QA 경로는 mock 실행/제출 식별자 사용 | 미구현 목적지, 기존 안내 유지 | D의 실제 평가 문서 경로·식별자/GET 확정과 선행 병합 |
| completion | 사건 완료 경로는 안내 전용, 기존 QA 완료 경로는 mock | 미구현 목적지, 기존 안내 유지 | D의 실제 완료 문서 경로·GET/필요 식별자 확정과 선행 병합 |

현재 다른 담당의 선행 병합만 하면 바로 연결된다고 확정할 근거는 없다. C가 별도 실행본에서 제공하는 RCA 결과·6M·진행 화면은 RCA **보고서** 목적지의 대체물이 아니다. effectiveness를 알아도 목록의 다섯 번째 문서를 추가하지 않는다. router.resolve 결과만으로 real 문서 지원을 판정하지 않는다.

## target·읽음·검증 순서

NotificationTarget은 order_id:int, batch_no:str, step_no:int|null, incident_id:int|null, report:5종|null이다. notification_id는 읽음 요청 ID이며 사건 ID로 쓰지 않는다. 목록/읽음 서비스는 배치·공정의 실제 사건을 현재 조회해 target에 채운다. 같은 배치/공정에 사건 하나라는 DB 제약은 없고 batch card는 대표 사건 한 건만 반환하므로 card의 incident_id를 null의 대체값으로 사용하지 않는다.

1. 클릭 때 사용자·역할·인증 세대·출발 경로·복수 query를 캡처한다. 인증 미확정·중단 중에는 읽음/이동을 시작하지 않는다. 기존 center entry Promise로 중복 클릭·다른 동시 방문을 차단한다.
2. 미읽음은 기존 notificationState.markRead를 사용하며 읽음 응답의 갱신 target을 우선한다. 이미 읽은 알림은 목록 GET(limit200, 필요한 before_id 페이지)으로 해당 알림의 최신 target을 확인하며 POST를 반복하지 않는다. 다른 수신자·없는 알림·반복 cursor·읽음 상태 미확인은 기존 오류로 남긴다.
3. 실제 문서 지원이 확인된 incident만 연다. batch GET에서 order/문자열 배치·제품을 대조하고, 담당 incidents 목록 전체 페이지를 정확한 제품·배치·order·step과 대조한다. non-null ID는 그 사건으로 확인하며 null이면 일치 사건이 단 하나일 때만 해소한다. 누락 step·다중 사건·불일치에서 추측하지 않는다.
4. 실제 발생보고서 GET으로 사건·제품·배치·문서·실제 본문과 available 문서를 대조한다. 고정 기준에서 감사한 real 발생보고서 capability와 실제 route의 serverIncident/역할 metadata를 함께 확인한다. 모든 이동은 기존 serverIncidentTarget을 사용한다.
5. 읽음 이후·GET 이후·push 직전 현재 사용자/역할/세대와 출발 경로·패널 생존을 확인한다. 기존 router의 인증/역할 가드도 유지한다. 실패·redirect를 성공으로 처리하지 않는다.
6. 성공한 이동 뒤 패널을 닫고, 기존 초점 요소가 사라졌으면 새 화면의 같은 알림 trigger를 선택한다. 기존 watcher의 늦은 nextTick은 폐기한다. 실패 시 패널·입력·읽음 상태를 유지하며 읽음을 미읽음으로 되돌리지 않는다. 다음 명시적 방문은 이미 읽음 GET으로 확인하므로 이동 실패 때문에 POST를 반복하지 않는다.

역할별 목록 출발은 기존 reportQueryTarget의 personId·returnTo 배열 query·reportQueryListFocus를 사용한다. 기존 수율 출발 경로는 incidentReportOrigin에 사용자 ID를 더해 다른 계정의 복귀 정보를 거부한다. 기존 navigation이 지원하는 목록/수율 외 출발 경로는 역할별 목록으로 복귀하며 임의 외부 경로를 만들지 않는다.

기존 목록/읽음/SSE 경합의 취소·epoch·count sequence·liveVersion·읽음 보존과 전체 건수 GET을 재사용한다. center/session에 역할 경계를 보완하여 같은 person/version이라도 역할이 달라지면 이전 연결·방문·자료를 정리한다. 공통 auth·SSE 전송/구독을 재설계하지 않는다. 보고서 본문·권한·승인·Agent 업무를 구현하거나 새로 부여하지 않는다.

## 자동 검사와 실제 GET 구분

- Node22.16.0/npm10.9.2, lockfile 기준 npm ci.
- 관련8파일·100테스트, 전체115파일·1,308테스트 통과. 역할/문서 종류·갱신 target·null/불일치/다중/누락·route/mode 부재·읽음/이동 실패·중복·이미 읽음 GET·순서 역전·계정/역할/중단·복귀 배열·초점 대상과 기존 알림/목록 SSE·미읽음·수율/승인 회귀를 확인했다.
- lint 오류·경고0, 기본/해당 real 빌드 통과. 기존 api.js 정적/동적 import 청크 안내는 남는다. 최종 diff/범위/비밀값 검사를 별도 수행한다.
- 실제 FE5216 프록시에서 pro7·qa8의 정상 인증·알림 목록·미읽음 GET·실제 발생보고서 GET을 확인했다. 현재 GET target을 실제 resolver와 source 확인 기반 memory route 어댑터로 대조했다. 이는 브라우저 이동이나 실제 read 응답과의 결합 검증이 아니다.
- pro 목록3개·qa4개, 전체 미읽음은 양쪽 조회 전후2였다. pro의851 알림4(incident)·6(rca), QA5(incident)·7(rca)는 미읽음 상태로 보존했다. 실제 클릭에 필요한 읽음 허용은 요청하거나 받지 않았으며 이번 범위에서 필요하지 않다.
- incident target은 사건2/851와 사건1/717의 실제 문서 경로로 결정됐고 rca target은 미연결이었다. 717은 양쪽 can_edit=false·can_approve=false다. 과거 알림은 pro1·QA2(incident) 및 QA3(rca)가 읽음 상태였다.
- 진단 스크립트는 auth/login·logout 외 POST, 업무 PATCH, streams를 전송 전 차단한다. 실제 읽음 POST0·업무 쓰기0·진단 SSE0. 별도 진단 세션은 로그아웃했고 사용자 브라우저 쿠키는 접근하지 않았다. 근거는 커밋 밖 `/private/tmp/app-b-nav-api-results.json`에 보존한다.

## 전용 FE와 쓰기 없는 사용자 확인 기록

전용 cwd `/private/tmp/fe-notification-navigation-api`, port5216, PID84604. /api 프록시는 http://127.0.0.1:8000. 공개 모드는 AUTH=real, NOTIFICATION=real, REPORT_QUERY=real, API_REAL=monitoring,yieldHistory,incidentReport이며 all을 사용하지 않는다. 인증·알림 HTTP/SSE·목록 HTTP/SSE·발생보고서·수율은 real, 미연동 RCA/CAPA 본문 등은 기존 mock/안내 범위다.

- 로그인: http://127.0.0.1:5216/#/login
- 공정 목록: http://127.0.0.1:5216/#/reports?q=717
- QA 목록: http://127.0.0.1:5216/#/qa/reports?q=717
- 공정 직접 보고서: http://127.0.0.1:5216/#/reports/incidents/1/incident?code=17&batch=717&docNo=INC-SIM-17-717
- QA 직접 보고서: http://127.0.0.1:5216/#/qa/reports/incidents/1/incident?code=17&batch=717&docNo=INC-SIM-17-717

아래는 사용자에게 안내했던 쓰기 없는 조회 범위다. 공유 계정 pro(공정/7), qa(품질/8)와 기존 비밀번호로 한 역할씩 확인하는 조건이었다. 종/알림센터를 열고 닫아 목록·읽음 표시·전체 미읽음·UI가 유지되는지 확인한다. **이번 절차에서는 모든 [지금 확인하기]를 누르지 않는다. 미읽음 클릭은 읽음 POST와 건수 변경을 일으킨다. 이미 읽음 클릭은 GET이지만 실제 클릭·이동 결합은 이번 사용자 확인 범위에서 제외한다.**

실제 문서 URL로 직접 들어가717 식별자·본문·양쪽 읽기 전용을 확인한다. 목록에서 보고서를 열고 복귀하여 검색/필터/배열/펼침·기존 문맥을 별도로 확인한다. 다른 역할로 전환해 이전 계정의 알림/자료가 섞이지 않는지 확인한다. 직접 문서 조회·목록 왕복은 알림 클릭·읽음·이동 결합 성공 검증이 아니다. 사용자가 안내된 브라우저 조회 검증 완료를 회신했다. 이를 실제 읽음 POST·알림 클릭·문서 이동 결합 성공 또는 역할별·항목별 별도 관찰 기록으로 확대하지 않는다.

브라우저·Safari·Playwright 실행/조작/촬영·권한 요청은 하지 않았다. 기존5192·5196·5206과 C/D 서버/작업본을 보존했다. C #76 → D #77 우선 통합과 컨트롤타워 지정 후속 SHA를 따르며, PR 생성/수정/병합·이슈/댓글/Notion 수정은 하지 않는다.

851 공유 사건 조회·자체 되돌리기 기록 점검은 이 구현과 별도 단위다. 그 결과를 실제 알림 클릭 성공으로 사용하지 않는다.


## 커밋 직전 검증본 대조

현재16파일의 내용 해시가 저장된 검증본과 모두 일치했다. 이후 이 문서의 사용자 확인 상태만 갱신했고 소스·테스트는 동일하므로 기존 자동 검사 결과를 유지하며 전체 검사를 반복하지 않는다. 최종 index의16파일을 내용 해시로 대조하고 index tree를 기록한 뒤 독립 기능 커밋·일반 push한다. 최종 SHA·tree·원격 일치 여부는 완료 보고를 따른다.
