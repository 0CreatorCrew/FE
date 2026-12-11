# SCRUM-136 / #113 캠페인 배치 자리 및 실제 예정 배치

## 최종 구현

공정·QA 공통 차트에서 실제 batches와 표시 slots를 분리한다. mock은 기존 run.from 기준 기본12자리를 만들고, real은 서버가 제공한 제조지시를 그대로 사용한다. 실제 시작 번호를 최소 수신 번호로 추정하거나 새 BE 계약을 만들지 않는다. 실제 batch_count의 의미도 화면 자리 수와 구분한다.

빈 자리는 불투명도60% 번호 원·세로 점선만 표시한다. 측정 점·숫자·실제 측정값 툴팁·상세·키보드 진입을 제공하지 않고 선/면적을 연장하지 않는다. mock 현재/예정 미측정 배치와 real의 state=예정·수율null에 적용한다. real 현재 공정은 서버 상태를 유지한다. 실제0은 측정값이다.

수신 후 같은 번호는 실제 배치로 대체된다. 기본12칸의 너비를 유지하고 초과 실제 배치는 숨기지 않고 스크롤 영역을 늘린다. 집계·선택·상세·역할·RCA/CAPA는 실제 batches를 사용한다. 표시 제목은 기존 원본 from/to 흐름을 유지하며 실제 응답이850~861이면 그대로 표시한다.

## PR #73 history 계약 대응

- history라는 이유만으로 모든 배치를 done으로 만들지 않는다. 서버의 예정은planned·수율null·완료일null을 유지한다.
- state·order_id·incident_id·배치별 상하한을 보존한다. 명시한 하한null을 캠페인 대표 하한으로 대신하지 않는다. 구형 응답에서 하한 필드 자체가 없었던 경우만 기존 대표 하한 규칙을 유지한다.
- 캠페인 batchCount/plannedCount를 서버 필드에서 보존한다. 완료 집계는 서버 전체batch_count를 사용하고 배열 길이로 계산하지 않는다.
- 예정 배치를 필터로 제거하지 않는다. 실시간과 과거 이력이 같은 공통 SVG·클릭/hover 방어를 사용한다.
- 원본 data·공통 인증/HTTP·권한·SSE/polling·G #129 구현은 수정하지 않았다.

## 2026-12-11 고정 BE 전환과 로컬 DB 반영

- BE 실행 경로 `/Users/kyj/.codex/worktrees/e-official-be/BE`, detached 고정 SHA `4d175ee6ba3ae7e7ebae46883c62ed6bd3c5b34c` (PR #65와 #73 포함), PID87455, http://127.0.0.1:8000.
- 기존 BE `/Users/kyj/Documents/skala/29_final_project/BE-auth-local`, SHA dae5673bfa1f7499e03dc4498eea5c2a3864e98a와 작업본을 보존했다. 이전 PID74174는 종료 신호 후 SSE1개가 남아 인터럽트로 해당 서버의 종료 대기 연결을 취소했다. 다른 담당 FE는 종료하지 않았다.
- DB는 기존127.0.0.1:54338/skala_auth38, skala-auth38-db-1, skala-auth38_pgdata 그대로다. 기존 환경 파일에서 DB·세션 설정을 그대로 전달했다. RDS/배포 전환·전체schema/dump 재적용·DB재생성·sequence reset은 하지 않았다.
- uv sync --frozen으로 고정 uv.lock의 별도 Python3.12 환경을 준비했다. BE 제품 코드 수정·원격push는 없다.
- 공식 schema/ORM과 실제DB를 대조해 누락된 capa_plan nullable report_approver_id INTEGER/report_approved_at TIMESTAMP와 공식FK capa_plan_report_approver_id_fkey만 사용자 추가승인 후 적용했다. 기존 approver_id 복사·승인 기록 채움·상태 보정은 없으며 새 필드는NULL이다. 이후 ORM 누락컬럼0.

## 백업·보존·추가 행

증거 디렉터리: `/Users/kyj/Documents/skala/29_final_project/recovery/e-official-transition-20261211`.

- before.dump: 이번 회차 custom-format 백업. 소유자전용 보관. pg_restore --list와 --file=/dev/null 전체스트림 읽기 검사 통과, 실제DB로 복원하지 않았다.
- SHA256: 4c148a499180999e9a198c730f3a65ca767c421066376bc34e54999b4925cfef.
- fingerprint-before.json / fingerprint-after-startup.json / fingerprint-after-reads.json:48개public테이블 해시·개수. capa_plan은 승인대로 신규2열을 제외한 기존 열을 비교했다. 전환 후 모든 기존 테이블 값 동일.
- 추가 트랜잭션: 기존demo와 같은advisory lock + manufacturing_order/mo_step SHARE ROW EXCLUSIVE, serializable, 짧은lock/statement timeout. 기존850관계/5공정/목표11번호 부재와48테이블 보존값을 실행 직전 검사했다.
- 신규 제조지시11행(851..861, order_id5..15), mo_step55행(각5공정). 중복0, 덮어쓰기0. 제품표준2/캠페인1(920013)/담당공정7/QA8/수량100000정/하한95/상한100은 보존850 및 공식CSV 규칙과 대조했다.
- 지시일은 승인계획의851=2026-12-10..861=2026-12-20. 기존850의2026-11월 날짜·수율은 그대로다. 작업 시작/종료·수율 기록은 생성하지 않았다.
- insert-manifest.json에 생성ID와필드 기록. transaction내 기존행 제외투영 해시 검사 통과. 최종 변한 테이블은 manufacturing_order4→15/mo_step20→75뿐이다. 계정2·사건1·IPC13137행 등 기존 자료 유지. RCA/CAPA 실행행0, 기존사건1상태완료 유지.
- 복구는생성ID만 대상이며 후속 실적/사건/문서/참조가 생기면 자동삭제하지 않는다. 전체dump 덮기·범위DELETE·CASCADE·sequence되감기는 금지한다. 이번에는 복구를 실행하지 않았다.

## 실제 API 확인

공정pro·QAqa 로그인204, 아래모두HTTP200. 쿠키·비밀번호는증거파일/보고서에저장하지 않았다.

| 조회 | 실제 결과 |
|---|---|
| active 제품13 | 캠페인920013,850~861, batch_count12,measured_count1 |
| history 제품13/all | 동일12목록, 캠페인/전체batch_count1,planned_count11 |
|850 | 정상,98.400%,2026-11-24 08:54~14:50(+09:00) 유지 |
|851~861 | 예정,yield_pct/work_start/work_end=null(active);history에는work_start필드가없고yield_pct/work_end=null |
|history 제품17/all | 완료3건,planned_count0,716정상/717종결94.217/718정상 |
|기존자료GET |850·717카드,completion/1,capa/1 모두200,기존종결상태유지 |

official-after-insert-api.json에 원본, fe-real-transform.json에 실제 원본→E변환→표시12개 일치 결과를 보관했다. history는done1/planned11,표시12개,집계1이다. active의batch_count는전체제조지시수12이며완료수로해석하지않는다.

G/A 기준의851은실제예정제조지시 order_id5이며실적·수율·시각·사건이없다. E에서851 POST는0회다. 공유환경변경은완료했으며A가이환경을대조한후851적재를담당한다. G의가상851중복방지는G통합본에서별도확인해야하며E가G를수정하지않았다.

## 검증 범위

### 정적 확인

git diff --check,계약·집계·날짜null·상세진입가드 확인. G와공유하는수율API/공통차트접점은통합시대조가필요하다. 최신develop을E로임의통합하지않았다.

### 자동 테스트

관련3파일89개,전체198파일2695개통과. lint오류/경고0,build성공. Vite의기존api정적/동적import·500kB초과chunk경고는유지된다. 기존테스트삭제/약화없음.

신규회귀는완료1+예정11,history서버집계,상태·사건·상하한보존,실제0/null,명시null하한,active/history예정비선택빈자리를검사한다. 기존1건/3건/후속대체/중간누락/전체미수신계산/12개초과/좌표/이벤트차단검사도유지한다.

공식BE tests/db/test_seed.py의active_campaigns_follow_demo_batches/history_batches_have_state 및tests/db/test_demo.py의load_fills_planned_order/load_and_delete_repeatedly:별도testcontainers PostgreSQL에서4개통과. 실제공유DB에서실적전이·적재·삭제·분석·승인은검증하지않았다.

### 브라우저

E5205실제인증·수율모드에서공정·QA active/history12번호·완료집계1·850실제상세·예정클릭후선택유지를확인했다. 예정SVG는role=img/tabindex없음/점·숫자없음,선/면적연장없음이다.390px양쪽역할에서후미861까지가로스크롤을확인했다(plot376px/scroll1014px).기존모바일사이드바줄바꿈·넘침은이번범위에서수정하지않았다.

E실행의알림모드는기존mock이라공정/QA에mock851알림이보였고닫은뒤실제수율차트를검증했다.이알림을실제851사건발생으로해석하지않는다.수율·인증실제API와명확히구분한다.실제업무API의분석·승인·읽음쓰기는실행하지않았다.검증시콘솔error0.

조회실패·전체미수신화면·실제후속실적추가를공유DB에서브라우저로강제재현하지않았다.그전이/경계는자동·격리테스트결과로구분한다.이미지픽셀일치도판정하지않는다.

## 확인 주소·PR 초안

http://127.0.0.1:5205/#/login 에서기존로컬계정으로진입한다.공정/QA의실시간과과거이력을확인하고,850상세를연뒤851을눌러선택이유지되는지,좁은화면에서861까지스크롤되는지확인한다.

PR제목: `[FE/Feat] 캠페인 기본 12개 배치 자리와 미수신 배치 표시`
base:develop.확인한origin/develop=4468c7e2e0171f48c386815bb0ac7e306e22e188.E와분기돼있으며최신develop통합은하지않았다.Monitoring.vue/yieldDashboardApi.js접점변경을통합시대조해야한다.

```markdown
## 🔗 관련 이슈
Refs #113
Jira: SCRUM-136

## ✨ 작업 내용
- 공정·QA 공통 차트에 기본12개 mock 자리와 실제 예정 배치의 비선택 빈 표시를 적용했습니다.
- BE #73 history의 예정·nullable 측정/완료일·planned_count·완료 batch_count와 기존 상태·사건·배치 기준을 보존합니다.
- 고정 BE 4d175ee6 및 기존 로컬 DB에서 공정·QA 실제 active/history 850~861, 완료1/예정11과 기존717·850 자료 보존을 확인했습니다.
- 관련89개·전체2695개 테스트, lint·build,390px 공정·QA 브라우저 검증 및 BE격리DB4개 검증을 통과했습니다.
- 공유DB의 실제 후속 실적 전이는 A 담당으로 미실행입니다. 조회실패·전체미수신의 브라우저 강제 재현은 남은 확인 범위여서 이슈를 닫지 않습니다.

## ✅ 체크리스트
- [ ] 이슈의 완료 조건을 모두 충족했어요
- [x] 로컬에서 동작을 확인했어요
```

PR생성/병합·BE신규제품코드·BEpush·Notion수정은하지않았다.


## 후속 UI 확인

빈 배치 점선은 실제 배치와 같은 TOP~TOP+PLOT+8 기준으로 맞췄다. 번호 원은 양쪽 모두 반지름20, 중심y160, 번호15px/600이다. 불투명도60%는 유지한다. 기존 공통 hover 팝업을 재사용해 빈 배치에도 ‘예정 / 타정 수율: 아직 시작 전’을 표시한다. 실제 측정값은 넣지 않으며 클릭·Enter·Space의 상세 진입 차단은 유지한다. 실시간·과거 이력 브라우저에서 상태 팝업을 확인했다.

E의 .env.local은 현재 인증·수율·알림·보고서·RCA·CAPA의 지원 모드를 모두 real로 지정한다. 알림 센터의 기존717 기록·미읽음0을 확인했다. 미연동 구형 함수는 mock으로 대체하지 않고 미지원 오류를 유지한다. 서버는 실제 모드를 유지하며, mock 기본 회귀 테스트는 다음처럼 테스트 프로세스에서만 기본 모드를 명시한다.

```sh
VITE_AUTH_MODE=mock VITE_REPORT_QUERY_MODE=mock VITE_API_REAL= VITE_NOTIFICATION_API=mock VITE_RCA_READ_API=mock VITE_RCA_REPORT_API=mock npm test
```

전체2695개 테스트·lint·실제모드build 통과. 실제모드 .env.local을 그대로 물려받은 최초 회귀는65건 실패했으며, 기본 mock 사례에 real 미지원 함수가 선택된 환경 충돌이었다. 테스트 내용이나 검증을 삭제/약화하지 않고 위 명령으로 기존 기본 환경을 분리해 재검증했다.

## PR #130 고정 develop 통합

2026-12-11, E HEAD aba1365에 확인한 develop 4468c7e2e0171f48c386815bb0ac7e306e22e188을 no-commit/no-ff로 병합했다. Monitoring.vue 3블록과 yieldDashboardApi.test.js 1블록을 양쪽 내용 보존으로 해소했다. merge/rebase의 자동 ours/theirs 선택이나 테스트 삭제는 하지 않았다.

- toggle은 빈 자리·undefined와 filler를 각각 차단한다. 캠페인 단추는 E의 빈 목록 비활성화와 develop의 filler 접근성/선택 차단을 유지한다. SVG는 E slots·팝업과 develop filler aria-disabled를 함께 쓴다.
- API의 자동 병합 결과는 E의 #73 변환·집계·nullable 필드를 유지하면서 develop의 withFillerCampaign 연결을 보존한다. 표시용 880~887은 서버가 반환한 제조지시가 아니라 develop에서 추가한 filler이며, 실제 850~861 목록·이력 집계와 구분한다.
- 통합 회귀는 filler 8개 유지(12칸 임의 확장 없음), 현재 공정884 유지, 예정3개, 원본 객체 보존과 두 종류 배치의 상세 차단을 추가 확인한다.
- 실제 모드 브라우저에서 원본 캠페인12개와 filler8개, 예정 상태 팝업을 확인했고 콘솔error0이었다. 이 시점 서버에서851 실적94.002%가 조회돼 원본 줄은 측정2/빈10으로 표시됐다. 이 실적 적재는 E 작업에서 실행하지 않았다.
- 최신 develop을 다시 바꾸거나 G #129 구현을 가져오지 않았다. 공유 BE/DB 쓰기·재기동도 이번 충돌 해결에서 하지 않았다.
