# SCRUM-143 최신 develop 통합 검증

## 작업 기준

- 이슈 #127 / Jira SCRUM-143, head `feat/SCRUM-143-qa-capa-list-history`, PR base `develop`.
- 작업 경로 `/Users/kyj/.codex/worktrees/qa-capa-list-history/FE`.
- 시작 HEAD `1e7eb5a0c236117ca0063e07efe31edbd252ff55`, 미커밋 변경 없음, 원격 일치, 해당 브랜치 PR 없음.
- 통합 develop `e93a5532310bb261a2029fd07fea58a354cb616d`.
- `ca1936e`, `a3b2857`, `1e7eb5a`와 기준 PR #111 병합 커밋 `16c54f7e108b68cac809e74ae56d414fe5fb83ce`의 이력을 보존한다.
- 공통 프로젝트 참고 문서를 로컬 파일로 가정하지 않는다. 사용자 전달 규칙과 저장소 AGENTS.md·팀 템플릿을 적용했다.

## 통합과 보완

README는 두 기록을 함께 보존했다. QaCapaDetail·QaCapaSimilar의 충돌은 기존 CapaActionCard 재사용·mock 유사 사례 카드 묶음·원문 보기 버튼 제거를 유지하면서 develop의 실제 유사 사례 actionRows·문서 발췌·미제공 필드 구분을 결합했다. App·router 자동 병합 뒤 기존 QA 신규 점 정책, CAPA 관리의 목록 첫 화면 및 이력 유지, 기존 업무 경로를 확인했다.

목록에서 실제 CAPA 분석 상세로 진입하면 계정·사건·제품·배치가 같은 경우에만 ‘CAPA 관리’로 복귀한다. 대시보드 직접 진입의 복귀는 그대로다. 이동 객체를 markRaw로 처리해 반응형 목록의 History DataCloneError를 방지했다. 본문과 사이드바는 같은 이동 객체와 공유 상태를 사용한다.

## 이번 통합 후 검사

- 전체 테스트: 206개 파일 / 2,801개 테스트 통과. lint 오류·경고 0. build 성공. 기존 dynamic/static import 및 큰 chunk 경고는 남아 있다.
- 관련 자동 검사: CAPA 대상 판정·실행 상태·없는 시각 미생성·식별자/정렬/중복 제거·전체 페이지·조회 실패/재시도·계정 전환/늦은 응답·신규 목록 갱신·복귀 문맥·History 복제 및 공정/QA CAPA 상세 회귀.
- mock 브라우저: 초기 빈 목록·하위 이력 미표시, 기존 mock RCA 제출본 처리 후 CAPA 신규 대상 반영, 분석 중/완료 갱신, 본문/사이드바 1건씩 동일 URL·중복 없음, Enter 상세 진입·선택 강조·새로고침·복귀, 다른 QA 메뉴에서 이력 유지, 원인/CA/PA 카드 묶음·원문 버튼 미노출, QA→공정→QA 전환에서 이전 QA 이력 미노출 및 재접속 복원.
- 실제 API 브라우저: 본문/이력의 851·717 동일 순서/URL, 717 Enter 진입·선택·‘CAPA 관리’ 복귀·새로고침, 다른 메뉴 이력 유지, 평가·CAPA 보고서·완료보고서 읽기 전용 조회. 공정 RCA 목록/이력의 851·717 유지도 확인했다.
- 반응형: 실제 API 탭의 390px에서 페이지 폭 390, 표 영역 358, 내부 스크롤 폭 1550, 행 60, 이력 40px. mock은 기본 폭 브라우저 확인과 같은 공통 표시 컴포넌트의 자동 검사이며, mock 탭 자체의 390px 적용은 브라우저 도구에서 확인되지 않았다.
- 오류: 전용 FE 5344의 임시 middleware로 incidents GET만 503으로 응답시켰다. 본문/이력의 LoadFail, 이전 자료 제거, 한 위치의 재시도로 두 위치 동시 복구를 확인했다. 공유 BE는 변경하지 않았다. 오류 플래그와 middleware를 제거하고 기본 Vite 설정 서버로 복구했다.
- 실제 F 프록시 GET: `/api/v1/batches/851/card` 200에서 order_id 41 / incident_id 9 / CAPA 보고서 작성 중 확인. 전달 당시 RCA 보고서 작성 중과 다른 것은 조회 시점 서버 상태다. 이번 작업에서 실제 업무 쓰기는 실행하지 않았다.
- `/api/v1/incidents?limit=100&offset=0`, `/api/v1/capa/1`, `/api/v1/completion/1` 200. 사건 1 / Batch 717 / 완료를 확인했다. 브라우저 로그인 외 업무 PATCH·승인·종결·Agent·DB 적재/삭제·BE 재기동은 실행하지 않았다. 인증 비밀값·쿠키는 기록하지 않는다.

## 남은 한계와 미검증

실제 CAPA 분석 완료 시각 및 분석 실행의 진행/실패 계약이 없다. 사건 수정 시각이나 RCA 시각으로 대체하지 않는다. 마지막 분석은 기록 없음, 상태는 서버의 사건 업무 상태다. 조회 실패는 LoadFail이며 CAPA 분석 실패가 아니다. 실제 신규 사건/업무 쓰기·새 알림 수신·배포, 모든 상태의 브라우저 조합, mock 390px은 미검증이다. 신규 대상 추가와 늦은 응답은 mock/격리 테스트로 확인했으며 실제 신규 사건 성공으로 보고하지 않는다. 사용자 직접 확인은 별도다. README의 2026-12-10 기록은 과거 검증이다.

## 전용 서버와 재현

기존 5321은 유지한다. 공유 BE는 `/api` 프록시를 통해 `http://127.0.0.1:8000`을 사용한다. 사용자 전달 고정 BE 기준은 `4d175ee6ba3ae7e7ebae46883c62ed6bd3c5b34c`, DB는 담당자가 관리하는 54339/skala_verify_a다. FE에서 DB에 직접 연결하지 않는다. `VITE_API_REAL=all`을 사용하지 않는다.

Node 22 / npm 10, 작업 경로에서 다음과 같이 실행한다. 기존 로그인 계정으로 해당 역할을 선택한다. 키나 쿠키 복사는 필요 없다.

```sh
# mock: http://127.0.0.1:5343/#/qa/capa
VITE_AUTH_MODE=mock VITE_REPORT_QUERY_MODE=mock VITE_NOTIFICATION_API=mock \
VITE_RCA_READ_API=mock VITE_RCA_REPORT_API=mock VITE_API_REAL= \
npm run dev -- --port 5343 --strictPort

# 실제 조회: http://localhost:5344/#/qa/capa
VITE_AUTH_MODE=real VITE_REPORT_QUERY_MODE=real VITE_NOTIFICATION_API=real \
VITE_RCA_READ_API=real VITE_RCA_REPORT_API=real \
VITE_API_REAL=incidentReport,capaReport,monitoring,yieldHistory,capaActions,capaAction,capaEffectiveness,completionReport \
npm run dev -- --port 5344 --strictPort
```

확인 순서: QA 로그인 → CAPA 관리 → 목록/사이드바 비교 → 717 상세 → CAPA 관리 복귀 → 보고서 관리에서 이력 유지 → 새로고침. 실제 717은 열람만 한다. mock 초기에는 대상이 없으며 격리된 mock 제출본을 처리해야 비어 있지 않은 목록을 볼 수 있다.

## 사용자 후속: Batch 717 목록 제외

통합 검증 뒤 사용자 요청으로 CAPA 관리와 공정 RCA 분석의 목록·사이드바에서 Batch 717을 제외했다. mock·실제 API 모두 같은 순수 판정 함수를 사용한다. 실제 CAPA/RCA 목록 변환 시 제외하므로 숨긴 사건의 추가 원인·보고서 조회도 생략한다. mock RCA 이력과 실행 중 행도 제외한다. 서버 기록·보고서 관리·직접 상세 URL·기존 업무 상태는 삭제하거나 변경하지 않는다.

실제 CAPA 브라우저에서 본문/이력이 851 한 건씩으로 일치하는 것을 확인했다. RCA는 공급 변환·불필요한 원인 조회 생략의 회귀 테스트로 확인했으며 이번 후속에서 실제 공정 역할 브라우저는 재실행하지 않았다. 앞 절의 717 목록 검증은 제외 요청 이전의 통합 검증 기록이다.

추가 요청으로 알림센터도 717 배치를 제외한다. 공정/QA·mock/API의 명시적 target.batchNo·batch·identity.batch를 판정하며 제목에서 숫자를 추출하지 않는다. 서버의 전체 페이지 미읽음 집계와 mock 배지도 같은 제외 기준을 사용한다. 숨긴 서버 알림은 삭제·읽음 처리하지 않으며 다른 배치 알림은 유지한다. 실제 QA 알림센터에서 851 알림만 표시되는 것을 확인했다. 미읽음 집계·원본 읽음 보존·mock 배지와 두 역할의 표시 판정은 자동 테스트로 확인했다.

## 사용자 후속: CAPA 목록 열 배치

실제 CAPA 원인 설명이 길어 마지막 분석·상태 열이 화면 밖으로 밀리는 문제를 공통 RcaList의 CAPA 표시에서 고정 열 배치와 원인 한 줄 말줄임으로 수정했다. 전체 원문은 td title로 유지하며 시각·상태 값은 바꾸지 않는다. 기존 공정 RCA 배치는 유지한다. 실제 브라우저 1512px에서 카드 clientWidth/scrollWidth 1216으로 일치하고 여섯 열이 화면 안에 표시됨을 확인했다. 390px에서는 페이지 390, 표 영역 358, 내부 폭 984, 행 60px을 확인했다. lint·build 및 관련 CAPA 목록 테스트로 검증한다.

## 사용자 후속: 분석에서 보고서 진입 후 복귀

CAPA 분석의 ‘CAPA 보고서 보기’는 같은 QA 계정·사건·제품·배치·문서번호와 분석 선택 query를 전달한다. 보고서에서는 이 문맥을 대조한 경우 ‘CAPA 관리’ 버튼으로 같은 사건의 분석 화면에 복귀한다. 목록에서 들어온 문맥도 이어받아 분석→목록 복귀를 유지한다. 다른 계정·문서나 보고서 관리 직접 진입은 이 복귀 문맥을 사용하지 않는다. 실제 851 분석→보고서의 ‘CAPA 관리’ 표시→동일 분석 복귀를 브라우저로 확인했으며 실제 저장·승인은 실행하지 않았다.
