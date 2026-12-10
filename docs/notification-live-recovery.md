# B 발생보고서 후처리·사건 갱신·실제 알림 팝업 보정

Refs #38
Refs #39
Jira: SCRUM-92

## 기준·보존

고정 FE cfc1118052e981493434747dc1ea5a4a509ff989에서 fix/SCRUM-92-notification-live-recovery를 준비했다. 등록 worktree·B 알림 브랜치·관련 파일 검색·최근 B 작업 기록에서 선행 팝업 복원 변경을 찾지 못했으며, 전역 부재로 단정하지 않는다. 사용자 추가 지시에 따라 B 독립 작업본 하나에서 진행한다. 과거 B 작업본·5204·C/A/D 작업본과 변경·851 자료는 보존한다. fetch의 origin/develop도 고정 SHA와 같았다. 추가 통합·stage·commit·push는 하지 않는다.

## 구현

- IncidentReport의 real 승인 handler는 기존 state의 결과를 기다린다. 확정 승인·RCA running/done·후속 GET 성공·같은 사용자/역할/인증 세대·같은 출발 경로에서만 기존 serverIncidentDashboard로 제품·배치를 전달한다. 정상 성공 장문은 없애고 미확정/시작 실패/이동 실패는 짧게 표시한다. 별도 RCA 시작·mock Agent는 호출하지 않는다.
- useServerIncidentReport는 기존 useReportEvents/createReportQueryRefresh를 재사용한다. 현재 상세가 활성이고 사용자/역할/인증이 확정됐을 때만 incidents 스트림을 사용한다. 신호에 사건 ID가 있다고 가정하지 않고 현재 사건 GET만 조용히 병합한다. 이탈·인증 중단·계정/역할·route 변경은 연결/예약/늦은 응답을 정리한다.
- state의 quiet reload는 쓰기 완료를 기다리고 이후 GET만 수행한다. 최신 서버 권한과 초기 승인 정보를 갱신하며 로컬 입력·조회/저장 중 추가 입력을 보존한다. 다른 사건/제품/배치/문서 응답은 거부한다.
- notificationState는 읽음 응답이 불명확하거나 같은 사용자 인증 중단 때 전송이 취소되면 다음 방문에서 대상 GET으로 먼저 확인한다. GET이 미읽음을 확인해도 그 클릭 안에서 POST를 반복하지 않는다. 확정 거절과 불명확 결과를 구분하고 계정/세대 전환·늦은 응답을 격리한다.
- server 알림 센터의 기존 단일 notifications SSE가 수락한 새 이벤트만 notificationAlarm 큐로 전달한다. 초기 목록·재조회 자체는 팝업을 만들지 않는다. cursor/replay 중복·읽은 항목·계정/역할/로그아웃·suspend를 구분한다. 닫기는 읽음 POST를 하지 않는다.
- App과 Alarm/AlarmMail을 재사용한다. server popup_title/summary/batch/process를 그대로 표시하고 없는 Code/문서번호/과거 수율은 만들지 않는다. 별도 SSE·polling은 없다. 센터와 팝업은 같은 visit/markRead와 새 target 검증을 공유하며 이동 성공 때만 큐에서 제거한다. 이동 실패로 반영된 읽음을 되돌리지 않는다. 동일 팝업의 배경 갱신으로 초점을 반복 이동하지 않는다.
- navigation failure의 중복·취소·가드 차단·그 밖의 오류를 구분한다. 중복 이동은 notificationReentry에 등록된 같은 사용자/역할/세대/사건/경로의 GET 재진입 handler를 요청한다. 취소는 일반 오류/성공으로 표시하지 않는다.

## C/D가 연결해야 하는 최소 접점 (미완료)

C 작업본의 useServerRcaReport.js에 진행 중 변경이 확인되어 이 파일과 ServerRcaReport.vue·QaMonitoring.vue는 수정/복사하지 않았다. 고정 C hook은 route.fullPath/session.key 변경만 관찰하므로 동일 주소의 중복 navigation만으로 보고서 화면이 갱신되지 않는다.

B는 notificationReentry.js의 useNotificationReentry(identity, reload)를 제공하고 발생보고서 hook에 연결했다. C/D는 C hook의 작업이 확정된 뒤 아래 접점을 기존 state/actions에 연결해야 한다. 새 업무 동작이나 강제 remount·임의 query를 추가하지 않는다.

```js
import { useNotificationReentry } from './notificationReentry'
// 기존 C hook의 state/actions/session/auth/route를 사용한다.
useNotificationReentry(() => session().ready && ({
  personId: session().personId, role: session().actor, version: auth.version(),
  path: route.path, incidentId: state.report?.incidentId,
}), () => actions.reload())
```

기존 C actions.reload의 입력 보존·saving/submitting/approving 차단을 유지한다. C GET과 registry 결합은 fixture로 확인하지만 실제 C 화면에 이 handler가 등록된 상태로 보고하지 않는다. 미등록 상태의 중복 진입은 짧은 재조회 실패 안내를 남기며 읽음을 복원하지 않는다. 새로운 주소의 공정/QA 실제 RCA 목적지와 기존 state/query/복귀 계약은 그대로다.

## 과거 A 정책 검토 기록 — 철회되어 적용 금지

고정 BE 3ba4e866에는 RCA 완료가 공정/QA 모두에게 생성되고 제출 알림이 없다. A의 별도 be-notification-policy 작업본(HEAD 3ba4e866, 미커밋 변경)에서는 다음을 확인했다: RCA 완료는 담당 공정, RCA 제출(표시명 RCA 보고서 승인 요청)은 담당 QA, RCA 승인은 담당 공정. 세 유형의 target은 rca다. 이 구현 중 소스를 배포 확정 계약이나 실서버 수신 결과로 표현하지 않는다. B는 유형을 새로 하드코딩/필터링하지 않고 서버 자료·recipient/target을 보존한다. 목록/전체 미읽음/SSE의 기존 잘못된 알림 제외 정책은 A가 동일 조건으로 처리할 접점이며 FE에서만 숨기지 않는다.

## A 대시보드 접점

정상 승인 후 기존 serverIncidentDashboard의 /monitoring?code=제품&batch=배치만 사용한다. A가 배치 카드의 실제 사건으로 RCA 영역을 조회하도록 연결하는 작업과 결합해야 한다. 확인되지 않은 incidentId/query/state를 만들지 않는다. 배치 펼침/RCA 영역의 실제 사용자 관찰은 D 통합 뒤 확인한다.

## 검증·인계

현재 코드의 관련·전체 회귀, lint, 기본/선택 real 빌드와 patch/hash 결과는 저장소 밖 recovery/app-b-live-recovery-20261210의 기록을 따른다. 초기 Node24 engine 오류 뒤 저장소 요구 Node22.16.0으로 npm ci를 수행했으며 패키지/lockfile은 바꾸지 않았다. 수정 뒤 재실행한 최종 기록과 중간 결과를 구분한다.

실제 API·승인·저장·읽음·Agent·SSE·브라우저 조작은 이번 구현에서 실행하지 않았다. 새 FE도 띄우지 않았다. 5204 반영은 D가 C/A 변경과 함께 조율한다. 통합 뒤 사용자 확인은 승인 후 같은 배치 대시보드/RCA 영역, QA 상세의 무새로고침 권한 갱신, 세 알림의 센터/배지/큐, 닫기/읽음 분리, RCA 동일 주소 최신화와 문서 복귀를 대상으로 한다. 실제 업무·읽음 실행은 기존 검증 주체와 중복하지 않도록 조율한다. 이전 사용자 확인을 이 수정본 확인으로 재사용하지 않는다.


## 컨트롤타워 최종 정정 (이전 알림 정책 설명보다 우선)

철회된 A BE 알림 정책은 반영하지 않는다. 현재 BE는 RCA 제출 시 새 알림을 생성하지 않는다. RCA 제출/QA fixture는 서버 계약 근거에서 철회했다.

공정은 서버 유형 CAPA 완료·유효성 평가를 센터와 팝업에서 숨긴다. raw 상태·SSE cursor는 유지한다. 공정 배지는 모든 페이지를 읽고 표시 대상 미읽음 ID를 중복 없이 계산한다. 페이지 순회 실패는 오류로 남기며 서버 전체 건수에서 현재 페이지 숨김 수를 빼지 않는다. QA는 서버의 전체 건수를 유지한다. 삭제·자동 읽음 POST는 없다.

QA의 기존 RCA 완료 알림은 실제 RCA GET에서 같은 사건/배치·검토 중 상태·can_approve가 확인될 때만 승인 요청 표시로 보완한다. 원래 알림 ID/type은 유지하며 새 알림 수신과 구분한다. 제출 이벤트가 없으므로 목록 재조회/재접속 등이 없는 전역 즉시 갱신은 보장하지 않는다.

공정 목적지는 CAPA 승인 -> /monitoring의 같은 code/batch, CAPA 보고서 승인 -> 실제 공정 CAPA 보고서, 완료보고서 승인 -> 실제 공정 완료보고서, RCA 승인 -> 실제 공정 RCA 보고서로 구분한다. 문서별 GET·실제 사건/제품/배치/문서/available 검증을 유지한다. 대시보드 CAPA 영역의 초점과 같은 주소 재조회는 A/D의 영역/재진입 handler 연결이 추가로 필요하며 임의 query/anchor를 만들지 않았다. C에는 B의 실제 재진입 파일·등록/해제 계약을 전달했다. C/D hook 결합 이전 동일 주소 화면 최신화는 완료로 표현하지 않는다.
