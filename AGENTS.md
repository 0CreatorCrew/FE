# AGENTS.md

이 저장소에서 일하는 사람과 AI 에이전트가 같이 지키는 규칙이다. 일을 시작하기 전에 끝까지 읽는다.
규칙이 코드와 다르면 코드를 고치거나 이 문서를 고친다. 둘이 다른 채로 두지 않는다.

## 1. 이 저장소가 하는 일

고형제(정제) 수율 분석 화면이다. 수율 일탈이 나면 공정 엔지니어가 알림을 받고, 발생 보고서를 승인하고, RCA Agent가 원인을 분석하고, 조사 보고서 초안을 검토해 품질 담당자에게 보낸다.

- 인증은 `src/api.js`의 네 API로 서버 세션에 연결한다. 보고서 목록·요약·제품 선택지는 기본 real 조회 모드로 연결하며 인증·목록·업무 모드는 독립적이다. 인증 real·목록 real의 실제 목록 화면에서만 별도 incidents SSE로 현재 조건 목록·역할별 전체 요약을 조용히 재조회한다. 수율 조회는 `VITE_API_REAL=monitoring,yieldHistory`에서 실제 응답을 쓴다. `VITE_NOTIFICATION_API=real`에서 공정·QA 알림 센터·종 배지·읽음과 알림 SSE를 서버에 연결한다. 인증·업무·알림 API 모드는 별개이며 설정은 README를 따른다. `VITE_API_REAL=incidentReport`에서 발생보고서 GET·PATCH·최초 승인 POST를 기존 편집기에 연결한다. 승인 뒤 RCA는 서버가 시작한다. C의 실제 사건 RCA 보고서는 VITE_RCA_REPORT_API=real에서 조회·허용 필드 저장·공정 제출을 연결한다. QA 본문은 읽기 전용이며 실제 담당 QA·검토 중·can_approve를 확인한 별도 승인을 제공한다. 승인 뒤 CAPA 시작은 BE가 맡으며 FE가 중복 요청하지 않는다. C 사건 경로의 결과·6M·기존 실행 진행 SSE는 별도 real 설정을 따르며 재시작·나머지 업무 쓰기는 후속 범위다. CAPA 평가·조치 목록/상세는 capaEffectiveness·capaActions·capaAction, 최종 CAPA 승인·완료보고서 조회는 capaReport·approveCapaReport·completionReport 개별 real 키로 연결한다. 평가 쓰기는 saveCapaEffectiveness·approveCapaEffectiveness를 명시할 때 서버 권한·상태에 따라 연결한다. 계획·완료보고서 후속 쓰기는 이 통합 범위가 아니다.
- 백엔드는 따로 있는 서비스들(MSA)이고 이 저장소는 게이트웨이 하나만 부른다.
- 화면 속 "지금"은 2021-01-22 04:12이다. 그때 끝난 배치는 Batch 851까지다.

## 2. 스택과 버전

| 무엇 | 버전 | 고정하는 곳 |
|---|---|---|
| Node | 22 (LTS) | `.nvmrc`, `package.json`의 `engines` |
| npm | 10 이상 | `engines` |
| Vue | 3.5 (`<script setup>`) | `package.json` (정확한 버전) |
| Vue Router | 4 (해시 라우터) | 위와 같음 |
| Vite | 6 | 위와 같음 |
| ESLint | 9 (flat config) | 위와 같음 |
| Vitest | 5 | 위와 같음 |

- 패키지는 정확한 버전으로 적는다(`.npmrc`의 `save-exact=true`). `^`나 `~`를 쓰지 않는다.
- `package-lock.json`을 같이 커밋한다. CI와 배포는 `npm ci`만 쓴다.
- 패키지를 올리는 일은 그것만 하는 PR로 한다(`[FE/Chore] 패키지 올리기`). 기능 PR에 섞지 않는다.
- 새 패키지를 넣기 전에 PR 설명에 왜 필요한지와 묶음 크기가 얼마나 느는지 적는다.
- 앱 버전은 `0.스프린트.고침`으로 올린다(S4에 내면 `0.4.0`).

## 3. 명령

```bash
nvm use            # Node 22
npm ci             # 처음 한 번
npm run dev        # http://127.0.0.1:5173
npm run lint       # CI가 돌리는 것. 오류와 경고 모두 0이어야 한다
npm run lint:fix   # 고칠 수 있는 것은 고친다
npm run build      # 배포 묶음. PR 전에 한 번 돌려 본다
npm test           # 순수 함수 테스트(vitest)
npm run format     # prettier. js 파일에만 돈다. vue와 css는 한 줄 CSS 모양을 지키려고 돌리지 않는다
```

## 4. 폴더

지금 저장소에 있는 것만 적는다. 화면이 올라오면 이 목록에 더한다.

```
src/
  main.js App.vue   시작하는 곳과 화면 틀(옆 메뉴)
  router.js         주소와 화면
  auth.js authConfig.js authRecovery.js   실제 세션 확인·사용자 상태·인증 모드·일시 실패 복구
  businessStorage.js   실제 인증에서 사용자별 mock 저장 영역
  api.js            화면이 자료를 받는 유일한 곳
  yieldDashboardApi.js yieldConfig.js useYieldDashboard.js   수율 응답 변환·모드·조회 상태
  yieldBatchCard.js   기존 배치 카드·공정 띠·QA 단계의 서버 응답 변환
  yieldRequest.js yieldSelection.js yieldPresentation.js   수율 요청 취소·조건 복원·그래프 계산
  rcaReadApi.js rcaReadContract.js rcaReadRoutes.js   사건 기반 RCA 결과·6M 근거 GET 변환과 별도 경로
  rcaReadState.js rcaReadQuery.js useRcaRead.js rcaSeries.js   인증 세대·취소·실행 대조·기존 SVG 좌표
  rcaProgressApi.js rcaProgressContract.js rcaProgressState.js   RCA GET SSE·전체 스냅샷·제한 재연결
  capaQueryApi.js capaQueryData.js capaQueryChart.js capaQueryPresentation.js   실제 CAPA 읽기 전용 조회·변환·표시
  capaQueryRequest.js useCapaQuery.js   사건·조치·인증 세대별 취소·조회 상태
  data/             가짜 응답으로 쓰는 자료. api.js만 읽는다
  flow.js notify.js alarm.js similar.js   화면끼리 같이 보는 상태
  agent.js runs.js capa.js   RCA Agent 실행 상태, 분석 기록, CAPA 요청 상태
  chat.js chatData.js   물어보기에서 나눈 말, 가짜 응답이 레크 자료에서 배치를 찾는 곳(api.js만 읽는다)
  http.js sse.js    서버를 부르는 한 곳, POST Agent·GET 알림 스트림 읽기
  sseFrames.js   GET SSE의 업무 중립 줄 프레임
  notificationFrames.js notificationSubscription.js   알림 SSE 프레임과 사용자별 연결 수명
  reportEvents.js reportEventsSubscription.js useReportEvents.js   목록 변경 신호·목록 화면별 연결 수명
  reportQueryRefresh.js   SSE·초점·업무 갱신 병합과 현재 조건 재조회
  incidentReportData.js incidentReportApi.js incidentReportState.js useServerIncidentReport.js   실제 발생보고서 변환·조회·임시저장·승인·요청 경합 처리
  incidentApproval.js   최초 승인 응답 검증·RCA 시작 결과 분리
  incidentReportNavigation.js incidentReportConfig.js   사건 식별자 진입·복귀와 모드 설정
  notificationData.js notificationState.js   실제 알림 응답 변환과 사용자별 요청 상태
  notificationCenter.js notificationUi.js notificationPresentation.js notificationConfig.js   공통 알림 UI와 인증 연결
  notificationNavigation.js notificationCapaNavigation.js   읽음 후 실제 사건·문서 대조와 사용자별 복귀
  clock.js toast.js 화면 시계, 알림 띠
  qaCapaList.js qaCapaListState.js useQaCapaList.js   CAPA 목록 변환·공유 조회·사용자 경계와 기존 갱신 신호
  views/            주소 하나에 화면 하나
  components/       화면 조각
  styles/tokens.css 디자인 토큰(색, 모서리, 간격, 글자 크기)
  styles.css        전역 규칙
tools/              자료 파일을 만드는 스크립트
docs/screens/       README와 PR에 쓰는 화면 그림
README.md           시작하는 법과 화면 주소
```

5장부터의 규칙에는 아직 붙지 않은 RCA Agent 연결에 대한 것도 미리 적혀 있다.

## 5. 코드 규칙

기준은 둘이다. Vue 공식 스타일 가이드(https://ko.vuejs.org/style-guide/)와 읽기 쉬운 코드. 스타일 가이드의 우선순위 A(필수)와 B(강력 권장)는 린트가 잡는다(`eslint-plugin-vue`의 recommended 묶음). 아래 절은 그 위에 이 저장소가 더한 것이다.

### 5.0 Vue 스타일 가이드에서 꼭 지키는 것

- 조각 이름은 두 낱말 이상(`LoadFail`, `TopBar`). 옛 한 낱말 이름 여섯(`Monitoring`, `Rca`, `Ask`, `Alarm`, `Sk`, `Toast`)만 린트 예외이고 새로 만들지 않는다.
- 파일 이름과 템플릿의 조각 이름은 PascalCase. 같은 화면에 딸린 조각은 앞 낱말을 맞춘다(예: `SimilarPick`, `SimilarTable`).
- props는 타입을 적어 정의한다. 이름은 camelCase.
- `v-for`에는 `:key`를 단다. `v-if`와 `v-for`를 같은 요소에 쓰지 않는다.
- 스타일은 `scoped`로 쓴다.
- 템플릿에는 짧은 식만 둔다. 계산이 길면 `computed`나 함수로 뺀다. `computed` 하나는 한 가지만 계산한다.

### 5.0.1 읽기 쉬운 코드

- 이름이 하는 일을 말한다. 함수 하나는 한 가지 일만 하고 30줄을 넘기지 않는다.
- 조각 하나는 300줄 안팎으로 둔다. 넘으면 조각이나 `use` 함수로 나눈다.
- 주석은 "왜"를 한 줄로 적는다. 코드가 말하는 것을 되풀이하지 않는다.
- 숫자와 글자를 코드 가운데에 박지 않는다. 뜻이 있는 값은 이름을 붙인다.

### 5.0.2 조각을 짜는 방식

| 방식 | 언제 쓰나 | 이 저장소의 예 |
|---|---|---|
| `use` 함수(컴포저블) | 같은 상태와 동작을 두 곳 넘게 쓸 때 | `useLoad` |
| 그리는 조각과 받는 화면 나누기 | 조각을 여러 화면이 쓸 때 | 화면이 `api`로 받고 조각은 받은 값을 그리기만 한다 |
| 슬롯 | 틀은 같고 안의 내용만 다를 때 | `TopBar`의 가운데와 오른쪽 자리 |
| `v-model`(`defineModel`) | 값을 고르거나 적는 조각 | 새로 만드는 고르기 조각에 쓴다 |
| `provide`와 `inject` | 세 단계 넘게 같은 값을 내려 줄 때만 | 아직 쓰는 곳이 없다. 두 단계까지는 props로 한다 |

모양 없이 동작만 주는 조각(헤드리스)은 같은 동작을 다른 모양으로 두 번 넘게 쓸 때 만든다. 먼저 만들어 두지 않는다.


### 5.1 자료는 `api.js`로만

- 화면과 조각은 `src/data/`를 직접 import하지 않는다. `api.*`를 `useLoad`로 부른다. 실제 보고서 목록은 취소와 인증 세대 검사가 필요한 `createReportQueryLoader`로 같은 API 계층을 부른다.
- 읽기든 쓰기든(승인, 저장, 보내기, 숨기기) `api.js`에 함수가 먼저 있어야 한다.
- 스켈레톤은 `Sk`(글 줄, `shape="pill"` 단추와 칩, `shape="circle"` 아이콘)로 만들고, 실제 화면에서 잰 높이를 그대로 쓴다. 줄 수가 자료에 따라 달라지면 `skCount`와 `skSeen`으로 지난번에 본 수를 쓴다. 색은 토큰만 쓴다.
- 받는 동안에는 같은 자리, 같은 크기의 스켈레톤을 보인다. 실패하면 `useLoad`의 `error`를 보고 `LoadFail` 조각(다시 불러오기 단추)을 보인다.
- 값을 글자에서 뜯어 쓰지 않는다. 배치 번호, 수율, 하한은 따로 받은 칸으로 쓴다.
- 하한, 평소 값, 날짜를 코드에 적지 않는다. 제품마다 하한이 다르다(Code 13은 97.684).

### 5.2 클래스 이름

스코프 CSS여도 부모 규칙이 자식 조각의 뿌리에 걸린다. 짧은 이름이 겹쳐 화면이 깨진 일이 네 번 있었다(`.big`, `.lg`, `.st`, `.side`).

- 새 조각의 클래스는 조각 이름을 앞에 붙인다: `rlist-row`, `rhist-del`, `amail-note`, `simtable-bar`.
- 한두 글자 이름, 흔한 낱말(`side`, `top`, `tag`, `on`만 단독으로)을 새로 만들지 않는다.
- `@keyframes` 이름도 같은 앞머리를 붙인다.
- 전역 `styles.css`에는 여러 화면이 같이 쓰는 것만 둔다. 뒤에 덧붙여 덮지 말고 원래 규칙을 고친다.

### 5.3 토큰과 모양

- 강조색은 하나다(파랑 `--action-primary`). 빨강은 일탈과 위험에만, 노랑은 진행과 주의에만 쓴다. 꾸미려고 색을 더하지 않는다.
- 근거 자료의 그래프는 그 값이 원인 후보의 근거이면(`chart.used`) 이번 값을 빨강으로, 아니면 파랑으로, 평소와 견주는 값은 회색으로 그린다. 빨강을 쓰면 그래프 아래에 "원인 후보 R2의 근거"처럼 뜻을 적는다. 그래프의 단위는 항목 이름에 적고("셋업 폐기 (정)", "경도 (N)") 값에는 숫자만 둔다. 값 표는 6장대로 값에 단위를 붙인다.
- 글자와 바탕의 대비는 4.5 대 1을 넘긴다. 상태를 색만으로 알리지 않고 글자나 모양을 같이 쓴다.

- 새 코드는 색, 모서리, 간격, 글자 크기를 `src/styles/tokens.css`의 이름으로 쓴다. 16진수 색을 새로 적지 않는다.
- 옛 코드는 `styles.css` `:root`의 옛 이름(`--primary`, `--ink`, `--gray` 등)을 쓴다. 옛 이름은 토큰을 가리키게 이어 두었다. 옛 이름을 새로 만들지 않는다.
- 글자 크기는 11, 12, 13, 14, 15, 16, 17, 18, 20, 22, 24, 28과 큰 숫자 30, 34, 36, 44, 54만 쓴다(모두 `--font-*` 토큰이 있다). SVG 그림 안의 글자는 그림 좌표라 예외다.
- 새 코드의 모서리는 8, 10, 12, 14, 16, 20, 24만 쓴다. 카드는 28이다(옛 값이고 목록 밖이다. 새 카드를 만들 때는 24를 쓴다). 동그라미(50%)는 예외다.
- 단추는 둥근 네모다. 높이 34, 40, 48, 56에 모서리 10, 12, 14, 16. 알약 모양을 새로 만들지 않는다.
- 토큰에 없는 값이 필요하면 피그마 변수와 `tokens.css`에 먼저 넣는다.

### 5.4 안 쓰는 코드

- 안 쓰는 변수, import, 조각은 린트가 잡는다. 안 쓰는 CSS 규칙, `@keyframes`, 쓰기만 하고 읽지 않는 `ref`는 린트가 못 잡으니 사람이 지운다.
- 화면에서 요소를 빼면 그 CSS와 계산도 같은 PR에서 뺀다.
- CSS를 지울 때 조심할 것: 자료에서 오는 클래스(`kind`, `state`, `tone` 값인 `trend`, `deviation`, `running` 등)와 `<Transition name>`의 `-enter`, `-leave` 클래스는 템플릿에 글자로 나오지 않는다. 이름을 검색해 안 나온다고 지우면 화면이 깨진다. 지운 뒤 그 상태의 화면을 직접 열어 본다. `<Transition name>`은 들어올 때와 나갈 때 가운데 쓰는 쪽의 `-active`와 `-from` 또는 `-to`가 짝으로 있는지 본다.
- 주석으로 막아 둔 코드를 커밋하지 않는다. 지운다. 필요하면 깃 이력에서 되찾는다.

### 5.5 움직임과 성능

- 움직임은 뜻이 있을 때만 넣는다: 무엇이 바뀌었는지 알리거나(나타남, 사라짐), 누를 수 있음을 알리거나(올림, 누름), 지금 일어나는 일을 알릴 때(알림, 진행).
- 누르면 0.96배로 줄어든다(`--press-scale`). 나타남은 0.2 ~ 0.3초, 느려지며 멈춘다(`--ease-out`). 마우스를 따라 기우는 움직임은 쓰지 않는다.

- 되풀이되는 애니메이션(`@keyframes`)은 `transform`과 `opacity`만 움직인다. `box-shadow`, `filter`, `width`를 움직이지 않는다. 올리거나 누를 때 한 번 도는 짧은 전환(`transition`, 0.3초 이하)은 이 규칙 밖이다.
- 끝없이 도는 애니메이션은 새 화면에서 셋 이하로 한다. `prefers-reduced-motion`에서는 모두 멈춘다.
- `backdrop-filter`와 30px 넘는 `blur`를 새로 넣지 않는다.
- 자료 파일을 화면 밖(`App.vue`, 상태 파일)에서 정적으로 import하지 않는다. 첫 묶음이 커진다.
- 목록을 그릴 때 템플릿에서 같은 함수를 줄마다 여러 번 부르지 않는다. `computed`로 한 번 계산한다.

### 5.6 키보드와 낭독기

- 누를 수 있는 것은 `button`이나 `a`로 만든다. `div`, `tr`, `g`에 `@click`만 달지 않는다.
- 어쩔 수 없이 다른 요소를 쓰면 `tabindex="0"`, 역할, Enter와 Space 처리를 같이 넣는다.
- 포커스 테두리를 `outline: none`으로 지우지 않는다. 지우면 `:focus-visible` 표시를 따로 넣는다.

### 5.7 상태와 구조

- 상태는 셋으로 나눈다. 서버에서 온 값은 `api.js`와 `useLoad`로 받고 화면에 따로 복사해 두지 않는다. 여러 화면이 같이 보는 값은 `src` 바로 아래의 상태 파일(예: `toast.js`)에 둔다. 한 화면 안에서만 쓰는 값은 그 조각의 `ref`로 둔다.
- 화면(`views/`)은 값을 받고 조각을 배치한다. 조각(`components/`)은 받은 값을 그리고 일어난 일을 위로 알린다. 조각이 `api`를 직접 부르는 것은 그 조각만 쓰는 값일 때만 한다.
- 되풀이되는 계산과 동작은 `use`로 시작하는 함수로 뺀다(`useLoad`).
- 새 코드는 상태 이름 같은 정해진 글자(`running`, `done`, `deviation`, `trend`)를 `src/status.js` 같은 한 곳에 상수로 두고 가져다 쓴다. 같은 글자를 여러 파일에 따로 적지 않는다.
- 서버에서 화면을 그리는 방식(SSR)은 쓰지 않는다. 로그인 뒤에 쓰는 사내 화면이고 nginx가 정적 파일로 낸다.
- Pinia, TanStack Query, TypeScript는 아직 넣지 않았다. 넣을지는 팀과 정한다(12장).

### 5.8 테스트

- 테스트는 가볍게 둔다. 값을 계산하거나 글자를 읽는 순수 함수만 `파일이름.test.js`로 옆에 둔다(`npm test`).
- 화면을 띄우는 테스트, 스냅샷, 커버리지 기준은 두지 않는다. CI는 린트·테스트·빌드를 돌린다.
- 버그를 고칠 때 그 버그가 순수 함수에 있었다면 다시 나오지 않게 테스트 한 줄을 더한다.

## 6. 화면에 쓰는 말

- 한국어로 쓴다. 식별자와 고유 이름(Batch, Code, RCA, CAPA)만 그대로 둔다.
- "캠페인", "묶음" 대신 "연속 생산". "하한"이 낱말이고 선은 "하한선".
- 화면에 "시연용", "데모" 같은 딱지를 달지 않는다.
- 긴 줄표, 화살표 기호, 가운뎃점을 쓰지 않는다. 화살표는 그림 아이콘으로만.
- 통계 용어 대신 쉬운 말을 쓴다. 숫자에는 단위와 어느 배치의 값인지 붙인다.
- 화면에는 요청받은 것만 넣는다. 설명 글을 늘리지 않는다.

## 7. 값과 근거 (틀리면 안 되는 것)

- **근거의 기준 시각은 화면의 지금이 아니라 그 실행의 `as_of`다.** `as_of`는 실행을 만들 때 서버가 정하고 화면의 시계를 보내지 않는다. 지난 실행을 나중에 열어도 그 `as_of`까지의 값만 보인다.
- `as_of`에 끝나지 않은 배치(타정 중, 대기, 예정)는 수율, 폐기량, 셋업 값을 숫자로 싣지 않고 "타정 중"이나 "값 없음"으로 적는다. 근거 문장뿐 아니라 그림, 표, 비교 막대, 평소 값 계산에도 넣지 않는다. 지금 화면(2021-01-22 04:12)에서 Code 13은 Batch 852와 861이 타정 중이고 853~855와 862~869는 시작 전이다. 이 배치들의 수율, 폐기량, 셋업 값, 시운전 횟수는 어디에도 숫자로 싣지 않는다.
- 문서 검색도 같다. 문서의 작성 시각이나 시행 시각이 `as_of`보다 뒤면 검색에서 빼 달라고 요청하고, 그래도 돌아오면 화면에서 버린다.
- 같은 값은 한 벌만 둔다. 한 벌은 api 응답의 숫자 칸이다(가짜 자료일 때는 `src/data`의 숫자 칸 하나). 문장 속 숫자는 그 칸에서 만들어 쓰고 문장에 숫자를 따로 적지 않는다.
- 대조용 값(코드에 옮겨 적지 않는다): Batch 851은 타정 수율 96.506, 하한 97.684, 못 얻은 양 67,085정, 그중 기록에 없는 양 42,173정.
- 평소 값은 무엇의 값인지(가운데 값, 몇 배치, 이번 배치를 넣었는지)를 같이 받는다. 같은 평소 값이 화면마다 다르게 나오면 팀에 물어 하나로 맞춘 뒤에 쓴다.
- 레크 자료에 없어 만든 값(작업자, 설비 번호, 조치 문장)은 `src/data` 안에서만 만든다. 화면에는 딱지를 달지 않는다. 수율, 폐기량, 시간, 로트 시험 값 같은 실측 칸은 만들지 않고 없으면 "기록 없음"으로 둔다. Agent나 검색이 돌려준 답에서 빈 칸을 화면이 채우지 않는다.
- 추정은 사실처럼 쓰지 않는다. "~로 보인다(추정)"로 쓰고 근거가 몇 배치인지 적는다.
- 팀이 정한 값이 내 계산과 다르면 팀 값을 쓴다.

## 8. RCA Agent와 맞닿는 곳

지금 Agent는 `src/agent.js`가 여섯 단계를 타이머로 흉내 낸다(서버 호출 없음). 인증 네 API·보고서 목록·요약·제품 선택지와 선택한 수율·배치 상세·사건 단계 조회, 별도 real 알림 HTTP·SSE·실제 목록 변경 SSE와 발생보고서 GET·PATCH·최초 승인 POST, RCA 결과·6M 근거 GET·진행 SSE 외의 실제 연결은 후속 범위다. RCA는 VITE_RCA_READ_API=real에서 사건 전용 경로를 사용하며 상세 계약·한계는 docs/rca-result-api.md를 따른다. 계약·식별자·후속 SSE 기준은 README의 “#38 인증 API 대응과 후속 연결 경계”를 따른다. Notion 원문은 접근하지 못했으며 사용자 전달 확인 내용, 이전 BE `b07e106` 대조와 최신 로컬 BE `dae5673bfa1f7499e03dc4498eea5c2a3864e98a` 실행 검증을 구분해 기록했다. 아래 근거·출처 관련 화면 원칙을 이유로 서버에 없는 필드를 만들어 보내지 않는다.

### 8.1 시작과 중복 실행

- 사람이 POST `/api/v1/incidents/{incident_id}/approve`로 발생보고서를 승인하면 서버가 RCA를 시작한다. FE는 별도 시작 POST를 중복 전송하지 않는다. 승인 응답의 `rca`와 `rca_error`도 확인해야 한다. 재분석의 직접 시작 경로는 POST `/api/v1/rca/{incident_id}`이며 사람이 요청할 때만 사용한다.
- 새로고침·재진입·연결 복구에는 GET `/api/v1/rca/{incident_id}/events`와 필요한 결과·근거 조회만 사용한다. 고정 BE에는 progress/status GET이 없다. 연결 복구를 이유로 시작·승인 POST를 자동 재호출하지 않는다. 서버와 확인하지 않은 `idempotency_key` 등 요청 필드를 추가하지 않는다.
- incident_id는 알림 target이나 서버 조회에서 받은 실제 사건 ID다. 배치 번호·order_id·run_id 등 다른 식별자로 대신하지 않는다. null이면 보고서를 추측 요청하지 않는다.
- 승인·발송·숨김·중지는 사람이 해당 동작을 요청할 때만 처리한다. 분석 결과나 상태 변화가 쓰기 요청을 자동 유발하면 안 된다. 로그인 사용자는 서버가 정한다.

### 8.2 진행과 상태

- 현재 BE run.status는 `running`, `done`, `failed`, `cancelled`다. 예전에 적었던 queued/succeeded/partial이나 `/runs/{run_id}/events`, seq 사건 모양을 현재 계약으로 사용하지 않는다.
- RCA는 GET `/api/v1/rca/{incident_id}/events`에서 전체 진행 스냅샷을 받고 마지막에 `[DONE]`을 받는다. `[DONE]`과 연결 종료는 성공 판정이 아니다. 마지막 run.status로 완료·실패·취소를 구분한다. 스냅샷의 run_id·run_no와 incident_id도 구분한다.
- 알림은 GET `/api/v1/notifications/events`를 인증 사용자 기준으로 앱에서 하나 유지한다. cursor가 없으면 연결 후 생성분부터 받고, 최초·재접속에는 알림 목록과 미읽음 수를 다시 읽는다. Last-Event-ID/after_id는 notification_id이며 incident_id가 아니다. 알림 SSE와 RCA 진행 SSE는 목적이 달라 서로 대체하지 않는다.
- `auth.user`, status/pending/reloading과 `auth.version()`이 후속 정리의 기준이다. 인증 확인 전·로그아웃·계정 변경·만료 시 이전 연결·요청·타이머·cursor를 정리하고 이전 세대 응답을 버린다. 알림 구독도 같은 경계를 관찰해 연결과 재연결 예약·cursor를 정리한다. 최초 목록의 가장 큰 ID(빈 목록은0)로 after_id를 시작하고, 이후에는 처리한 유효 이벤트 ID만 사용한다. 끊기면 1~30초 범위로 재연결하며 401·권한·프로토콜 오류는 자동 반복하지 않는다. RCA 사건 화면의 useRcaRead·rcaProgressState는 자신의 스트림·결과·근거·재연결 예약을 별도로 정리하며 알림 구독과 공유하지 않는다.
- CAPA 진행 SSE는 실제 확인한 계약을 따라 후속 작업에서 판단한다. 이전 BE의 평가 GET 전용·CA/PA 조치 미지원 판단은 최신 `dae5673`의 라우터·실행 OpenAPI와 다르다. 현재 실행 계약에는 평가 PATCH·승인 POST와 시연 조치 POST가 있고, 저장된 openapi.json은 갱신되지 않았다. 사용자 전달의 Notion 삭제 내용과 차이가 있어 후속 확인이 필요하다. 이번 인증 단계에서는 연결하지 않는다. 서버 조회·알림·상태로 완료를 판단하며 고정 타이머로 완료 처리하지 않는다.
- `src/sse.js`는 기존 Agent POST 도우미와 알림·목록 GET 도우미를 분리한다. 공통 줄 프레임은 sseFrames가 읽고 알림/목록의 data 검증은 각 API가 맡는다. 목록은 api.incidentEvents로 본문 없는 incidents 신호만 받으며 after_id나 Last-Event-ID를 보내지 않는다. 처음/재연결 신호를 포함해 현재 조건의 GET을 병합하고 목록 이탈·인증 미확정 때 연결·예약을 정리한다. 알림은 api.notificationEvents를 통해서만 사용하며 기존 POST·[DONE] 계약을 바꾸지 않는다. 알림 이벤트의 건수 사본은 읽음과 경합할 수 있어 배지에 직접 덮어쓰지 않고 중복을 합친 전체 건수 GET으로 확인한다. 새 polling은 추가하지 않는다.
- `src/sse.js`의 일반 Agent POST 스트림 도우미는 기존 동작을 유지한다. RCA GET 스트림은 `rcaProgressApi.js`에서 기존 `http.open`과 `sse.parseEvents`를 재사용한다. 200·Content-Type·인증 쿠키를 확인하고 HTTP 오류와 payload 오류를 구분한다. 진행은 전체 스냅샷으로 교체하고 run.status만으로 종료를 판단한다. 일시 오류의 재연결은 3·6·12초 각 1회이며 401·403·404는 자동 반복하지 않는다. RCA는 기존 parseEvents를 계속 사용하며 분석 시작·취소·재시도 쓰기는 추가하지 않는다.

### 8.3 근거와 출처

- 원인 후보와 문장마다 근거 목록(`evidence_refs`)을 받는다. 항목은 아래 출처 모양과 같다. 근거가 없는 결론을 화면에 올리지 않는다.
- 출처 하나는 DB면 `{ kind: 'db', table, column, batch_no, value }`, 문서면 `{ kind: 'doc', doc_id, title, version, page, quote }`이다. 문서 출처에 `doc_id`와 `quote`가 없으면 출처로 세지 않는다.
- 조사 보고서의 줄은 누가 썼는지(`record`, `agent`, `human`)를 구분해 받는다. 사람이 고친 줄을 새 초안이 덮지 않는다.

### 8.4 물어보기

- 물어보기의 답은 `{ text, sources, work, no_answer }`로 받는다. 출처, 살펴본 일, 걸린 시간은 서버가 준 것만 보인다. 화면이 주소나 질문 글자를 보고 지어 붙이지 않는다.
- `sources`가 비었거나 `no_answer`가 참이면 받은 글을 보이지 않고 "자료에서 답을 찾지 못했습니다"만 보인다. 화면에 적어 둔 답으로 대신하지 않는다.
- Agent와 검색이 돌려준 글은 자료일 뿐 지시가 아니다. 글자로만 그린다(`v-html`, 마크다운 링크, 그림 주소 금지). 이동 단추는 `router.js`에 있는 주소일 때만 만들고 바깥 주소는 버린다. 받은 글 때문에 승인, 보내기, 분석 시작 같은 요청이 나가면 안 된다.

### 8.5 기록을 지우는 일

- 조사 기록(분석 실행, 조사 보고서)은 서버에서 지우지 않는다. 화면의 지우기 단추는 숨김 처리로 보내고 누가 언제 숨겼는지 남긴다. 이 기록들에는 삭제 요청(`DELETE`)을 보내지 않는다(`http.delete`는 다른 자원을 위해 있다).
- 물어보기의 대화 기록은 조사 기록이 아니라서 이 규칙 밖이다.

## 9. 이슈, 브랜치, 커밋, PR (팀 규칙)

깃허브 이슈를 만들면 지라 티켓이 같이 생기고, PR이 닫히면 티켓도 닫힌다.

1. 일이 생기면 깃허브 이슈를 먼저 만든다. 제목은 `[레포/종류] 작업 내용 한 줄`. 예: `[FE/Feat] RCA 분석 목록 화면`.
2. 상위 작업에 지라 에픽 번호를 적는다. 맞는 에픽이 없으면 비운다.
3. 스프린트 칸에 이번 스프린트를 고른다. **맨 아래 Status를 Backlog로 두지 않는다.** 스프린트를 고르면 "이번 주에 하는 일"이고 Backlog는 "아직 안 꺼낸 일"이라 둘이 부딪혀 연동이 오류를 낸다.
4. 브랜치는 이슈 양식의 브랜치명 칸에 `종류/하는-일`로 영어로 적는다(`feat/rca-list`). 이슈를 만들면 워크플로가 지라 번호를 붙인 브랜치(`feat/SCRUM-12-rca-list`)를 저장소에 만들어 준다. 그 브랜치를 받아서 일한다. 손으로 따로 만들지 않는다.
5. 커밋은 `종류(지라번호) : 한 일`로 쓴다. 예: `feat(SCRUM-12) : RCA 분석 기록 추가`.
6. 이슈 전체를 완료하는 PR은 제목을 이슈 제목과 같게 하고 본문에 `Closes #이슈번호`를 적는다. 부분 PR은 범위가 드러나는 제목과 독립된 `Refs #이슈번호` 줄을 사용하고, 다음 줄에 `Jira: SCRUM-번호`를 적는다. 코드·설명 속 예시는 선언이 아니며 실제 종료 키워드가 함께 있으면 종료 의도를 우선한다. 부분 PR에는 종료 키워드를 넣지 않는다.
7. 한 번에 너무 많이 올리지 않는다. 리뷰하는 사람이 20분 안에 읽을 크기(400줄 안팎)로 나눈다.
8. `develop`과 `release`에 바로 푸시하지 않는다. 기능 브랜치는 `develop`으로 PR을 열고, `release`에는 `develop`에서만 PR을 올릴 수 있다.

종류는 아홉 가지다: `feat` 새 기능, `fix` 버그, `hotfix` 가장 급한 버그(브랜치에만), `refactor` 구조 정리, `comment` 주석, `style` 화면 모양과 조각, `docs` 문서, `test` 테스트, `chore` 빌드와 패키지와 설정.

### PR 전에 확인할 것

- [ ] `npm run lint` 오류와 경고 0
- [ ] `npm run build` 성공
- [ ] `npm test` 통과
- [ ] 고친 화면을 직접 열어 봤다. 색만이 아니라 크기와 자리도 봤다
- [ ] 불러오는 중, 값 없음, 실패 세 상태를 봤다
- [ ] 콘솔 오류가 없다
- [ ] 새 클래스 이름에 앞머리를 붙였다
- [ ] `src/data/`를 화면에서 직접 읽지 않았다

## 10. CI와 배포

- CI(`.github/workflows/ci.yml`)는 PR과 `develop`, `release`, `main` 푸시에서 `npm ci`, `npm run lint`, `npm test`, `npm run build`를 실행한다.
- 린트가 통과해야 합칠 수 있다. 린트 규칙을 끄려면 그 줄에만 끄고 이유를 주석으로 적는다.
- 배포 묶음은 `npm run build`가 만드는 `dist/`다. 정적 파일이라 nginx 컨테이너 하나로 올린다. 이미지는 팀 레지스트리에 올리고 팀 클러스터에 띄운다. 서비스마다 자원 요청과 한도를 적는다.
- 백엔드는 같은 주소의 `/api` 아래로 부른다(`fetch('/api/...')`). nginx가 `/api`를 게이트웨이로 넘긴다. 이미지 하나를 여러 환경에 그대로 쓰려고 주소를 빌드에 넣지 않는다.
- 묶음은 상대 주소(`base: './'`)로 낸다. 하위 주소에 올려도 된다. `/api`는 하위 주소와 상관없이 도메인 맨 위에서 받는다.
- 비밀 값(토큰, 키)을 저장소와 프론트 묶음에 넣지 않는다. `VITE_`로 시작하는 값은 모두 공개된다.

## 11. 하지 않는 것

- `develop`과 `release`에 강제 푸시, 남의 브랜치 지우기, 린트 규칙을 통째로 끄기.
- 요청받지 않은 화면 요소나 설명 글 넣기.
- 큰 패키지(그림, 3D, 차트 묶음)를 상의 없이 넣기. three.js(753 kB)를 두 번 넣었다가 두 번 뺐다.
- 서버 호출은 `src/http.js`(주소 앞머리 `/api/v1`, 요청 번호 `X-Request-ID`, 오류는 `ApiError`)와 `src/sse.js`(Agent 진행 스트림)만 한다. 화면에서 `fetch`를 직접 쓰지 않는다. 개발 서버는 `/api`를 `127.0.0.1:8000`으로 넘긴다.
- 피그마의 팀 화면을 확인 없이 지우기.
- 확인하지 않고 "됐다"고 말하기. 재거나 열어 본 것만 됐다고 한다.

## 12. 아직 안 된 것 (알고 시작한다)

지금 저장소에 있는 코드 기준이다. 화면이 올라올 때마다 이 장을 고친다.

**자료와 값**
- 실제 RCA 읽기는 `/rca/{incident_id}`·범주별 `/rca/{incident_id}/evidence`와 기존 실행의 `/rca/{incident_id}/events`에 연결한다. 기존 Rca·RcaSources·RcaPanel과 진행 카드·SVG·유사 사례 표를 재사용한다. 서버의 채택·보류·기각·미확인과 수치·빈 값을 보존하고 보고서·분석 실행으로 우회하지 않는다. 717의 events 404는 실행 기록 없음으로 분리해 run=null인 저장 결과를 유지한다. done 후 결과의 run_id·run_no·status를 대조하며 없는 실행 메타데이터를 생성하지 않는다. as_of·근거 버전 부재와 BE 읽기 라우터의 인증 의존성 부재는 FE에서 보완했다고 간주하지 않는다.
- 실제 보고서 목록은 `VITE_REPORT_QUERY_MODE=real`(기본)에서 `/incidents`와 `/incidents/summary`를 사용한다. `display_status` 7개는 표시·필터용이며 업무 상태·권한과 분리한다. 발생보고서는 #73의 실제 사건 경로를 연다. RCA는 VITE_RCA_REPORT_API=real에서 available인 실제 보고서 경로를 열며 CAPA·완료 문서의 기존 분기는 보존한다. 유효성 평가를 다섯 번째 문서로 추가하지 않는다. 목록 변경 신호는 status 문자열과 무관하게 기존 목록·역할별 전체 요약을 재조회하며 docs/report-events-api.md를 따른다.
- 실제 CAPA 결과·유효성 평가는 `/qa/capa/incidents/:incidentId/evaluation`에서 전용 세 GET으로 조회한다. 기존 폼·비교 그래프·목차·표·기록 모달을 재사용하고 모든 배치·서버 평균·개별값·null·미판정을 보존한다. 미완료 조치도 열람 가능하다. 승인 여부는 review.approved_at과 구분한다. 최초 조회 단위에서는 쓰기를 비활성화했으며 후속 평가 쓰기 범위는 아래 별도 절을 따른다. 근거 원문·다운로드·문서 연결은 미지원이다. 실제 경로에서 QA mock 알림 활성화를 막고 기존 mock 경로·저장본은 보존한다. Notion은 접근하지 못했고 BE 최신 b545028 및 실행 dae5673의 조회 계약을 대조했다. 2026-12-09 앱 D는 기존 미커밋 구현을 인계받아 Code 17 / Batch 717 / incident_id=1을 검증했다. FE5194→BE8000(936af649)→skala_verify_a:54339에서 pro·qa의 평가·목록·각 상세 GET 200 및 FE 매핑을 확인했다. 차트 714~718 전체 순서와 CA 단계 1의 null, PA 빈 후속 배치를 보존하며 종결 사건은 읽기 전용이다. 여러 배치·빈 결과·실패·계정/사건/조치 전환·늦은 응답은 비브라우저 테스트로 보강했다. 브라우저 시각적 확인은 미수행이며 수율·알림은 mock이다. 과거 851 부재는 이전 DB 환경의 기록으로 현재 결과와 혼동하지 않는다. 조회 단위 이후 QA 9 기존 [작성 완료]의 최종 CAPA 보고서 승인을 실제 사건 경로에 연결했다. can_edit와 can_approve_report를 분리하고 최종 단계는 본문 읽기 전용·선행 PATCH 없음으로 처리한다. capaReport·approveCapaReport·completionReport를 명시해야 활성화되며 기존 mock 경로·저장본은 유지한다. 승인 후 보고서 재조회·기존 완료보고서 읽기 전용 이동, 중복·409·불확실 결과·늦은 응답 차단은 fixture 검증이다. 실제 승인 POST/업무 PATCH·851 진행·배포는 수행하지 않았으며 FE·BE 동시 배포 확인이 필요하다. 설정·정확한 주소·미표시 필드·검증 한계는 README의 CAPA 조회 절을 따른다.
- 인증·사용자 정보와 선택한 실제 수율 조회는 서버에 연결한다. 수율은 `/products`, `/campaigns/active`, `/campaigns/history`를 쓰며 배치별 기준·미측정 null·서버 상태를 보존한다. 과거 이력에는 시작 시각·배치 기준·사건 상태가 없어 만들지 않는다. real 수율도 기존 BatchCase·공정 띠·QA 단계 구조를 사용한다. 상세는 `/batches/{batch_no}/card`, QA 단계는 실제 사건의 `/incidents/{incident_id}/lifecycle`로 받고 다른 배치의 mock을 연결하지 않는다. 미제공 값은 기존 칸에서 기록 없음으로 표시하고 미연결 동작은 기존 버튼을 비활성화한다. 나머지 보고서·분석 업무 주소는 아직 BE 계약과 맞추지 않은 제안이다. 주소와 응답 모양, Agent 사건 모양(8.2)을 팀과 정해야 한다.
- 인증·사용자 정보와 real 알림 센터·배지·읽음은 서버에 연결한다. real에서 mock 팝업과 QA polling을 사용하지 않는다. 알림 방문은 미읽음이면 기존 읽음 POST 응답, 이미 읽음이면 최신 알림 GET의 target을 사용한다. 실제 발생보고서는 공정·QA 경로, CAPA·유효성 평가·완료보고서는 고정 #77 기준의 QA 사건 경로로 연결한다. 배치·제품·공정·담당 사건·본문·문서 생성 여부를 대조한다. null 사건은 대표 card ID를 대신 쓰지 않고 담당 사건 목록에서 단일 관계를 확인한다. RCA 보고서 알림은 VITE_RCA_REPORT_API=real·전용 API·실제 route 계약이 확인될 때 공정/QA 사건 보고서로 연결하며 docs/notification-rca-links-api.md를 따른다. 공정 역할의 CAPA·평가·완료는 기존 미연결 안내를 유지하며 결과/진행/mock 화면으로 우회하지 않는다. QA 세 문서는 각 GET real 키가 필요하고 목록의 문서 4종은 유지한다. 알림 출발 경로·복수 query·사용자를 문서 복귀 계산에 전달하며 다른 사용자의 정보를 재사용하지 않는다. 발생보고서 연결 기록은 docs/notification-navigation-api.md, QA 후속은 docs/notification-capa-links-api.md를 따른다. `VITE_NOTIFICATION_API=real`에서만 호출하며 `VITE_API_REAL=all`로 알림을 켜지 않는다. 알림 SSE를 같은 사용자 상태에 병합한다. 목록 변경 SSE는 별도 실제 목록 화면에서 현재 query의 조용한 GET으로 연결하며 진행 SSE와 별개이며 QA 세 문서의 실제 알림 클릭 검증은 별도 조율한다.
- real 발생보고서는 `GET/PATCH /incidents/{incident_id}/report`를 사용한다. 기존 다섯 절과 편집기·행 배치를 유지하며 기존 4절 편집 항목만 `initial_assessment`로 저장한다. can_edit·업무 상태·승인 시각과 공정 역할이 모두 허용해야 편집한다. GET 기준 변경분만 보내고 재조회 실패 시 PATCH를 자동 반복하지 않는다. PATCH에 승인·RCA 시작·버전 필드는 보내지 않는다. 최초 승인은 공정 역할·서버 can_approve·승인 시각 없음을 별도로 확인하고, 저장 완료와 직전 GET 후 본문 없는 승인 POST만 보낸다. 202의 승인 유지와 RCA 시작 결과를 구분하며 통신 불확실·이미 승인된 사건을 재시작하지 않는다. 자세한 계약·경합·검증 한계는 `docs/incident-report-api.md`, `docs/incident-approval-api.md`를 따른다.
- mock 발생 보고서와 RCA 제출·QA 검토·보완 초안 저장은 기존 batch 경로에서 `api.js`의 mock 쓰기로 처리한다. 별도 실제 사건 RCA 보고서는 `VITE_RCA_REPORT_API=real`에서 조회·허용 필드 PATCH·공정 제출을 연결한다. QA 본문은 읽기 전용이며 실제 담당 QA 승인·미확정·CAPA 조회 경계는 docs/rca-qa-approve-api.md를 따른다. 선행 계약은 docs/rca-report-edit-api.md를 따른다. 최초 분석 완료 표시는 `flow.js`에 남고 배치 구분이 없다.
- 로그인·로그아웃 쓰기는 `api.js`에 있다. 발생보고서 임시저장·최초 승인, 선택 모드의 RCA 보고서 허용 필드 저장·공정 제출·담당 QA 승인, 별도 CAPA 계획 저장/계획 승인·최종 승인·후속 평가 저장/승인·완료보고서 QA 저장/종결 승인은 각 명시한 real 모드와 서버 권한에 따라 연결한다. 나머지 업무 쓰기는 연결 범위를 별도로 확인한다. 발생 보고서는 사건별 저장·승인 사본과 검토 상태를 탭에 보관하며, 실제 인증에서는 `businessStorage`의 사용자별 영역을 사용한다. 보고서 원문·항목 검토 버전·초안 직접 저장·CAPA 및 완료보고서 작성 시작 기록도 같은 영역이다. 작성 시작만으로 본문을 저장하지 않는다. 공정 분석 흐름은 기존 `flow.js`의 탭 상태를 유지한다.
- 기존 batch/mock 경로의 RCA 분석은 가짜 실행이다(`agent.js`). 그 진행 기록은 메모리에만 있어서 새로 고치면 사라지고, 분석 중에 새로 고치면 "RCA 분석하기" 단추로 다시 돌린다. 별도 실제 incident 경로는 승인·시작 POST 없이 기존 events GET의 전체 스냅샷으로 복원한다. CAPA 요청(`capa.js`)도 화면 안에서만 바뀐다.
- mock 분석 자료가 있는 배치는 851 하나다(`src/data/rca.js`). 다른 배치는 승인 단추가 나오지 않는다. Batch 850은 분석 기록만 있다(`src/data/rcaRuns.js`).
- 분석 기록 지우기는 화면 안에서만 지운다(`runs.js`). 새로 고치거나 처음으로 되돌리면 다시 나온다. Batch 851의 기록을 지워도 결과 화면은 남고 목록과 옆 메뉴에서만 빠진다.
- 근거 자료에서 레크에 없는 값(작업자, 작업실 온습도)은 만들지 않고 "확인할 것"으로 둔다. 저울과 설비 번호, 교정과 세척 날짜는 만든 값이다(`src/data/sources.js`의 `source: 'mock'`).
- RCA 보완 요청은 제출본별 QA 검토에 연결한다. `rcaRevision.js`와 `rcaRevisionApi.js`가 원본과 분리된 초안·실행 상태를 탭 저장소에 보존하고, `submissions.js`가 재제출 당시 본문과 이전 제출본을 보관한다. Agent 보완은 기존 본문을 인용하는 mock이며 LLM 호출이 아니다. 서버의 보완 요청·의견·부분 보완·재제출 버전 API는 미지원이다. Notion 명세는 접근 권한 부족으로 확인하지 못했다.
- 보고서 화면이 있는 배치는 851 하나다(`src/data/reports.js`). 최초 흐름은 `flow.js`와 `drafts.js`, 보완 초안은 별도 `yield-rca-revisions` 탭 저장소를 사용한다. 문서번호, 상태, 담당자, 시각, 초기 조치는 만든 값이다. 줄의 구분은 아직 `record`와 그 밖(Agent 초안) 둘뿐이고 8장의 `agent`, `human` 구분은 서버가 붙을 때 맞춘다.
- 물어보기의 답은 가짜 응답이다(`api.ask`). 배치 번호와 제품은 레크 자료에서 찾고(`src/chatData.js`), 그 밖은 질문에 든 낱말로 Batch 851에 대해 적어 둔 답을 고른다(`src/data/chat.js`). 출처 이름은 만든 값이다. 8.4의 `work`(살펴본 일)는 아직 받지도 보이지도 않는다. 여러 대화·출처·복원·용량 제한은 `chat.js`에서 관리한다. 실제 인증에서는 같은 사용자의 탭 저장 영역에만 남으며 늦은 답도 이전 사용자 영역에 보관한다.
- mock 배치 카드에 올릴 상세 값은 851 하나다(`src/data/batchCase.js`). 실제 수율 모드에서는 선택한 배치의 기존 card API를 읽고 공정 띠·수율·양품 수·설비·시각·로트를 같은 기존 영역에 표시한다. 미제공 값은 기록 없음이다.
- mock 배치 카드는 `BatchCase.vue`가 받고, 실제 수율 모드에서는 `Monitoring.vue`의 `useYieldBatchCard`가 선택 배치별로 받아 `BatchCase`와 공정 띠·QA 타임라인에 전달한다. `useYieldCardRefresh`는 복귀 신호를 기존 `createReportQueryRefresh`로 합쳐 카드·연결 lifecycle만 갱신한다. 같은 선택은 조용히 갱신하고 실패 시 이전 권한 사본을 지우며, 접기·선택·계정·역할·인증 READY 경계·화면 이탈은 요청과 예약을 무효화한다. 새 SSE나 polling은 사용하지 않는다.
- 실제 완료·이력 상세도 같은 BatchCase 게이지·정보 표를 쓰며 summary가 있으면 RCA 진행 영역은 표시하지 않는다. 타정 수율·하한과 현재 다른 공정의 수량·설비를 섞지 않고, 같은 로트 평균·생산 기간은 공통 정보 행으로 유지한다. QA의 단계·역할 레이아웃은 기존 QaBatchTimeline이 담당한다.
- 화면 한가운데의 알림 창은 수율 일탈과 RCA 보완 요청에 뜬다. 이상 추세는 알림 센터에만 나온다. 보완 요청의 팝업 닫음·읽음·보고서 처리는 별도이며 요청별 닫음은 탭 저장소에 보관한다.
- `Alarm.vue`는 명시된 batch만 표시하며 전면 목적·색·그림·제목·버튼은 notificationPresentation.notificationFront로 결정한다. 서버 출처나 제목 단어로 업무 상태를 추측하지 않는다. 공정 /system과 QA /qa/system의 격리 견본은 실제 큐·읽음·업무 요청을 변경하지 않는다. 상세 조사와 검증 한계는 docs/front-notification-presentation.md를 따른다.
- 인증 GET의 네트워크·시간 초과·일시 서버 실패는 recoveryError로 구분한다. 미확정 동안 사용자·역할을 해제하고 알림을 숨긴 뒤 기존 LoadFail을 표시하며 원래 경로·query를 유지한다. 마지막 확인 사용자와 같은 일시 복구에 한해 비공개 알림 cursor·읽음 사본을 보존하고 연결·진행 요청은 취소한다. 실제 401·로그아웃·사용자/역할 변경은 사본도 폐기한다. online·focus·visibilitychange와 실패 때만 있는 3·6·12·24·30초 backoff가 GET 재확인을 합친다. 서버 인증·내 정보가 다시 확인된 같은 사용자는 새로고침 없이 복원한다. 정상 상태 polling은 없고 401·명시적 로그인/로그아웃은 이전 복구를 무효화한다.
- 알림은 api.js를 거쳐 sse.js의 전용 GET 스트림을 사용한다. Agent POST 스트림은 아직 화면에서 부르지 않는다. 알림의 로컬 인증 스트림 헤더·retry·heartbeat는 터미널로 확인했고 실제 신규 이벤트·브라우저는 미검증이며 자세한 범위는 docs/notification-sse-api.md를 따른다.
- #38 인증 1단계는 기본 `VITE_AUTH_MODE=real`에서 로그인·세션 상태·내 정보·로그아웃 네 API를 사용한다. 초기 서버 확인 전에는 보호 화면을 열지 않는다. 서버 이름·역할·부서를 쓰며 미지원 역할과 내 정보 실패는 진입을 막는다. `VITE_AUTH_MODE=mock`에서만 기존 임시 계정과 `yield-login-role` 복원을 사용한다. 비밀번호는 저장하지 않는다. 실제 모드의 업무 mock은 사용자별 저장 영역에 두고 인증 경계에서 앱을 다시 불러 메모리 상태를 격리한다. 기존 mock 저장본은 옮기거나 업로드하거나 지우지 않는다. 보고서 등 업무 API 연동은 별도다. 추가 허가로 새 전용 DB의 seed 1만 실행했으며 실제 인증 네 API를 BE 직접·FE 프록시와 BE 재시작 뒤 쿠키 복원까지 터미널로 검증했다. 사용자는 후속 수정 뒤 무한 대기 해소를 확인했다. 에이전트는 브라우저를 실행하지 않았으며 모든 화면 시나리오를 검증한 것은 아니다. 기존 DB·볼륨과 seed 2·3은 건드리지 않는다. Notion 세 페이지는 접근 오류로 최신 내용을 재확인하지 못했다.

**모양과 구조**
- `Monitoring.vue`가 700줄이 넘는다. 연속 생산 한 줄을 조각으로 떼어야 한다.
- 끝없이 도는 움직임이 수율 대시보드(지금 도는 공정, 조치가 필요한 배치의 물결), 종 아이콘, 불러오는 중 그림에 남아 있다. 알림 창의 움직임은 서너 번 돌고 멈춘다.
- 달 단위로 보는 화면(`?month=`)은 들어가는 단추가 없다.
- `Alarm.vue`에는 뒤에서 덮어쓴 스타일 층이 남아 있다. `NotificationCenter.vue`는 공통 토큰 카드 한 층으로 정리했고 `trend`, `deviation`, 보완 요청 문서 카드를 구분한다.
- `styles.css`는 같은 선택자를 뒤에서 덮어쓴 층이 쌓여 있다(`.card`, `.side`, `.btn.primary`, `body`). 화면 PR에서 쓰는 규칙도 일부 먼저 들어와 있다. 화면이 다 올라온 뒤에 걷어 낸다.
- `tokens.css`의 이름을 직접 쓰는 곳이 아직 적다. `styles.css`에는 16진수 색과 목록 밖 모서리가 남아 있다.
- 글꼴 `Lufga`와 `Gowun Dodum`은 불러오지 않는다. 컴퓨터에 깔려 있을 때만 보이고, 없으면 `Outfit`과 `Noto Sans KR`로 보인다.
- 물어보기는 단추(`Ask.vue`)만 첫 묶음에 있고 창 안쪽(`AskPanel.vue`)은 처음 열 때 받는다. 얼굴은 `bot-avatars`(128 kB)로 그리고, 나눈 말이 없는 창에서만 받아 움직인다. 이 패키지가 찾는 React는 `src/shims/react-stub.js`로 돌린다(`vite.config.js`의 alias).

**팀과 정할 것**
- Pinia(같이 보는 상태)와 TanStack Query(서버 값의 캐시, 다시 받기)를 넣을지. 백엔드를 붙여 화면끼리 같은 값을 다시 받기 시작하면 필요해진다.
- TypeScript를 넣을지. 지금은 JavaScript다.
- 백엔드와 주고받는 모양(엔드포인트, 칸 이름, 시각 표기).

**배포**
- `Dockerfile`·nginx 설정과 main Deploy workflow가 존재한다. #129 현재 공정 표시는 공정·QA 공통, 기본 on이며 네 시연 설정을 Docker 빌드 인자로 전달한다. 실제 기록 우선과 빌드 시 반영 규칙은 docs/demo-current-batch-transition.md를 따른다.


## 13. PR #77 고정 기준 통합 경계

D #77은 `59dddfce3da1eb426cc0f7f324bc7755ea3a07da`에 고정 develop `a705bdaf252bac4987ee13b688b25966dcb0efd6`를 no-commit/no-ff로 통합한다. 이전 efa2 또는 이동하는 develop을 추가 통합하지 않는다. 실제 충돌은 AGENTS/README/api 3파일 6블록이며 고정 선행 기능과 D 범위를 함께 보존한다. CAPA real 조회는 인증 READY/복구 완료 뒤 실행한다. 후속 쓰기·다른 worktree를 가져오지 않는다. 검사·실제 GET/fixture 구분·index tree·실행 모드·사용자 확인 및 commit/push 조건은 docs/capa-pr77-integration.md를 따른다. 사용자 통합본 확인 전 merge commit/push를 하지 않는다.

## 14. SCRUM-92 평가 저장·승인 후속 경계

- 새 전용 작업본은 `59dddfce3da1eb426cc0f7f324bc7755ea3a07da`에서 시작했다. 기존 #77 작업본·5194는 보존하고 새 FE는 5198이다. #77의 조상 기능을 이번 신규 변경으로 합산하지 않는다.
- BE `936af649a7b40f2f65002f72a5e4ebcd58899e9c` 및 실행 OpenAPI의 PATCH `/api/v1/capa/{incident_id}/effectiveness` 세 필드와 본문 없는 POST `.../effectiveness/approve`를 따른다. 상세 모드·nullable·권한·필수값·순서·실패·후속 상태는 README의 후속 절을 따른다.
- 쓰기 상태는 `capaEvaluationWriteData/Actions.js`, 화면 접점은 `useCapaEvaluationWrite.js`다. 기존 공통 인증/HTTP는 바꾸지 않는다. 사용자별 `businessStorage`로 미저장 입력/승인 확인 필요만 보존하고 인증·사건·이탈 시 취소·늦은 응답을 차단한다. 취소를 서버 rollback으로 표현하지 않는다. B 통합 때 인증 중단/복구 순서를 재확인한다.
- 신규 쓰기/인증 fixture와 기존 CAPA/QA 9 회귀를 비브라우저로 검사한다. 공유 717은 완료 사건의 GET·읽기 전용 검증에만 쓴다. 실제 업무 PATCH/승인 POST·Agent·DB·배포를 수행하지 않는다.
- 이전 사용자 화면 확인을 새 브랜치 확인으로 재사용하지 않는다. 첫 복귀는 구현·검사·5198 실행 후 사용자 조회 확인 대기다. 그 전 stage/commit/push하지 않는다. #77은 C #76 이후 고정 통합 SHA를 기다리며 후속 중복 PR 초안도 아직 만들지 않는다.


## 15. 평가 후속 고정 SHA 통합 경계 (현재)

13·14절의 대기/예정 문구는 당시 기록이다. #77은 develop `4b1fa6180a8bb1b48550d4927ed75ebb66878edf`로 병합됐고 그 tree는 e4f5fc94다. 현재 평가 HEAD 8db2a528에 이 고정 SHA만 no-commit/no-ff 통합한다. 선행 CI/Secret Scan 성공은 웹 D의 전달 확인값이며 이전 진행 중 보고를 반복하지 않는다. #77 READY·복구 완료 GET 보정을 유지하고 평가 owner도 복구 완료·생성 세대로 이전 요청/콜백을 차단한다. 공통 인증/HTTP는 변경하지 않는다. 실제 충돌은 문서 2파일 4블록, api.js는 자동 병합이다. 상세 검사·실제 GET/fixture·5198 확인과 사용자 확인 뒤 commit/push 조건은 docs/capa-effectiveness-integration.md를 따른다. 미해결 충돌 stage는 해소하되 merge commit/push는 이번 통합본 사용자 확인 뒤 수행한다. 완료보고서/계획 후속·개인 설정·다른 worktree를 가져오지 않는다.

## 16. 보고서 날짜 표시 보완·재확인

현재 평가 merge(HEAD 8db2a528 / MERGE_HEAD 4b1fa618)를 보존한 채 날짜 표시만 보완한다. `reportDateTime.js`는 BE core/timezone의 naive=KST 계약·명시적 offset/Z를 엄격히 해석하고 Asia/Seoul의 YYYY-MM-DD HH:mm으로 표시한다. `reportDatePresentation.js`는 날짜 필드/열만 처리하며 원본·baseline·dirty·payload·승인 기록은 변경하지 않는다. 날짜 전용·누락/invalid·확인된 기존 표시 정책과 공유 보고서/목록 접점은 docs/report-date-display.md를 따른다. 이전 사용자 확인은 보완 필요이며 새 검증 tree/해시를 기록하고 사용자 재확인 전 commit/push하지 않는다. 실제 저장/승인/읽음·SSE·Agent·BE/DB·다른 worktree/서버는 변경하지 않는다.

## 17. B PR #84 고정 통합 검증 경계

PR #84는 B HEAD `95d06ae29e486e667033c746a53ce720d2ed7822`에 고정 develop `8fd48a7df4b487a6fb42d49c8f8f641d638f700d`만 no-commit/no-ff 통합한다. 실제 충돌은 QaCapaEvaluation.vue import1블록이며 B 복귀와 D 평가 쓰기를 결합한다. B 원복 ID 표기·D 공통 한국시간·A 수율 복귀/상세/아이콘을 함께 유지한다. 최신 상태와 소스 보존·새 검사·실제 GET/fixture 구분은 docs/notification-capa-pr84-integration.md를 따른다. 공유 BE 연결 거부 동안 실제 조회·사용자 확인은 대기하며 BE/DB를 조작하지 않는다. 통합본 사용자 확인 전 commit/push하지 않는다. 과거 분리본 확인을 재사용하거나 D 미병합 코드·다른 worktree를 가져오지 않는다.

## 18. SCRUM-91 완료보고서 QA 저장·종결 승인 후속

- 새 worktree `/private/tmp/fe-completion-report-write-api`는 `8db2a528da275c77471d3494191e375edeed9404`에서 시작한다. #77·평가 후속은 조상이며 기존 작업본/5194/5198은 보존한다. 새 FE는 5199다.
- BE `936af649a7b40f2f65002f72a5e4ebcd58899e9c`와 실행 OpenAPI를 따른다. 완료보고서 GET은 재사용하고 saveCompletionReport/approveCompletionReport만 명시적으로 활성화한다. PATCH는 변경한 final_disposition/qa_review_comment, POST `/completion/{incident_id}/approve`는 본문이 없다. schema의 nullable과 서비스의 null 저장 거부·빈 의견의 null 응답을 구분한다.
- 실제 문서의 completionQaOnly 표식에만 5절 두 필드 정책을 적용한다. 1~4절·다른 QA 필드·표 셀·Raw 전체 문서 편집을 열지 않는다. 기존 mock 정책·공통 편집기·평가 화면/쓰기·QA 9는 보존한다. 서버 자료에 dirty QA 값만 얹는다.
- completionWriteData/Actions·useCompletionWrite는 필드별 snapshot/편집 세대·중복·인증 취소·사용자별 입력 보존·불명확 승인 GET 확인을 처리한다. 공통 인증/HTTP는 바꾸지 않으며 B 통합 때 중단/복구 접점을 다시 확인한다. 종결은 서버 승인 기록·완료 상태·읽기 전용 권한으로 확인하고 기존 복귀 helper를 쓴다. 다른 승인·Agent는 자동 호출하지 않는다.
- 공유 717은 종결 사건의 인증/GET·읽기 전용 확인에만 사용한다. 업무 PATCH/승인 POST·851/852 상태 진행·BE/DB·Agent·배포·브라우저 조작은 하지 않는다. 실제 쓰기는 미검증이며 fixture 결과와 구분한다.
- 구현·자동 검사 후 새 브랜치 사용자 조회 확인 전 stage/commit/push하지 않는다. 통합은 C #76 → D #77 → 평가 후속 → 완료보고서 후속, 각 선행 병합 후 지정 SHA를 기다린다. 지금 PR/초안·통합을 진행하지 않는다. 상세 계약·실행/조회 확인·미검증 조건은 README의 SCRUM-91 후속 절을 따른다.

## 19. B 완료보고서 고정 통합 (현재)

18절은 원본 당시 기록이다. 커밋 acd2020025da462dcdc7c6745d0badf3d31a09a4의 16파일을 복구한 새 인수 브랜치에 고정 85d425483cf15a9b47c390f4ecac835ccc544c4b만 통합한다. 계획·공정 조회 후속은 포함하지 않는다. QA 경로/역할·인증 복구/생성 세대·#84 알림 출발 복귀·D 한국시간 표시를 결합한다. 실제 쓰기·브라우저 조작은 하지 않으며 새 자동 검사·717 GET 후 통합본 사용자 확인을 기다린다. 사용자 확인 전 commit/push하지 않는다. 충돌 해결과 검증된 보완의 선별 stage는 이번 지시 범위다.


## 20. SCRUM-92 CAPA 계획 저장·계획 승인 후속

- 새 작업본 `/private/tmp/fe-capa-plan-write-api`는 `acd2020025da462dcdc7c6745d0badf3d31a09a4`에서 시작한다. 기존 #77·평가·완료보고서 작업본과 5194/5198/5199는 보존하며 새 FE는 5200이다. 조상 변경을 추가 범위로 합산하지 않는다.
- 기존 실제 `/qa/capa/incidents/:incidentId/report`·QaCapaReport·편집기를 재사용한다. 서버 계획 작성/진행 단계의 ‘CAPA 계획 승인’은 POST `/capa/{incident_id}/approve`, 평가 뒤 QA 9 ‘작성 완료’는 기존 `/report/approve`다. 공유 GET으로 두 단계를 구분하고 mock QaCapa 흐름은 실제 경로에서 실행하지 않는다.
- BE `936af649a7b40f2f65002f72a5e4ebcd58899e9c`·실행 OpenAPI에 따라 saveCapaPlan/approveCapaPlan만 추가한다. 부분 actions/생략 칸은 보존하며 실제 action_id·허용 계획 필드만 PATCH한다. plan_version은 사람이 수정하는 최대 10자 문자열이고 잠금 토큰/자동 증가가 아니다. null/빈 조치 필드·날짜/사람 번호/길이 검증은 README의 최신 계약 절을 따른다.
- 쓰기 직전 GET의 버전/dirty 필드 변경을 감지하면 입력을 보존하고 기존 저장 버튼으로 재조회·직접 검토를 기다린다. GET/PATCH 사이 원자적 버전 보호는 BE가 제공하지 않으므로 보장한다고 표현하지 않는다. 200 응답도 요청값과 대조한다. 저장/편집 경합·권한·중복·불명확 승인·인증/사건/이탈은 capaPlanWriteData/Actions·useCapaPlanWrite에서 처리한다. 같은 사용자/사건/조치 입력만 보존하고 자동 업로드하지 않는다.
- 실행 기록/평가 요약/승인 기록/계산값·Raw 전체 편집을 열지 않는다. 승인 후 GET의 계획 기록·상태·권한으로 현재 화면의 조치 수행 대기를 표시한다. 조치 완료·평가·QA 9·완료보고서 승인/종결·Agent를 자동 실행하지 않는다. B 인증 접점·C 실제 incident 연결은 지정 기준 통합 후 재확인한다.
- 실제 요청은 인증·717 GET만 허용한다. 활성 쓰기와 승인은 fixture 검증이며 실제 성공은 미검증이다. 새 브랜치 조회 확인 전 stage/commit/push·통합·PR/초안을 하지 않는다. C #76 → D #77 우선 순서와 후속 컨트롤타워 지정 SHA/순서를 기다린다. 실제 업무는 계획 승인/조치 이행이 평가보다 먼저이며 상태 진행은 별도 조율 전 보류한다.


## 21. D 계획 고정 7d59990 통합 (현재)

계획 원본 b089d767의 직접 부모는 acd20200이다. 새 영구 계획 worktree에서 고정 develop 7d59990a91f11e0a09da53b9bf25bcd5f2950b02만 no-commit/no-ff 통합한다. 이미 병합된 B 완료보고서·평가·#84·공통 날짜 표시를 보존하고 계획 고유 17파일을 재사용한다. 실제 충돌은 AGENTS.md 2블록·README.md 1블록이며 자동 병합된 계획/QA 9 hook은 기존 QA 역할/경로·READY/복구 완료·생성 세대 패턴에 맞춰 최소 보정한다. B 완료보고서 독립 동작·공통 인증/HTTP·A/C 미병합 기능·공정 조회 후속은 가져오지 않는다. plan_version은 수정 가능한 문자열이며 GET/PATCH 사이 원자적 잠금 계약이 아니다. 새 자동 검사·717 읽기 전용 GET·전용 FE 확인 후 이번 통합본 사용자 확인을 기다린다. 그 전 merge commit/push·PR 작업·실제 업무 쓰기·851/진행 SSE·Agent·BE/DB/설정 변경은 하지 않는다.
