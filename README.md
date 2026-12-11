# 일탈딱깔센 AI Agent · Frontend

고형제(정제) 수율 일탈을 알리고, 원인 분석(RCA)과 시정·예방 조치(CAPA)를 담당자가 검토·승인하는 화면입니다.
이 문서는 코드를 넘겨받은 사람이 **환경을 구성하고, 실행하고, 배포하는 방법**을 순서대로 안내합니다.

`Vue 3` `Vite 6` `Vue Router 4` `Vitest 5` `nginx` `Docker` `Amazon EKS` `GitHub Actions`

- 백엔드 저장소: [0CreatorCrew/BE](https://github.com/0CreatorCrew/BE)
- 서비스 주소: `https://p8-3.skala-ai.com` (캠퍼스 망에서만 열림)

## 목차

1. [개요](#1-개요)
2. [화면](#2-화면)
3. [기술 스택](#3-기술-스택)
4. [구성](#4-구성)
5. [폴더 구조](#5-폴더-구조)
6. [시작하기](#6-시작하기)
7. [환경 변수](#7-환경-변수)
8. [외부 서비스와 유료 API](#8-외부-서비스와-유료-api)
9. [검사와 테스트](#9-검사와-테스트)
10. [빌드](#10-빌드)
11. [배포 (CI/CD)](#11-배포-cicd)
12. [인프라](#12-인프라)
13. [운영 가이드](#13-운영-가이드)
14. [보안](#14-보안)
15. [개발 규칙](#15-개발-규칙)
16. [자료 출처](#16-자료-출처)

## 1. 개요

| 항목 | 내용 |
|---|---|
| 목적 | 수율 일탈 한 건을 알림부터 종결까지 한 화면 흐름으로 처리 |
| 사용자 | 공정 엔지니어, 품질 담당자 (역할에 따라 메뉴와 권한이 다름) |
| 방식 | 화면만 담당하는 단일 페이지 앱. 데이터와 AI 분석은 백엔드가 처리 |
| 서버 호출 | 같은 주소의 `/api/v1` (REST, 실시간 알림은 SSE) |
| 그리기 | 브라우저에서만 그림 (서버 렌더링 없음) |

처리 흐름은 이렇습니다.

`수율 일탈 알림 → 발생보고서 승인 → RCA 분석 → RCA 보고서 승인 → CA·PA 승인 → 유효성 평가 → 완료보고서 승인`

## 2. 화면

주소는 해시 라우터를 씁니다. 예: `https://p8-3.skala-ai.com/#/monitoring`

| 역할 | 메뉴 | 주소 | 하는 일 |
|---|---|---|---|
| 공통 | 로그인 | `/#/login` | 계정 로그인, 역할에 맞는 첫 화면으로 이동 |
| 공정 엔지니어 | 수율 대시보드 | `/#/monitoring` | 배치별 수율, 일탈 배치, 사건 진행 단계 |
| 공정 엔지니어 | 과거 이력 | `/#/monitoring/history` | 기간별 수율 이력 |
| 공정 엔지니어 | 보고서 관리 | `/#/reports` | 발생보고서, RCA 보고서 작성과 제출 |
| 공정 엔지니어 | RCA 분석 | `/#/rca` | 원인 후보, 6M·5 Whys, 근거 자료 |
| 품질 담당자 | 수율 대시보드 | `/#/qa/monitoring` | 수율과 CAPA 진행 상태 |
| 품질 담당자 | 보고서 관리 | `/#/qa/reports` | RCA 보고서 검토와 승인 |
| 품질 담당자 | CAPA 관리 | `/#/qa/capa` | CA·PA 승인, 유효성 평가, CAPA·완료 보고서 |
| 공통 | 알림 | 오른쪽 위 종 | 알림 팝업, 알림 센터 |
| 공통 | 물어보기 | 오른쪽 아래 단추 | 근거가 붙은 챗봇 답변 |

화면 그림은 `docs/screens/`에 있습니다.

## 3. 기술 스택

| 구분 | 도구 | 버전 |
|---|---|---|
| 실행 환경 | Node.js | 22 (`.nvmrc`, 다른 버전이면 설치가 멈춤) |
| 화면 | Vue (`<script setup>`) | 3.5.46 |
| 주소 | Vue Router (해시 라우터) | 4.6.5 |
| 빌드 | Vite | 6.4.6 |
| 테스트 | Vitest | 5.1.2 |
| 검사 | ESLint, eslint-plugin-vue, Prettier | 9.39.5 |
| 글꼴 | Pretendard | 1.3.9 |
| 그림 효과 | three, thinking-orbs, bot-avatars | 0.187.0 외 |
| 배포 그릇 | nginx (권한 없는 사용자로 실행) | 1.27 |

버전은 `package.json`에 고정돼 있습니다(`save-exact`).

## 4. 구성

```mermaid
flowchart LR
  U[담당자 브라우저] -->|HTTPS| I[Ingress NGINX]
  I -->|/| F[Frontend 파드 2개<br/>nginx + Vue 정적 파일]
  I -->|/api · /health| B[Backend 파드 2개<br/>FastAPI]
  B --> D[(PostgreSQL)]
  B --> X[OpenAI · Qdrant · LangSmith]
```

- 화면 파드의 nginx는 **파일만 내줍니다.** `/api` 요청은 Ingress가 백엔드로 보내므로 화면 파드까지 오지 않습니다.
- 그래서 화면과 백엔드가 같은 주소를 쓰고, 브라우저의 교차 출처(CORS) 설정이 필요 없습니다.
- 로그인은 서버 세션 쿠키입니다. 화면은 모든 요청에 쿠키를 같이 보냅니다.

## 5. 폴더 구조

```
├── src/
│   ├── main.js · App.vue · router.js   앱 시작점, 틀, 주소
│   ├── views/            주소 하나에 화면 하나 (22개)
│   ├── components/       화면 조각 (65개)
│   ├── api.js            화면이 자료를 받는 유일한 곳 (실제 호출과 가짜 응답이 짝)
│   ├── http.js           서버 호출 한 곳 (/api/v1, 쿠키, 오류 통일)
│   ├── sse.js            실시간 스트림 읽기
│   ├── data/             가짜 응답 자료 (api.js만 읽음)
│   ├── styles/           디자인 토큰, 전역 스타일
│   └── *.test.js         테스트 (207개 파일)
├── docs/                 연동 기록, 화면 그림(screens/)
├── tools/                가짜 자료 생성 스크립트, 테스트용 자료
├── k8s/
│   ├── frontend.yaml     Deployment + Service
│   └── ingress.yaml      바깥 주소를 화면과 백엔드로 나누는 규칙
├── .github/workflows/    검사, 배포, 지라 연동
├── Dockerfile            빌드 단계 + nginx 단계
├── nginx.conf            화면 파드 안의 nginx 설정
├── vite.config.js        빌드 설정, 개발용 프록시
├── .env.example          환경 변수 예시
└── AGENTS.md             코드 규칙, 깃 규칙
```

## 6. 시작하기

### 6.1 준비물

| 필요한 것 | 확인 명령 |
|---|---|
| Node.js 22 | `node -v` |
| npm 10 이상 | `npm -v` |
| (선택) 백엔드 | [BE README](https://github.com/0CreatorCrew/BE) 참고, `http://127.0.0.1:8000`에서 실행 |

### 6.2 설치

```bash
git clone https://github.com/0CreatorCrew/FE.git
cd FE
nvm use          # Node 22로 맞춤. nvm이 없으면 Node 22를 직접 설치
npm ci           # package-lock.json 그대로 설치
```

### 6.3 실행 (백엔드 없이, 가짜 자료로)

화면만 먼저 확인할 때 씁니다. 서버가 없어도 모든 화면이 열립니다.

```bash
VITE_AUTH_MODE=mock VITE_REPORT_QUERY_MODE=mock npm run dev
```

`http://127.0.0.1:5173`을 엽니다. 임시 로그인 화면이 뜨고, 서버 계정 없이 들어갑니다.

### 6.4 실행 (백엔드와 함께)

```bash
cp .env.example .env      # 필요하면 7장을 보고 값을 고침
npm run dev
```

- 개발 서버가 `/api`와 `/health`를 `http://127.0.0.1:8000`으로 넘깁니다(`vite.config.js`).
- 백엔드가 만든 계정으로 로그인합니다. 시연 계정은 공정 엔지니어 `pro`, 품질 담당자 `qa`입니다.
- 비밀번호는 이 저장소에 없습니다. 백엔드 시드 설정에서 정합니다.

### 6.5 명령 모음

| 명령 | 하는 일 |
|---|---|
| `npm run dev` | 개발 서버 (`127.0.0.1:5173`) |
| `npm run lint` | 코드 검사. 오류와 경고가 0이어야 함 |
| `npm test` | 테스트 전체 실행 |
| `npm run build` | 배포용 파일을 `dist/`에 만듦 |
| `npm run preview` | 만든 `dist/`를 로컬에서 열어 봄 |
| `npm run format` | 코드 모양 정리 |

## 7. 환경 변수

**`VITE_`로 시작하는 값은 빌드할 때 코드에 박힙니다.** 실행 중에는 바꿀 수 없고, 값을 바꾸면 다시 빌드해야 합니다.
브라우저에 그대로 보이는 값이므로 **비밀값을 넣지 않습니다.** 이 화면에는 넣어야 할 API 키가 없습니다.

| 변수 | 값 | 뜻 | 배포 기본값 |
|---|---|---|---|
| `VITE_AUTH_MODE` | `real` / `mock` | 서버 로그인 / 역할만 고르는 임시 로그인 | `real` |
| `VITE_REPORT_QUERY_MODE` | `real` / `mock` | 보고서 목록을 서버에서 / 가짜 자료에서 | `real` |
| `VITE_API_REAL` | 기능 이름을 쉼표로 | 서버에서 받을 업무 기능. 비우면 가짜 자료 | 연동이 끝난 기능 목록 (`Dockerfile`) |
| `VITE_NOTIFICATION_API` | `real` / 빈 값 | 알림 센터와 실시간 알림을 서버에 연결 | `real` |
| `VITE_RCA_READ_API` | `real` / 빈 값 | RCA 결과와 진행 상황을 서버에서 | `real` |
| `VITE_RCA_REPORT_API` | `real` / 빈 값 | RCA 보고서를 서버에서 | `real` |
| `VITE_CHAT_API` | `real` / 빈 값 | 챗봇을 서버에 연결 | `real` |
| `VITE_DEMO_CURRENT_*` | 제품·캠페인·배치 번호 | 시연에서 "현재 공정"으로 보일 배치 | 제품 13, 배치 851 |

- `VITE_API_REAL=all`은 쓰지 않습니다. 연동되지 않은 기능까지 오류로 바뀝니다.
- 배포 기본값은 `Dockerfile`에 적혀 있고, 깃허브 저장소 변수(Settings → Variables)에 값을 넣으면 그 값이 우선합니다.

## 8. 외부 서비스와 유료 API

**이 화면은 외부 유료 API를 직접 부르지 않습니다.** 부르는 곳은 백엔드(`/api/v1`) 하나입니다.

AI 기능은 백엔드가 아래 서비스를 불러 처리합니다. 키 발급과 설정은 백엔드 README를 따릅니다.

| 서비스 | 쓰는 곳 | 요금 | 안내 |
|---|---|---|---|
| OpenAI API | RCA·CAPA·Chat Agent의 추론 | 유료 (사용량) | https://platform.openai.com |
| Qdrant Cloud | 규정·SOP·논문 벡터 검색 | 무료 구간 있음 | https://cloud.qdrant.io |
| LangSmith | Agent 실행 기록 | 무료 구간 있음 | https://smith.langchain.com |

## 9. 검사와 테스트

```bash
npm run lint     # 코드 검사
npm test         # 테스트
npm run build    # 빌드까지 되면 통과
```

- 테스트는 서버 없이 돕니다. 서버 호출은 가짜 응답으로 막고 계약(요청·응답 모양)과 상태 흐름을 봅니다.
- 2026-12-11 기준 테스트 파일 207개, 테스트 2,823개가 통과했습니다.
- PR을 열거나 `develop`·`main`에 올리면 깃허브가 같은 세 명령을 돌립니다(`.github/workflows/ci.yml`).

## 10. 빌드

### 10.1 정적 파일

```bash
npm run build      # dist/ 에 생성
npm run preview    # http://127.0.0.1:4173 에서 확인
```

### 10.2 Docker 이미지

`Dockerfile`은 두 단계입니다. 1단계에서 Vue 코드를 정적 파일로 만들고, 2단계의 nginx가 그 파일을 내줍니다.

```bash
docker build -t yield-fe .
docker run --rm -p 8080:8080 yield-fe      # http://localhost:8080
curl http://localhost:8080/healthz          # ok
```

- 이 이미지는 서버 로그인을 쓰도록 빌드됩니다. 화면은 열리지만 로그인하려면 같은 주소의 `/api`에 백엔드가 있어야 합니다.
- 서버용 CPU(x86)로 만들 때는 `--platform linux/amd64`를 붙입니다. 배포 워크플로가 그렇게 합니다.

## 11. 배포 (CI/CD)

### 11.1 가지와 흐름

```
이슈 → 작업 가지(feat/SCRUM-번호-이름) → develop → main
                                    PR·검사      PR·배포
```

- `main`에 올라가면 배포가 자동으로 시작됩니다. **사람이 하는 일은 `develop → main` PR을 합치는 것 하나입니다.**
- `main`으로 가는 PR은 `develop`에서 온 것만 통과합니다(`release-source-check.yml`).
- 배포 PR 제목은 `[Release] vX.Y.Z`로 씁니다.

### 11.2 워크플로

| 파일 | 언제 | 어디서 | 하는 일 |
|---|---|---|---|
| `ci.yml` | PR, `develop`·`main` push | 깃허브 서버 | 검사, 테스트, 빌드 |
| `secret-scan.yml` | PR, 모든 push | 깃허브 서버 | 비밀값이 섞였는지 검사 |
| `release-source-check.yml` | `main`으로 가는 PR | 깃허브 서버 | `develop`에서 온 PR인지 확인 |
| `deploy.yml` | `main` push | **캠퍼스 망의 자체 실행기** | 이미지 빌드, 올리기, 배포 |
| `status.yml` | 직접 실행 | 자체 실행기 | 클러스터 상태 보기 |
| `create-jira-issue.yml` 외 2개 | 이슈, PR | 깃허브 서버 | 지라 티켓과 가지 자동 생성 |

### 11.3 배포가 하는 일 (`deploy.yml`)

1. 코드를 받습니다.
2. 깃허브 신원 증명(OIDC)으로 AWS 역할을 빌립니다. 저장된 AWS 키는 없습니다.
3. Amazon ECR에 로그인합니다.
4. 이미지를 만들어 올립니다. 이름표는 `frontend-<커밋 해시>`이고, 이미 있으면 다시 만들지 않습니다.
5. `k8s/frontend.yaml`에 새 이미지 주소를 넣어 적용합니다.
6. 교체가 끝날 때까지 기다립니다(최대 180초). 실패하면 배포가 실패로 끝납니다.
7. `k8s/ingress.yaml`을 적용합니다.
8. 파드, 서비스, Ingress 상태를 기록에 남깁니다.

배포는 **롤링** 방식입니다. 새 파드를 하나 먼저 띄우고 준비되면 옛 파드를 하나 내립니다. 화면이 끊기지 않습니다.

### 11.4 배포에 필요한 조건

| 조건 | 까닭 |
|---|---|
| 자체 실행기가 켜져 있고 캠퍼스 망 안에 있음 | 클러스터가 캠퍼스 망에서만 닿음. 꺼져 있으면 배포가 대기 |
| 실행기에 Docker, AWS CLI, kubectl 설치 | 빌드, ECR 로그인, 적용에 사용 |
| 깃허브 저장소가 AWS 역할을 빌릴 수 있게 등록됨 | 운영진이 설정. 저장소를 옮기면 다시 등록 필요 |

실행기 등록은 저장소 Settings → Actions → Runners에서 합니다.

### 11.5 되돌리기

자동 되돌리기는 없습니다. 두 가지 방법이 있습니다.

- **권장**: 문제가 된 변경을 되돌리는 PR을 `develop → main`으로 다시 올립니다. 같은 절차로 배포됩니다.
- **급할 때**: 클러스터 권한이 있는 곳에서 `kubectl -n p8-3 rollout undo deployment/frontend`

롤링 방식이라 새 파드가 준비되지 않으면 옛 파드가 남아 서비스는 유지됩니다.

## 12. 인프라

| 항목 | 값 |
|---|---|
| 클라우드 | AWS 서울 리전, Amazon EKS |
| 네임스페이스 | `p8-3` |
| 이미지 저장소 | Amazon ECR |
| 파드 | `frontend` 2개 (요청 CPU 50m·메모리 64Mi, 한도 200m·256Mi) |
| 파드 안 | nginx, 포트 8080, 루트가 아닌 사용자로 실행 |
| Service | `frontend`, 80 → 8080 |
| Ingress | 등급 `public-nginx`, 주소 `p8-3.skala-ai.com`, HTTPS |
| 접속 제한 | 캠퍼스 망 주소만 허용 |
| 상태 확인 주소 | `/healthz` (준비 5초, 생존 20초 간격) |

Ingress 경로는 세 가지입니다.

| 경로 | 보내는 곳 |
|---|---|
| `/api` | 백엔드 |
| `/health` | 백엔드 |
| `/` | 화면 |

nginx 저장 규칙은 두 가지입니다. 이름에 해시가 붙는 `/assets/` 파일은 1년 저장하고, `index.html`은 저장하지 않습니다. 그래서 배포 직후에도 새 화면이 바로 보입니다.

## 13. 운영 가이드

### 13.1 상태 확인

| 확인할 것 | 방법 |
|---|---|
| 화면이 살아 있는가 | `https://p8-3.skala-ai.com/` 접속 |
| 백엔드가 살아 있는가 | `https://p8-3.skala-ai.com/health` |
| 배포가 끝났는가 | 저장소 Actions → Deploy |
| 파드 상태 | Actions → Cluster status를 직접 실행 |

### 13.2 자주 만나는 상황

| 증상 | 원인 | 조치 |
|---|---|---|
| 배포가 "대기 중"에서 안 넘어감 | 자체 실행기가 꺼졌거나 캠퍼스 망 밖 | 실행기 맥을 켜고 망 연결 확인 |
| 화면에 가짜 자료가 보임 | 빌드할 때 연동 스위치가 꺼짐 | 7장의 값을 확인하고 다시 배포 |
| 설정을 바꿨는데 그대로임 | `VITE_` 값은 빌드할 때 정해짐 | 값을 바꾼 뒤 `main`에 다시 배포 |
| 화면은 열리는데 자료가 안 옴 (503) | 백엔드가 아직 안 뜸 | 백엔드 배포 상태 확인 |
| 로그인 뒤 바로 튕김 (401) | 세션 만료, 또는 백엔드 재배포 | 다시 로그인 |
| 주소가 아예 안 열림 | 캠퍼스 망 밖에서 접속 | 캠퍼스 망에서 접속 |
| 같은 커밋을 다시 배포하고 싶음 | 이미지 이름표는 덮어쓸 수 없음 | Actions에서 마지막 배포를 다시 실행 (이미지는 재사용) |

## 14. 보안

- 이 저장소에는 API 키, 비밀번호, 토큰이 없습니다. `.env`는 깃에서 제외됩니다.
- 화면에 넣는 값(`VITE_`)은 누구나 볼 수 있으므로 비밀값을 넣지 않습니다.
- PR과 push마다 비밀값 검사가 돕니다(`secret-scan.yml`, `.gitleaks.toml`).
- 공개 저장소에 자체 실행기가 붙어 있습니다. **모르는 사람의 PR에서 "Approve and run"을 누르지 않습니다.**
- AWS에는 저장된 키 없이 깃허브 신원 증명으로만 들어갑니다.

## 15. 개발 규칙

자세한 규칙은 [`AGENTS.md`](AGENTS.md)에 있습니다. 일을 시작하기 전에 읽습니다.

- 깃허브 이슈를 먼저 만듭니다(`[FE/Feat] 한 줄`). 지라 티켓과 가지가 자동으로 생깁니다.
- 그 가지에서 일하고 `develop`으로 PR을 엽니다. 커밋은 `feat(SCRUM-12) : 한 일`로 씁니다.
- PR 전에 `npm run lint`, `npm test`, `npm run build`를 돌립니다.
- 화면은 자료를 `src/api.js`로만 받습니다. 화면에서 서버를 직접 부르지 않습니다.

연동하면서 남긴 기록은 `docs/`에 있습니다. 이전 README의 작업 기록은 [`docs/integration-history.md`](docs/integration-history.md)로 옮겼습니다.

## 16. 자료 출처

`src/data/`의 배치별 수율과 셋업 값은 Lek(슬로베니아)의 정제 제조 공개 자료에서 뽑았습니다. 제품과 배치 번호는 원자료에서 이미 익명 처리돼 있습니다.

- Žagar, J., Mihelič, J. "Big data collection in pharmaceutical manufacturing and its use for product quality predictions." *Scientific Data* (2022). https://doi.org/10.1038/s41597-022-01203-x (CC BY 4.0)

보고서 상태나 알림 문장처럼 원자료에 없는 업무 값은 `src/data/`에 손으로 적은 가짜 값입니다.
