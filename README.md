# 일탈딱깔센 AI Agent · Frontend

고형제(정제) 수율 일탈을 알리고, 원인 분석(RCA)과 시정·예방 조치(CAPA)를 담당자가 검토·승인하는 화면입니다.

![node](https://img.shields.io/badge/Node.js-22-5FA04E?logo=nodedotjs&logoColor=white)
![vue](https://img.shields.io/badge/Vue-3.5.46-4FC08D?logo=vuedotjs&logoColor=white)
![vue-router](https://img.shields.io/badge/Vue_Router-4.6.5-4FC08D?logo=vuedotjs&logoColor=white)
![vite](https://img.shields.io/badge/Vite-6.4.6-646CFF?logo=vite&logoColor=white)
![vitest](https://img.shields.io/badge/Vitest-5.1.2-6E9F18?logo=vitest&logoColor=white)
![eslint](https://img.shields.io/badge/ESLint-9.39.5-4B32C3?logo=eslint&logoColor=white)
![nginx](https://img.shields.io/badge/nginx-1.27-009639?logo=nginx&logoColor=white)
![docker](https://img.shields.io/badge/Docker-multi--stage-2496ED?logo=docker&logoColor=white)
![kubernetes](https://img.shields.io/badge/Amazon_EKS-replicas_2-326CE5?logo=kubernetes&logoColor=white)
![actions](https://img.shields.io/badge/GitHub_Actions-CI%2FCD-2088FF?logo=githubactions&logoColor=white)
![tests](https://img.shields.io/badge/tests-2%2C823_passed-brightgreen)

| | |
|---|---|
| 서비스 주소 | `https://p8-3.skala-ai.com` (캠퍼스 망에서만 열림) |
| 백엔드 저장소 | [0CreatorCrew/BE](https://github.com/0CreatorCrew/BE) |
| 문의 | 이 저장소의 [Issues](https://github.com/0CreatorCrew/FE/issues) |

![수율 대시보드](docs/screens/polish-dashboard-after.png)

## 목차

| 처음 온 사람 | 운영하는 사람 |
|---|---|
| [1. 5분 만에 실행하기](#1-5분-만에-실행하기) | [7. 환경 변수](#7-환경-변수) |
| [2. 무엇을 하는 화면인가](#2-무엇을-하는-화면인가) | [8. 빌드](#8-빌드) |
| [3. 시스템 구성](#3-시스템-구성) | [9. 배포 (CI/CD)](#9-배포-cicd) |
| [4. 기술 스택](#4-기술-스택) | [10. 인프라](#10-인프라) |
| [5. 폴더 구조](#5-폴더-구조) | [11. 문제 해결](#11-문제-해결) |
| [6. 개발 환경과 명령](#6-개발-환경과-명령) | [12. 외부 서비스와 유료 API](#12-외부-서비스와-유료-api) |
| | [13. 보안](#13-보안) |
| | [14. 더 읽을 문서](#14-더-읽을-문서) |

## 1. 5분 만에 실행하기

**준비물**: Node.js 22, npm 10 이상

```bash
git clone https://github.com/0CreatorCrew/FE.git
cd FE
nvm use        # Node 22
npm ci
VITE_AUTH_MODE=mock VITE_REPORT_QUERY_MODE=mock npm run dev
```

`http://127.0.0.1:5173`을 엽니다. 백엔드 없이 가짜 자료로 모든 화면이 열립니다.

> 백엔드와 함께 띄우려면 [6. 개발 환경과 명령](#6-개발-환경과-명령)을 보세요.

## 2. 무엇을 하는 화면인가

수율 일탈 한 건을 알림부터 종결까지 처리합니다.

```mermaid
flowchart LR
  A[일탈 알림] --> B[발생보고서 승인]
  B --> C[RCA 분석]
  C --> D[RCA 보고서 승인]
  D --> E[CAPA 승인]
  E --> F[유효성 평가]
  F --> G[완료보고서 승인]
  classDef pe fill:#e8f3ff,stroke:#3182f6,color:#191f28
  classDef qa fill:#f2f4f6,stroke:#4e5968,color:#191f28
  class A,B,C pe
  class D,E,F,G qa
```

파란 칸은 공정 엔지니어, 회색 칸은 품질 담당자가 맡습니다.

### 화면 목록

| 역할 | 메뉴 | 주소 | 하는 일 |
|---|---|---|---|
| 공통 | 로그인 | `/#/login` | 계정 로그인 |
| 공정 엔지니어 | 수율 대시보드 | `/#/monitoring` | 배치별 수율, 일탈 배치, 진행 단계 |
| 공정 엔지니어 | 보고서 관리 | `/#/reports` | 발생·RCA 보고서 작성과 제출 |
| 공정 엔지니어 | RCA 분석 | `/#/rca` | 원인 후보, 6M·5 Whys, 근거 |
| 품질 담당자 | 수율 대시보드 | `/#/qa/monitoring` | 수율과 CAPA 진행 상태 |
| 품질 담당자 | 보고서 관리 | `/#/qa/reports` | RCA 보고서 검토와 승인 |
| 품질 담당자 | CAPA 관리 | `/#/qa/capa` | CAPA 승인, 유효성 평가, 완료보고서 |
| 공통 | 알림 | 오른쪽 위 종 | 알림 팝업, 알림 센터 |
| 공통 | 물어보기 | 오른쪽 아래 단추 | 근거가 붙은 챗봇 |

### 주요 화면

핵심 기능 열 장입니다. 수율 일탈 알림에서 시작해 RCA 분석, RCA 보고서, CAPA, 유효성 평가로 이어지는 시연 흐름 차례입니다. 그림은 프론트만 띄운 가짜 자료(mock) 화면에서 찍었습니다.

| 수율 대시보드 | 수율 일탈 알림 |
|---|---|
| ![수율 대시보드](docs/readme/screens/01-dashboard.png) | ![수율 일탈 알림](docs/readme/screens/02-alarm-deviation.png) |

| 배치 카드(수율 일탈) | RCA Agent 분석 중 |
|---|---|
| ![배치 카드(수율 일탈)](docs/readme/screens/04-batch-card.png) | ![RCA Agent 분석 중](docs/readme/screens/06-rca-agent-running.png) |

| RCA 분석 결과 | RCA 보고서 편집 |
|---|---|
| ![RCA 분석 결과](docs/readme/screens/07-rca-result.png) | ![RCA 보고서 편집](docs/readme/screens/11-rca-report.png) |

| CAPA 계획 | 유효성 평가 |
|---|---|
| ![CAPA 계획](docs/readme/screens/17-capa-plan.png) | ![유효성 평가](docs/readme/screens/20-effectiveness.png) |

| 보고서 관리 | 물어보기 |
|---|---|
| ![보고서 관리](docs/readme/screens/12-report-list-process.png) | ![물어보기](docs/readme/screens/13-ask.png) |

<details>
<summary>나머지 화면 15장 보기</summary>

#### 공정 엔지니어

| 알림 센터 | 발생 보고서 편집 |
|---|---|
| ![알림 센터](docs/readme/screens/03-notification-center.png) | ![발생 보고서 편집](docs/readme/screens/05-incident-report.png) |

| RCA 분석 상세 | RCA 근거 자료 |
|---|---|
| ![RCA 분석 상세](docs/readme/screens/08-rca-detail.png) | ![RCA 근거 자료](docs/readme/screens/09-rca-evidence.png) |

| RCA 분석 목록 |
|---|
| ![RCA 분석 목록](docs/readme/screens/10-rca-list.png) |

#### 품질 담당자

| RCA 보고서 검토 요청 알림 | RCA 보고서 검토 |
|---|---|
| ![RCA 보고서 검토 요청 알림](docs/readme/screens/14-alarm-review-request.png) | ![RCA 보고서 검토](docs/readme/screens/15-rca-review.png) |

| CAPA Agent 분석 중 | CAPA 분석 상세 |
|---|---|
| ![CAPA Agent 분석 중](docs/readme/screens/16-capa-agent-running.png) | ![CAPA 분석 상세](docs/readme/screens/18-capa-detail.png) |

| CAPA 조치 결과 알림 | CAPA 보고서 |
|---|---|
| ![CAPA 조치 결과 알림](docs/readme/screens/19-alarm-capa-result.png) | ![CAPA 보고서](docs/readme/screens/21-capa-report.png) |

| 완료 보고서 | CAPA 관리 목록 |
|---|---|
| ![완료 보고서](docs/readme/screens/22-completion-report.png) | ![CAPA 관리 목록](docs/readme/screens/23-capa-list.png) |

| 보고서 관리(품질 담당자) | 조치 완료 뒤 수율 대시보드 |
|---|---|
| ![보고서 관리(품질 담당자)](docs/readme/screens/24-report-list-quality.png) | ![조치 완료 뒤 수율 대시보드](docs/readme/screens/25-dashboard-closed.png) |

</details>

화면 그림 전체는 [`docs/screens/`](docs/screens)와 [`docs/readme/screens/`](docs/readme/screens)에 있습니다.

## 3. 시스템 구성

![시스템 아키텍처](docs/readme/architecture.png)

이 저장소가 맡는 부분은 **Frontend × 2** 입니다.

| 알아 둘 점 | 내용 |
|---|---|
| 화면 파드가 하는 일 | nginx가 빌드된 파일을 내주는 것 하나 |
| `/api` 요청 | Ingress가 백엔드로 보냄. 화면 파드까지 오지 않음 |
| 교차 출처(CORS) | 화면과 백엔드가 같은 주소라 필요 없음 |
| 로그인 | 서버 세션 쿠키. 모든 요청에 쿠키를 같이 보냄 |
| 실시간 알림 | SSE (`/api/v1/notifications/events`) |

### 화면 안의 구조

```mermaid
flowchart LR
  V[views<br/>화면] --> C[components<br/>화면 조각]
  V --> A[api.js<br/>자료 창구]
  A -->|실제| H[http.js · sse.js]
  A -->|가짜| D[data/]
  H --> S[(백엔드 /api/v1)]
```

화면은 자료를 **`src/api.js`로만** 받습니다. 실제 서버를 부를지 가짜 자료를 쓸지는 환경 변수로 정합니다.

## 4. 기술 스택

| 구분 | 도구 | 버전 |
|---|---|---|
| 실행 환경 | Node.js | 22 |
| 화면 | Vue (`<script setup>`) | 3.5.46 |
| 주소 | Vue Router (해시 라우터) | 4.6.5 |
| 빌드 | Vite | 6.4.6 |
| 테스트 | Vitest | 5.1.2 |
| 검사 | ESLint, Prettier | 9.39.5 |
| 배포 그릇 | nginx (루트가 아닌 사용자) | 1.27 |

버전은 `package.json`에 고정돼 있습니다.

## 5. 폴더 구조

```
├── src/
│   ├── main.js · App.vue · router.js   시작점, 틀, 주소
│   ├── views/            주소 하나에 화면 하나 (22개)
│   ├── components/       화면 조각 (65개)
│   ├── api.js            자료를 받는 유일한 곳
│   ├── http.js · sse.js  서버 호출, 실시간 스트림
│   ├── data/             가짜 응답 자료
│   ├── styles/           디자인 토큰, 전역 스타일
│   └── *.test.js         테스트 (207개 파일)
├── docs/                 연동 기록, 화면 그림
├── k8s/                  frontend.yaml, ingress.yaml
├── .github/workflows/    검사, 배포, 지라 연동
├── Dockerfile            빌드 단계 + nginx 단계
├── nginx.conf            화면 파드의 nginx 설정
├── vite.config.js        빌드 설정, 개발용 프록시
└── .env.example          환경 변수 예시
```

## 6. 개발 환경과 명령

### 백엔드와 함께 실행

```bash
cp .env.example .env
npm run dev
```

| 항목 | 값 |
|---|---|
| 화면 | `http://127.0.0.1:5173` |
| 백엔드 | `http://127.0.0.1:8000` ([BE README](https://github.com/0CreatorCrew/BE) 참고) |
| 프록시 | 개발 서버가 `/api`, `/health`를 백엔드로 넘김 |
| 시연 계정 | 공정 엔지니어 `pro`, 품질 담당자 `qa` |
| 비밀번호 | 이 저장소에 없음. 백엔드 시드 설정에서 정함 |

### 명령

| 명령 | 하는 일 |
|---|---|
| `npm run dev` | 개발 서버 |
| `npm run dev:api` | 연동이 끝난 API를 모두 실제 서버로 켠 개발 서버 |
| `npm run lint` | 코드 검사 (오류·경고 0이어야 통과) |
| `npm test` | 테스트 전체 |
| `npm run build` | 배포용 파일을 `dist/`에 생성 |
| `npm run preview` | `dist/`를 `127.0.0.1:4173`에서 확인 |
| `npm run format` | 코드 모양 정리 |

### 테스트

| 항목 | 값 |
|---|---|
| 규모 | 파일 207개, 테스트 2,823개 (2026-12-11 통과) |
| 서버 필요 여부 | 필요 없음. 서버 호출은 가짜 응답으로 막음 |
| 자동 실행 | PR과 `develop`·`main` push마다 (`ci.yml`) |

### 개발 규칙

| 항목 | 규칙 |
|---|---|
| 시작 | 깃허브 이슈 먼저 (`[FE/Feat] 한 줄`). 지라 티켓과 가지가 자동 생성 |
| 가지 | `feat/SCRUM-번호-이름` → `develop`으로 PR |
| 커밋 | `feat(SCRUM-12) : 한 일` |
| PR 전 | `npm run lint`, `npm test`, `npm run build` |
| 자세한 규칙 | [`AGENTS.md`](AGENTS.md) |

## 7. 환경 변수

> **`VITE_` 값은 빌드할 때 코드에 박힙니다.** 실행 중에는 못 바꾸고, 바꾸면 다시 빌드해야 합니다.
> 브라우저에 그대로 보이므로 **비밀값을 넣지 않습니다.** 이 화면에는 넣어야 할 API 키가 없습니다.

| 변수 | 값 | 뜻 | 배포 기본값 |
|---|---|---|---|
| `VITE_AUTH_MODE` | `real` / `mock` | 서버 로그인 / 임시 로그인 | `real` |
| `VITE_REPORT_QUERY_MODE` | `real` / `mock` | 보고서 목록을 서버에서 / 가짜 자료에서 | `real` |
| `VITE_API_REAL` | 기능 이름을 쉼표로 | 서버에서 받을 업무 기능 | 연동이 끝난 기능 목록 |
| `VITE_NOTIFICATION_API` | `real` / 빈 값 | 알림을 서버에 연결 | `real` |
| `VITE_RCA_READ_API` | `real` / 빈 값 | RCA 결과를 서버에서 | `real` |
| `VITE_RCA_REPORT_API` | `real` / 빈 값 | RCA 보고서를 서버에서 | `real` |
| `VITE_CHAT_API` | `real` / 빈 값 | 챗봇을 서버에 연결 | `real` |
| `VITE_DEMO_CURRENT_*` | 제품·캠페인·배치 번호 | 시연에서 "현재 공정"으로 보일 배치 | 제품 13, 배치 851 |

| 주의 | 내용 |
|---|---|
| `VITE_API_REAL=all` | 쓰지 않음. 연동되지 않은 기능까지 오류로 바뀜 |
| 배포 기본값의 위치 | `Dockerfile` |
| 배포 값 바꾸기 | 저장소 Settings → Variables에 넣으면 그 값이 우선 |

## 8. 빌드

```bash
npm run build                               # 정적 파일 → dist/
docker build -t yield-fe .                  # Docker 이미지
docker run --rm -p 8080:8080 yield-fe       # http://localhost:8080
curl http://localhost:8080/healthz          # ok
```

```mermaid
flowchart LR
  S[Vue 코드] -->|1단계 node:22| B[npm run build]
  B --> D[dist/]
  D -->|2단계 nginx:1.27| I[이미지 :8080]
```

- 이 이미지는 서버 로그인을 쓰도록 빌드됩니다. 로그인하려면 같은 주소의 `/api`에 백엔드가 있어야 합니다.
- 서버용 CPU로 만들 때는 `--platform linux/amd64`를 붙입니다.

## 9. 배포 (CI/CD)

**사람이 하는 일은 `develop → main` PR을 합치는 것 하나입니다.** 나머지는 자동입니다.

```mermaid
flowchart LR
  I[이슈] --> F[작업 가지]
  F -->|PR · 검사| D[develop]
  D -->|PR · 제목 Release vX.Y.Z| M[main]
  M --> A[GitHub Actions<br/>자체 실행기]
  A -->|build · push| E[(Amazon ECR)]
  A -->|kubectl apply| K[Amazon EKS]
  E -->|pull| K
  K --> R[롤링 교체]
```

### 배포 순서 (`deploy.yml`)

| 순서 | 하는 일 |
|---|---|
| 1 | 코드 받기 |
| 2 | 깃허브 신원 증명(OIDC)으로 AWS 역할 빌리기. 저장된 AWS 키 없음 |
| 3 | Amazon ECR 로그인 |
| 4 | 이미지 만들어 올리기. 이름표 `frontend-<커밋 해시>`, 이미 있으면 건너뜀 |
| 5 | `k8s/frontend.yaml`에 새 이미지 주소를 넣어 적용 |
| 6 | 교체 완료 대기 (최대 180초). 실패하면 배포 실패 |
| 7 | `k8s/ingress.yaml` 적용 |
| 8 | 파드·서비스·Ingress 상태를 기록에 남김 |

배포는 **롤링** 방식입니다. 새 파드를 하나 먼저 띄우고 준비되면 옛 파드를 하나 내립니다.

### 워크플로

| 파일 | 언제 | 어디서 | 하는 일 |
|---|---|---|---|
| `ci.yml` | PR, `develop`·`main` push | 깃허브 서버 | 검사, 테스트, 빌드 |
| `secret-scan.yml` | PR, 모든 push | 깃허브 서버 | 비밀값 검사 |
| `release-source-check.yml` | `main`으로 가는 PR | 깃허브 서버 | `develop`에서 온 PR인지 확인 |
| `deploy.yml` | `main` push | **캠퍼스 망의 자체 실행기** | 빌드, 올리기, 배포 |
| `status.yml` | 직접 실행 | 자체 실행기 | 클러스터 상태 보기 |
| `create-jira-issue.yml` 외 2개 | 이슈, PR | 깃허브 서버 | 지라 티켓과 가지 자동 생성 |

### 배포에 필요한 조건

| 조건 | 까닭 |
|---|---|
| 자체 실행기가 켜져 있고 캠퍼스 망 안에 있음 | 클러스터가 캠퍼스 망에서만 닿음 |
| 실행기에 Docker, AWS CLI, kubectl 설치 | 빌드, 로그인, 적용에 사용 |
| 저장소가 AWS 역할을 빌릴 수 있게 등록됨 | 운영진이 설정. 저장소를 옮기면 다시 등록 |

실행기 등록: 저장소 Settings → Actions → Runners

### 되돌리기

| 방법 | 언제 |
|---|---|
| 되돌리는 PR을 `develop → main`으로 다시 올림 | 권장 |
| `kubectl -n p8-3 rollout undo deployment/frontend` | 급할 때 (클러스터 권한 필요) |

자동 되돌리기는 없습니다. 다만 새 파드가 준비되지 않으면 옛 파드가 남아 서비스는 유지됩니다.

## 10. 인프라

| 항목 | 값 |
|---|---|
| 클라우드 | AWS 서울 리전, Amazon EKS |
| 네임스페이스 | `p8-3` |
| 이미지 저장소 | Amazon ECR |
| 파드 | `frontend` 2개 |
| 자원 | 요청 CPU 50m·메모리 64Mi, 한도 200m·256Mi |
| 파드 안 | nginx, 포트 8080, 루트가 아닌 사용자 |
| Service | `frontend`, 80 → 8080 |
| Ingress | 등급 `public-nginx`, HTTPS |
| 접속 제한 | 캠퍼스 망 주소만 허용 |
| 상태 확인 | `/healthz` (준비 5초, 생존 20초 간격) |

| Ingress 경로 | 보내는 곳 |
|---|---|
| `/api`, `/health` | 백엔드 |
| `/` | 화면 |

| nginx 저장 규칙 | 값 |
|---|---|
| `/assets/` (이름에 해시) | 1년 저장 |
| `index.html` | 저장 안 함. 배포 직후 새 화면이 바로 보임 |

## 11. 문제 해결

### 먼저 확인할 곳

| 확인할 것 | 방법 |
|---|---|
| 화면이 살아 있는가 | `https://p8-3.skala-ai.com/` |
| 백엔드가 살아 있는가 | `https://p8-3.skala-ai.com/health` |
| 배포가 끝났는가 | 저장소 Actions → Deploy |
| 파드 상태 | Actions → Cluster status 직접 실행 |

### 증상별 조치

| 증상 | 원인 | 조치 |
|---|---|---|
| `npm ci`가 멈춤 | Node 버전이 22가 아님 | `nvm use` 또는 Node 22 설치 |
| 배포가 "대기 중"에서 안 넘어감 | 자체 실행기가 꺼졌거나 캠퍼스 망 밖 | 실행기를 켜고 망 연결 확인 |
| 화면에 가짜 자료가 보임 | 빌드할 때 연동 스위치가 꺼짐 | [7. 환경 변수](#7-환경-변수) 확인 뒤 다시 배포 |
| 설정을 바꿨는데 그대로임 | `VITE_` 값은 빌드할 때 정해짐 | `main`에 다시 배포 |
| 화면은 열리는데 자료가 안 옴 (503) | 백엔드가 아직 안 뜸 | 백엔드 배포 상태 확인 |
| 로그인 뒤 바로 튕김 (401) | 세션 만료 또는 백엔드 재배포 | 다시 로그인 |
| 주소가 아예 안 열림 | 캠퍼스 망 밖에서 접속 | 캠퍼스 망에서 접속 |
| 같은 커밋을 다시 배포하고 싶음 | 이미지 이름표는 덮어쓸 수 없음 | Actions에서 마지막 배포를 다시 실행 |

## 12. 외부 서비스와 유료 API

**이 화면은 외부 유료 API를 직접 부르지 않습니다.** 부르는 곳은 백엔드(`/api/v1`) 하나입니다.

AI 기능은 백엔드가 아래 서비스를 불러 처리합니다. 키 발급과 설정은 [BE README](https://github.com/0CreatorCrew/BE)를 따릅니다.

| 서비스 | 쓰는 곳 | 요금 | 사이트 |
|---|---|---|---|
| OpenAI API | RCA·CAPA·Chat Agent의 추론 | 유료 (사용량) | https://platform.openai.com |
| Qdrant Cloud | 규정·SOP·논문 벡터 검색 | 무료 구간 있음 | https://cloud.qdrant.io |
| LangSmith | Agent 실행 기록 | 무료 구간 있음 | https://smith.langchain.com |

## 13. 보안

| 항목 | 내용 |
|---|---|
| 저장소의 비밀값 | 없음. `.env`는 깃에서 제외 |
| `VITE_` 값 | 누구나 볼 수 있으므로 비밀값을 넣지 않음 |
| 자동 검사 | PR과 push마다 `secret-scan.yml` |
| AWS 접근 | 저장된 키 없이 깃허브 신원 증명으로만 |
| 자체 실행기 | 공개 저장소에 붙어 있음. **모르는 사람의 PR에서 "Approve and run"을 누르지 않음** |

## 14. 더 읽을 문서

| 문서 | 내용 |
|---|---|
| [`AGENTS.md`](AGENTS.md) | 코드 규칙, 깃 규칙 |
| [`docs/integration-history.md`](docs/integration-history.md) | 이전 README에 쌓여 있던 연동 작업 기록 |
| [`docs/`](docs) | API 연동 기록 (알림, 보고서, RCA, CAPA) |
| [`docs/screens/`](docs/screens) | 화면 그림 |
| [BE README](https://github.com/0CreatorCrew/BE) | 백엔드 실행, API 키 설정 |

### 자료 출처

`src/data/`의 배치별 수율과 셋업 값은 Lek(슬로베니아)의 정제 제조 공개 자료에서 뽑았습니다. 제품과 배치 번호는 원자료에서 이미 익명 처리돼 있습니다.

- Žagar, J., Mihelič, J. "Big data collection in pharmaceutical manufacturing and its use for product quality predictions." *Scientific Data* (2022). https://doi.org/10.1038/s41597-022-01203-x (CC BY 4.0)

보고서 상태나 알림 문장처럼 원자료에 없는 업무 값은 `src/data/`에 손으로 적은 가짜 값입니다.
