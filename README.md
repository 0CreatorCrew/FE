# FE

고형제(정제) 수율 분석 화면. 수율 일탈이 나면 공정 엔지니어가 알림을 받고, 발생 보고서를 승인하고, RCA Agent의 분석을 본 뒤, 조사 보고서 초안을 검토해 품질 담당자에게 보낸다.

지금 이 저장소에는 바탕(설정, 디자인 토큰, 공통 조각)과 수율 대시보드(배치 카드, 유사 사례 표, 알림), RCA 분석(목록, 상세, 분석 기록, 근거 자료), 보고서 관리(목록, 발생 보고서, 조사 보고서), 물어보기(오른쪽 아래 단추로 여는 창)가 들어 있다.

## 스택

| 무엇 | 버전 |
|---|---|
| Node | 22 (`.nvmrc`) |
| Vue | 3.5 (`<script setup>`) |
| Vue Router | 4 (해시 라우터) |
| Vite | 6 |
| ESLint | 9, `eslint-plugin-vue` (Vue 스타일 가이드의 필수와 강력 권장 규칙) |
| Vitest | 5 (순수 함수만) |

서버에서 그리지 않는다(SSR 없음). 빌드한 정적 파일을 nginx 컨테이너로 내고, 백엔드는 같은 주소의 `/api` 아래로 부른다.

## 시작하기

```bash
nvm use        # Node 22. 다른 버전이면 npm ci가 멈춘다(.npmrc의 engine-strict). nvm이 없으면 Node 22를 직접 깐다
npm ci
npm run dev    # http://127.0.0.1:5173
```

| 명령 | 하는 일 |
|---|---|
| `npm run dev` | 개발 서버 |
| `npm run lint` | 린트. 오류와 경고가 0이어야 한다(CI가 돌린다) |
| `npm test` | 순수 함수와 서버 호출 테스트 |
| `npm run build` | 배포 묶음(`dist/`) |
| `npm run format` | prettier. js 파일에만 돈다 |

## 화면

| 주소 | 화면 |
|---|---|
| `/#/system` | 디자인 시스템(단추, 칩, 색, 모서리, 글자 크기, 스켈레톤, 실패 화면, 토스트) |
| `/#/monitoring` | 수율 대시보드. 배치를 누르면 아래에 배치 카드가 열린다 |
| `/#/monitoring/history` | 과거 이력 조회 |
| `/#/rca` | RCA 분석 목록. 분석이 있는 배치가 한 줄씩 |
| `/#/rca/851` | 배치 하나의 분석. 분석 중이면 여섯 단계, 끝나면 원인 후보와 6M, 5 Whys. 발생 보고서를 승인해야 들어간다 |
| `/#/rca/851/sources/material` | 근거 자료. 6M 여섯 탭(material, method, measure, machine, man, environment). 분석이 끝나야 들어간다 |
| `/#/rca/850` | 결과 화면이 없는 배치는 분석 기록만 |
| `/#/reports` | 보고서 관리. 배치마다 한 줄, 펼치면 그 배치의 보고서 |
| `/#/reports/851` | 발생 보고서 초안. 승인하면 RCA Agent가 돈다 |
| `/#/reports/851/rca` | 조사 보고서 초안. 분석이 끝나야 들어간다. 고쳐서 품질 담당자에게 보낸다 |

물어보기는 주소가 없다. 어느 화면에서나 오른쪽 아래의 "물어보기" 단추로 연다.

화면만 따로 볼 때 쓰는 주소 값이 셋 있다. `?batch=851`은 그 배치 카드를 연 채로, `?notify=1`은 알림 센터를 연 채로 시작한다. `?month=2021-01&code=13`은 그 달의 연속 생산만 보여 준다(들어가는 단추는 아직 없다).

## 폴더

```
src/
  views/            주소 하나에 화면 하나
  components/       화면 조각
  styles/tokens.css 디자인 토큰
  styles.css        전역 스타일(단추, 칩, 카드, 옆 메뉴)
  api.js            화면이 자료를 받는 유일한 곳(함수마다 서버 호출과 가짜 응답이 짝)
  data/             가짜 응답으로 쓰는 자료. api.js만 읽는다
  flow.js notify.js alarm.js similar.js   화면끼리 같이 보는 상태(승인, 알림, 알림 창, 고른 유사 사례)
  chat.js           물어보기에서 나눈 말(이 탭의 저장소)
  chatData.js       물어보기의 가짜 응답이 레크 자료에서 배치를 찾는 곳. api.js만 읽는다
  shims/react-stub.js  bot-avatars가 찾는 React를 대신하는 빈 껍데기
  http.js           서버를 부르는 한 곳(/api/v1, 요청 번호, 오류 통일)
  sse.js            Agent 진행 스트림 읽기
tools/build_data.py src/data/yieldRuns.json과 chatRuns.json을 만드는 스크립트
docs/screens/       화면 그림
AGENTS.md           코드 규칙, 깃 규칙, 아직 안 된 것
```

## 서버와 잇기

- 화면과 백엔드는 같은 주소를 쓴다. `/`는 화면, `/api`는 백엔드다. 그래서 주소는 `/api/v1/...`처럼 상대 경로로만 적는다.
- 개발할 때는 백엔드를 `127.0.0.1:8000`에 띄워 두면 개발 서버가 `/api`를 그리로 넘긴다.
- 모든 요청에 `X-Request-ID`를 붙인다. 실패하면 `ApiError`에 상태 번호, 서버가 준 글, 요청 번호가 담긴다. 백엔드 로그는 이 번호로 찾는다.
- VS Code로 열면 추천 확장(Vue, ESLint, Prettier)을 설치하라고 뜬다.

## 같이 일하는 법

- 규칙은 `AGENTS.md`에 있다. 사람과 AI 에이전트가 같이 읽는다. 일을 시작하기 전에 읽는다.
- 깃허브 이슈를 먼저 만든다(`[FE/Feat] 한 줄`). 이슈를 만들면 지라 티켓과 브랜치(`feat/SCRUM-12-하는-일`)가 저절로 생긴다. 그 브랜치에서 일하고 `develop`으로 PR을 연다. 커밋은 `feat(SCRUM-12) : 한 일`, PR 본문에 `Closes #이슈번호`.
- PR 전에 `npm run lint`, `npm test`, `npm run build`를 돌리고 고친 화면을 직접 열어 본다.

## 자료 출처

`src/data/yieldRuns.json`의 배치별 수율, `src/data/chatRuns.json`의 끝난 배치 목록과 셋업 값, `src/data/batchCase.js`의 셋업 값은 Lek(슬로베니아)의 정제 제조 공개 자료에서 뽑았다. 제품과 배치 번호는 원자료에서 이미 익명 처리되어 있다.

- Žagar, J., Mihelič, J. "Big data collection in pharmaceutical manufacturing and its use for product quality predictions." Scientific Data (2022). https://doi.org/10.1038/s41597-022-01203-x (CC BY 4.0)

하한 97.684처럼 화면에 나오는 판정 값은 이 자료로 팀이 계산한 것이다. 보고서 상태나 알림 문장처럼 원자료에 없는 업무 값은 `src/data`에 손으로 적은 가짜 값이다.

## 아직 안 된 것

물어보기의 답은 서버가 아니라 화면 안의 가짜 응답이다(배치 번호와 제품은 레크 자료, 그 밖은 Batch 851에 대해 적어 둔 답). 보고서에서 고친 칸은 서버가 아니라 이 탭의 저장소(`src/drafts.js`)에 남는다.

자료는 전부 `src/api.js`로 받는다. 지금은 모든 함수가 가짜 응답(`src/data`)을 주고, 승인과 분석 진행은 브라우저 안에서만 돈다. 백엔드에 화면용 주소가 생기면 `.env`의 `VITE_API_REAL`에 함수 이름을 더해 하나씩 서버로 바꾼다. `AGENTS.md`에는 RCA Agent 연결까지 포함한 규칙이 미리 적혀 있다.
