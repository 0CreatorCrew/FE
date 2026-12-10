# E / SCRUM-136 캠페인 빈 배치 자리

## 작업 범위와 기준

- 이슈: #113, Jira: SCRUM-136, 상위 SCRUM-56, S5.
- E 작업본: `/Users/kyj/.codex/worktrees/campaign-batch-placeholders/FE`.
- 원격: `https://github.com/0CreatorCrew/FE.git`.
- 브랜치: `feat/SCRUM-136-campaign-batch-placeholders`.
- 원격 이슈 브랜치 시작점: `614de5a0834d4e43efa13684f74e7a7337bd1391` (fetch 당시 develop과 동일).
- 지정 기준: PR #111 병합 `16c54f7e108b68cac809e74ae56d414fe5fb83ce`.
- 두 SHA의 tree는 같고 지정 기준에 릴리스 병합 이력 6개만 추가돼 있어 fast-forward로 포함했다. 다른 develop 변경의 추가 통합·reset·rebase는 하지 않았다.
- E 시작 staged / unstaged / untracked: 0 / 0 / 0. 기존 FE의 AGENTS.md 수정과 다른 담당 worktree는 보존했다.
- 사용자 후속 지시: 현재는 **mock의 빈 자리만** 구현한다. 수율 없는 mock 현재 공정·예정 배치도 동일한 빈 자리로 취급하며 원본 상태는 보존한다. 앞쪽 `Batch 시작~끝` 제목은 BE 값을 받을 때 별도로 변경한다.

## 데이터 출처와 계약 보류

실행 중인 BE `GET /openapi.json`은 200이었다. ActiveCampaign은 campaign_id, campaign_no, status, started_at, yield_lower_limit, yield_upper_limit, batch_count, measured_count, below_limit_count, needs_action, batches를 제공한다. HistoryCampaign도 시작 번호·계획 끝 번호가 없다. started_at은 첫 작업 시작 **시각**이며 번호의 근거가 아니다. batch_count는 예정 포함 실제 목록의 개수로 계획 끝 번호가 아니다.

인증 없는 실제 `GET /api/v1/campaigns/active?product_code=13`은 401이었다. 인증된 실제 캠페인 응답·후속 수신은 이번에 검증하지 않았다. 이 실패를 mock 성공으로 대체하지 않았다. E 확인 서버는 처음부터 명시한 mock 모드다.

mock은 기존 `src/data/yieldRuns.json`의 run.from을 명시된 시작 번호로 사용한다. 원본 mock 배치·시드·측정값은 수정하지 않았다. real 변환의 run.from은 수신 범위이므로 시작 번호로 사용하지 않는다. 실제 API 필드·BE 제품 코드·DB·설정은 추가하거나 변경하지 않았다.

## 구현

- `src/yieldCampaignDisplay.js`: 실제 batches와 분리된 slots. 시작 번호부터 기본 12개를 오름차순으로 확보하고 실제 객체를 그대로 보존한다. 번호 추정·수율 대입·서버 상태 생성은 없다. 12개 초과 실제 배치도 모두 표시한다.
- `src/views/Monitoring.vue`: 공정·QA가 쓰는 기존 SVG 차트를 재사용한다. slots는 차트 그리기에만 쓰며 집계·선택·상세·권한·RCA/CAPA는 실제 batches를 계속 쓴다. 제목은 기존 r.from/r.to 표시를 유지한다.
- 미수신은 연한 번호 원·세로 점선, role=img, tabindex 없음, 히트영역 없음. 선택·hover 함수에서도 차단하며 측정 숫자·점·툴팁·선·면적을 생성하지 않는다. 같은 번호가 다른 캠페인에서 선택돼도 빈 자리를 강조하지 않는다.
- `src/yieldPresentation.js`: 기본 12자리의 칸 너비를 유지하고 초과 실제 배치는 스크롤 영역을 늘린다. real 등 capacity를 지정하지 않는 호출은 기존 간격 계산을 유지한다.
- API·라우터·조회 hook·집계·과거 이력 API·권한·폴링/SSE·원본 data 파일은 기준 SHA와 동일하다. 공유 FE 5204·BE 8000·DB를 재기동하거나 변경하지 않았다.

## 정적 확인

`git diff --check` 통과. 미수신 이벤트 차단·실제 batches만 쓰는 집계·기존 Loading/LoadFail 분기 보존을 확인했다. 실제 API 응답 실패를 정상 빈 캠페인으로 바꾸는 catch나 fallback은 추가하지 않았다.

## 자동 테스트

Node 22.16.0 / npm 10.9.2, 저장소 package.json의 명령을 사용했다.

- 관련 3파일: 85 / 85 통과 (신규 19개 포함).
- 전체: 198파일, 2691 / 2691 통과.
- lint: 오류·경고 0.
- build: 성공. Vite의 기존 api.js 정적/동적 import 중복 및 500kB 초과 chunk 경고는 남아 있다.
- 신규 검증: 850 1건 / 850~852 3건 / 다른 시작 번호 / 후속 대체와 좌표 / 중간 누락과 선분 단절 / 실제 0 / 전체 미수신 계산 / 시작 정보 없음 / real 시작 번호 추정 차단 / 15건 표시와 좌표 / 과거 실제 집계 / 좁은 화면 최소 칸 너비 / 실제 SVG 마크업 / click·Enter·Space 차단.
- 기존 테스트를 삭제하거나 약화하지 않았다. 조회 실패·로딩의 브라우저 강제 재현, 전체 미수신 캠페인의 화면 통합 검증은 수행하지 않았다.

## 브라우저 검증

E 5205에서 명시적 mock 인증·수율·알림으로 공정 pro / QA qa를 각각 로그인했다.

- 1440px 공정·QA: 12자리, 실제 배치 수율·기존 상태와 새 미수신 구분, 빈 자리 클릭 시 선택·URL·상세 유지 확인.
- 공정 Batch 850 실제 상세를 열어 97.822%, 공정 띠·정보 표를 확인했다. QA Batch 851의 기존 보고서·RCA/CAPA 단계 연결을 확인했으며 승인·쓰기 동작은 실행하지 않았다.
- QA 과거 이력: 실제 10배치 집계를 유지하면서 12자리를 표시했다.
- 390px 공정·QA: 최소 76px 간격, 가로 스크롤 후 마지막 번호 확인. 측정한 plot clientWidth=376 / scrollWidth=1014, 후미 스크롤 약 621~638px. 기존 사이드바의 줄바꿈과 QA 상세의 좁은 화면 넘침은 이번 범위에서 수정하지 않았다.
- 최종 미수신 SVG: role=img, tabindex 없음, pointer-events=none, 번호 원 fill rgb(242,244,246), stroke rgb(229,232,235), 두께 1px. 측정 점·수율 숫자·선택 강조 없음.
- 검사 시 콘솔 error 0. 후속 첨부 이미지의 노란 852 현재 공정 표시를 빈 자리로 바꾸는 요구를 반영했다. 픽셀 일치는 판정하지 않았다.
- 정확히 1건/3건·전체 미수신·후속 조회·중간 누락·실제 0·15건은 자동 테스트 결과이며, 실제 API/브라우저 수신 시나리오 결과가 아니다.

## E 확인 주소와 재현

`http://127.0.0.1:5205/#/login`

로그인 화면에서 아무 키를 눌러 폼을 열고 기존 mock 계정 pro 또는 qa / 1234로 로그인 후 시작하기를 누른다. 수율 대시보드에서 기존 제목은 유지되고, 각 줄은 기본 12자리다. 수율 없는 mock 현재 공정·예정 배치와 새 미수신 자리는 모두 선택할 수 없다. 노란 현재 공정 표시·문구·범례는 mock 차트에서 숨기며 실제 API 표시에는 적용하지 않는다. 좁은 화면에서는 차트를 가로로 스크롤한다. 실제 배치의 상세 열기·접기와 QA 선택 유지, 과거 이력 집계를 확인한다.

실행 명령 (공유 서버와 독립):

```sh
VITE_AUTH_MODE=mock VITE_REPORT_QUERY_MODE=mock VITE_API_REAL= VITE_NOTIFICATION_API=mock npm run dev -- --host 127.0.0.1 --port 5205 --strictPort
```

## 남은 범위와 충돌 가능성

BE가 캠페인 시작 번호·계획 범위를 확정해 제공하면 실제 API 변환에 연결한다. 제목 범위 변경도 사용자 지시대로 그때 진행한다. real UI 전체 완료로 보고하지 않으며 #113 전체를 닫지 않는다.

공유 수정 접점은 Monitoring.vue와 yieldPresentation.js이다. A/B/C/D 변경은 가져오지 않았으며, 향후 이 파일을 수정하는 담당과 통합 시 비교가 필요하다. 나머지는 E 신규 파일이다.

## 사용자 등록용 PR

base: `develop` (확인 당시 614de5a, 지정 기준과 tree 동일). 제목:

`[FE/Feat] 캠페인 기본 12개 배치 자리와 미수신 배치 표시`

본문은 실제 저장소 템플릿에 따라 아래를 사용한다. PR·이슈·Notion을 생성하거나 수정하지 않았다.

```markdown
## 🔗 관련 이슈
Refs #113
Jira: SCRUM-136

## ✨ 작업 내용
- 지정 기준 16c54f7에서 공정·QA 공통 차트에 기본 12개 mock 표시 자리를 추가했습니다.
- 빈 자리는 번호 원·세로 점선만 표시하고 선택·상세·측정값·선 연결을 차단합니다.
- 실제 배치 집계·상태·선택·과거 이력을 보존하고 12개 초과 배치는 스크롤로 모두 표시합니다.
- 사용자 합의 범위는 mock 빈 자리입니다. 실제 API 시작 번호·계획 범위 연결과 앞쪽 제목 범위 변경은 후속 작업으로 남습니다.
- 관련 85개, 전체 2691개 테스트·lint·build 통과. mock 공정·QA의 1440px/390px 브라우저 표시와 스크롤을 확인했습니다. 실제 수신·조회 실패·전체 미수신 화면 및 이미지 픽셀 일치는 미검증입니다.

## ✅ 체크리스트
- [ ] 이슈의 완료 조건을 모두 충족했어요
- [x] 로컬에서 동작을 확인했어요
```
