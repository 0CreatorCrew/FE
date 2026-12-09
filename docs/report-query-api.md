# 현재 로컬 통합 검증본 (2026-12-09)

시작 HEAD `9ddaa417230e9ba82fe70a4663199f9ff809a912`에 고정 develop `d309d598f569b2d7e6ceb628568c2c23f71ed929`를 `merge --no-commit --no-ff`로 통합했다. 실제 충돌은 AGENTS.md·README.md·src/router.js이며 블록별로 양쪽 기능을 결합했다. 커밋·push는 하지 않으며 MERGE_HEAD를 유지한다. 표시 상태·실제 발생보고서 이동·배열 쿼리 복귀만 보완하고 SSE·인증 복구·업무 승인·C/D 문서 연결은 추가하지 않는다.

아래 과거 검사 기록은 새 통합본의 성공 근거로 재사용하지 않는다. 기존 query 화면은 사용자가 정상 진행을 확인했지만 새 통합본의 화면 확인은 별도 대기다. 새 검사·실제 API 결과는 이 문서 끝에 기록한다.

# #38 / SCRUM-91 보고서 목록·요약 조회

## 작업 기준과 선행 의존성

- 전용 worktree: `/Users/kyj/Documents/skala/29_final_project/FE-report-query-api`
- 브랜치: `feat/SCRUM-91-report-query-api`
- 기준 HEAD: `4a98f24f1e82d19134db27dd8f8b84322e1cf8ae`. 착수 시 GitHub에서 PR #59의 미병합 상태와 동일 head를 확인하여 별도 브랜치로 분기했다. 인증 브랜치에는 변경을 추가하지 않았다.
- 착수 시 확인한 FE origin/develop: `6f369e23f1a726d71af20e7c7da54e8d9072a787`. 인증 기준 HEAD는 이를 포함한다. 후속 재확인에서 #59가 일반 merge로 병합된 것을 확인했으며 아래 통합 기록을 따른다.
- BE 실행본: `BE-auth-local`의 `dae5673bfa1f7499e03dc4498eea5c2a3864e98a`. fetch한 BE develop `251ce699500c31a19cf2367d0e7ce88affe3e94f`와의 차이는 `k8s/backend.yaml`뿐이며 관련 앱 코드 차이는 없다. 실행본을 전환하거나 재시작하지 않았다.
- 직접 확인한 BE 자료: `app/api/v1/incidents.py`, incident 스키마·서비스·repository, report workflow와 products 라우터·스키마, 실행 중 `/openapi.json`. README·실행 설정도 확인했다.
- [Notion API](https://app.notion.com/p/API-4f08321a2bb3834dae188177ef7b90c4)와 [시나리오](https://app.notion.com/p/42f8321a2bb380a29307c55bb7bbb3b1)는 연결 도구의 `object_not_found`로 원문을 읽지 못했다. Notion과 BE의 차이는 확정하지 않는다. 공통 규칙 MD도 접근했다고 주장하지 않으며 전달 기준과 실제 AGENTS를 적용했다. Figma 대조는 수행하지 않았다.

## 모드와 최종 경로

`VITE_AUTH_MODE=real`, `VITE_REPORT_QUERY_MODE=real`이 기본이다. 목록에서 실제 발생보고서까지 확인할 때는 `VITE_API_REAL=incidentReport`를 지정한다. `all`은 사용하지 않는다. 새 조회 모드는 두 역할의 목록·요약·제품 선택지에만 적용된다. 명시적으로 `VITE_REPORT_QUERY_MODE=mock`을 지정하면 기존 `ReportList`·`QaReportList`를 사용한다. 인증 mock 선택과는 독립적이며 기존 mock 화면을 모두 사용하려면 두 모드를 각각 지정한다. 자동 테스트 기본값은 두 모드 모두 mock이며 실제 경계 테스트에서 필요한 모드를 명시한다.

`http.js` 기본 경로는 `/api/v1`이고 Vite의 `/api` 프록시는 `http://127.0.0.1:8000`에 경로 변경 없이 전달한다. 아래 `<FE>`는 이 worktree를 사용자가 실행한 origin이다. 기존 `http://127.0.0.1:5181`은 인증 worktree를 계속 서비스한다. 현재 조회 화면 origin `http://127.0.0.1:5182`는 프로세스 cwd와 GET으로 이 worktree를 제공함을 확인했다. 배포도 같은 origin의 `/api/v1`을 사용한다. 실제 운영 인그레스·쿠키 전달은 미검증이다.

| 기능 | FE 호출 함수 | HTTP 메서드·최종 경로 | 요청값 | 응답 매핑 | 연동 상태 | 명세·구현 차이 |
|---|---|---|---|---|---|---|
| 공정·QA 목록 | `api.reportQuery` → `api.incidents` | GET 상대 `/incidents`; 기본 포함 `<FE>/api/v1/incidents`; 프록시 `http://127.0.0.1:8000/api/v1/incidents` | 경로 변수·본문 없음. 쿼리: 반복 `display_status`, `status`, `incident_type`, `product_code`; `pending_only`, `q`, `sort`, `order`, `limit`, `offset`. 세션 쿠키 자동 포함 | `items,total,limit,offset`; snake_case를 FE 구조로 변환. 사건·작업·공정·배치·문서 정보 보존 | 실제 화면 호출 구현·자동 테스트·기존 프록시와 BE 직접 GET 확인 | 과거 FE `/reports` 제안 대신 실제 `/incidents` 사용. Notion 원문 미확인 |
| 공정·QA 요약 | `api.reportQuery` → `api.incidentSummary` | GET 상대 `/incidents/summary`; `<FE>/api/v1/incidents/summary`; 프록시 `http://127.0.0.1:8000/api/v1/incidents/summary` | 경로 변수·쿼리·본문 없음. 세션 쿠키 자동 포함 | `role,total,cards[{key,label,pending,total}]`; 카드 건수는 pending, 전체는 total. 역할 불일치는 오류 | 실제 두 역할 카드 구현·자동 테스트·양쪽 실서버 경로 확인 | 필터·검색과 독립된 집계. 페이지 자료로 전체나 카드 계산하지 않음. Notion 원문 미확인 |
| 전체 제품 선택지 | `api.reportQuery` → 공통 `api.products` | GET 상대 `/products`; `<FE>/api/v1/products`; 프록시 `http://127.0.0.1:8000/api/v1/products` | 경로 변수·본문 없음. `limit=100`, `offset`으로 전체 페이지 순회; 향후 공통 함수는 단일 `product_code`도 전달 가능. 기존 http 쿠키 정책 사용 | `product_id/product_code/product_name` → `productId/code/name`; 전체 제품 선택지 | 목록 지원 조회로 구현·자동 테스트·양쪽 실서버 경로 확인 | 목록 응답에 전체 제품 선택지가 없어 기존 공통 제품 API 사용. 현재 페이지나 mock 제품에서 만들지 않음. Notion 원문 미확인 |

발생보고서는 #73의 `GET /incidents/{incident_id}/report`와 기존 편집기에 연결한다. 기존 PATCH·권한·real 승인 차단은 보존하며 이번 작업에서는 GET만 확인한다. RCA·CAPA·완료는 실제 경로 확정 전 문서 메타데이터만 표시한다.

## 조건·권한·표시 차이

- 목록은 현재 사용자가 engineer 또는 QA 담당자인 사건 범위다. `pending_only`는 서버 역할별 처리 가능 상태와 요청 status/display_status의 교집합이다. 담당자·역할·pending·문서 status/available을 서버 값으로 사용한다. 로컬 작성 시작·저장·승인 상태를 합치지 않는다.
- 반복 쿼리는 `status=A&status=B` 형식이며 문자열 코드의 앞자리 0을 보존한다. `q`는 앞뒤 공백을 제거하고 최대 100자다. 문서번호들과 배치번호를 검색하며 제품명 검색은 서버가 지원하지 않아 제공하지 않는다.
- 유형 값은 `수율 이상`, `수율 일탈`이며 서버 표시명은 `이상 추세`, `수율 일탈`이다. 서버 원본은 9개 lifecycle 값을 유지하고 상태 필터 UI는 기준 커밋의 7개 항목·명칭·순서·cols:3을 재사용한다. 아래 대응표대로 서버 조건만 변환한다. 발생보고서 작성 중은 독립 선택지에서 제외하며 전체 조회·서버 요약에는 그대로 남는다.
- 지원 정렬은 `incident_type`, `product`, `batch`, `status`, `assignee`, `updated_at`, 방향은 asc/desc다. 서버의 batch/product는 문자열 정렬이다. 기본 updated_at desc와 서버 보조 정렬을 유지한다. 목록의 최근 갱신은 사건 updated_at이다.
- limit은 1~100, offset은 0 이상이다. UI는 20/50/100건과 URL의 유효한 크기를 지원한다. 검색·필터·정렬·페이지 크기 변경은 offset=0으로 돌아가고 페이지 이동은 조건을 보존한다. 자료 감소로 페이지가 사라지면 마지막 유효 페이지를 다시 조회한다.
- 요약의 카드 pending/total은 서버 담당 업무 집계다. 목록 전체와 카드의 담당 범위가 다를 수 있으며 필터된 목록 총수와 일치한다고 가정하지 않는다. 카드 클릭은 해당 서버 상태 조건만 변경한다.
- 목록 응답은 별도 report_id/run_id/버전·문서별 변경일을 제공하지 않는다. 후속 기준은 실제 incident_id + 문서 kind + document_no이며 별도 식별자를 만들지 않는다. 문서 변경일 열과 페이지 기반 문서 전체 건수는 제공하지 않는다. null 문서번호는 발급 전, 없는 담당자 이름은 기록 없음으로 표시한다.
- `incident_id=1`, `batch_no=717`, `order_id=2` 등은 각각 독립된 필드다. `incident:<id>`와 `<id>:<kind>`는 UI key일 뿐 서버 보고서 ID가 아니다.

## 상태 필터 UI 복원과 문서 제한

원인: 새 `IncidentReportList`가 `Object.values(INCIDENT_STATUS)`로 9개 서버 상태를 그대로 노출하고 기존 `reportListFilterOptions`의 `cols: 3`을 빠뜨려 공통 컴포넌트 기본값 1열이 적용됐다. `incidentStatusFilter`가 기존 상태 옵션만 재사용하고 API 계층의 `incidentFilterChange`가 명시적으로 변환한다. 사건 유형·제품·검색·정렬 옵션은 이번 수정에서 변경하지 않았다.

| UI 표시 순서·명칭 | display_status 쿼리 | 서버가 묶는 원시 status |
|---|---|---|
| 발생 보고서 검토 중 | 발생 보고서 검토 중 | 발생보고서 작성 중, 발생보고서 확인 중 |
| RCA 진행 중 | RCA 진행 중 | RCA 진행 중 |
| RCA 보고서 검토 중 | RCA 보고서 검토 중 | RCA 보고서 작성 중, RCA 보고서 검토 중 |
| CAPA 진행 중 | CAPA 진행 중 | CAPA 진행 중 |
| CAPA 보고서 검토 중 | CAPA 보고서 검토 중 | CAPA 보고서 작성 중 |
| 완료 보고서 검토 중 | 완료 보고서 검토 중 | 완료보고서 작성 중 |
| 완료 | 완료 | 완료 |

행은 서버 `display_status`를 표시하고 원시 업무 `status`를 별도로 보존한다. 표시 상태는 권한 판단에 사용하지 않는다. 일반 상태 필터는 `display_status`만 보내고 이전 요약 카드의 `status`를 해제한다. 요약 카드 선택은 정확한 원시 `status` 부분집합을 보내고 이전 `display_status`를 해제한다. 전체·초기화는 두 상태 조건을 모두 비우며 다른 조건·복귀는 해당 부분집합을 확대하지 않는다. 첫 표시 상태에 작성 중이 포함되지만 독립 선택지를 추가하지 않는다. 공통 UI의 임시 선택·적용·Esc·반응형 규칙은 유지한다.

BE `ReportKind`는 incident/rca/capa/effectiveness/completion 5종이다. `readIncidentPage`는 incident/rca/capa/completion 4종만 새 배열로 변환하고 표시명을 발생 보고서/RCA 보고서/CAPA 보고서/완료 보고서로 고정한다. effectiveness와 향후 나머지 종류는 문서 행·링크·이동 경로에서 제외한다. 숨긴 문서를 CAPA로 대신하지 않으며 원본 응답·사건 total·요약·CAPA 진행 상태와 권한은 보존한다. 현재 실제 목록에는 보고서 종류 필터 자체가 없다.

빈 안내는 colspan이 이미 `columns.length + 1`로 펼침 열까지 포함했지만 `.rlp-list td:last-child`가 더 구체적이어서 우측 정렬/폭을 상속했다. 빈 셀만 `.rlp-list td.rlp-empty`로 폭·정렬을 교정하고 td는 table-cell을 유지한다. 내부 메시지에서만 grid 중앙 정렬한다. 목록 카드의 기존 240px 및 빈 메시지 144px 최소 높이는 후속 높이 수정에서 제거했다. 현재는 보고서 목록 경로의 shell에 100dvh(100vh fallback) 최소 높이를 두고 실제 제목·카드·필터·간격·페이지·하단 padding을 제외한 공간을 세로 flex로 목록 카드에 배분한다. 페이지 묶음은 justify-content:center로 바꾸고 계산·버튼 조건은 유지한다. 고정 높이나 세로 자르기는 추가하지 않았다. 일반 셀·머리글 정렬/너비와 목록 밖 표는 바꾸지 않았다. 레이아웃은 코드 확인만 했으며 브라우저에서 미검증이다.

## Batch 851 mock 승인과 실제 목록

이전 조회 전용 HEAD에서 5182 Vite 모듈의 공개 모드 값을 GET으로 확인했다: VITE_AUTH_MODE=real, VITE_REPORT_QUERY_MODE=real, VITE_API_REAL은 빈 값이다. `/monitoring`의 승인과 기존 `/reports/851`의 승인 동작은 `api.approveIncidentReport`를 호출한다. 이 설정에서 함수는 mock의 `incidentStore().save(..., true)`로 사용자별 저장본을 변경하고, 성공 뒤 flow와 reportListChanges만 갱신한다. RCA 화면은 이 mock 흐름을 사용한다. 저장 실패는 성공 처리하지 않으며 기존 관련 회귀도 유지한다.

반면 `/reports`와 `/qa/reports`는 GET /api/v1/incidents 및 summary를 조회한다. 목록 갱신 신호로 다시 읽어도 mock 승인본을 합치지 않으므로 서버 사건이 생기거나 승인 상태가 바뀌지 않는다. 메모리 저장소를 쓴 회귀 테스트에서 851 승인 성공 시 서버 요청 0회, 이후 실제 목록 GET 1회와 717만 유지됨을 확인했다. 사용자의 실제 탭·클릭 이력은 브라우저로 관찰하지 않았다.

재확인한 BE `dae5673` 직접 경로와 현재 5182 프록시에서 pro·qa 모두 목록/요약 200, 담당 사건은 incident_id=1·Batch 717·완료 한 건, q=851은 0건이었다. 위 7개 상태 조건은 모두 200이며 완료만 1건이고 나머지는 0건이다. 보관된 BE 로그에서 사건 승인 POST는 0건이었다. 이는 보관된 로그 범위의 관찰이며 모든 과거 요청을 증명하는 것은 아니다. 이번 조사에서도 실제 승인 POST·추가 seed·DB 변경은 하지 않았다.

## 인증·취소·본문 미연동 경계

`auth.status === READY`, 사용자 확인, pending/reloading 해제 후 조회한다. `createReportQueryLoader`는 요청별 AbortController와 조회 순서, `auth.version()`·personId·role 검사로 빠른 조건 변경·화면 이탈·로그아웃·계정 변경 후 이전 응답을 차단한다. 최초 조회·조건 변경의 병렬 조회가 실패하면 나머지를 취소하고 전체를 오류로 처리한다. 창 복귀의 조용한 재조회는 아래 #64 통합 정책대로 이전 서버 자료와 stale 실패를 구분한다. 공유 메모리 목록 캐시나 서버 자료 저장은 만들지 않았다.

기존 `http`의 credentials/include·X-Request-ID·15초 제한·401 관찰자를 사용한다. 401은 인증 만료, 403 권한, 404 경로, 422 조건, 통신/시간 초과는 별도 오류로 안내하며 재시도할 수 있다. 정상 빈 목록만 total=0으로 처리하고 실패를 mock 성공으로 대체하지 않는다.

실제 발생보고서는 `/reports/incidents/:incidentId/incident` 또는 QA 대응 경로의 `IncidentReport`로 이동한다. 미지원 RCA·CAPA·완료 문서에는 목록 링크를 만들지 않으며 기존 직접 `ReportQueryBoundary` 경로는 안내에 한정한다. history state는 현재 personId와 실제 사건/문서 정보 및 목록 query만 보존한다. 이전 계정·다른 사건의 state는 사용하지 않는다. 발생보고서는 실제 GET 응답과 선택 식별자를 대조한다. 미지원 안내에서는 본문 조회·작성 시작·저장 요청을 하지 않는다. 목록 복귀 시 조건·페이지·펼침을 복원하고 기존 `useReportListFocus`와 `scrollToRow`를 재사용한다. 기존 mock 본문·저장 키·소유자 미확인 자료는 변경하거나 삭제·업로드하지 않는다.

후속 본문 연동은 이 실제 사건 ID와 kind/documentNo를 사용하고, 추가 보고서 ID·버전이 필요하면 해당 계약 응답에서 받아야 한다. 인증 완료·해제의 공통 지점과 401 정책은 인증 선행 단계의 `auth`/`http`를 재사용한다. SSE·분석·과거 이력·수율은 이번에 연결하지 않았다.

## 기존 query HEAD의 검증 기록과 한계

2026-12-08 터미널 검증에서 기존 BE 직접 `:8000`과 기존 FE 프록시 `:5181`를 각각 사용하고 pro·qa 별도 임시 쿠키로 확인했다. 쿠키는 검증 후 제거하고 서버 로그아웃했다. 비밀번호·쿠키·비밀 설정은 출력하지 않았다.

- `/health`: 200, database=ok. 미인증 `/incidents`: 401.
- 두 역할 각각 로그인 204, 목록·요약·제품 조회 200. 전체 사건 1건, incident_id=1/Batch 717/완료, 제품 2개. 공정 카드 2개, QA 카드 3개이며 pending은 모두 0이다.
- 실제 사건 값으로 반복 status/type/product 조건과 배치 검색을 조합해 200·해당 사건을 확인했다. 여섯 sort × 두 order는 모두 200이다.
- 일치 없는 검색은 200·total=0·items=[]; pending_only는 200·0건; limit=1/offset=1은 200·빈 페이지다. 잘못된 상태·정렬·limit=101·offset=-1·101자 검색은 422다.
- 실제 실행 자료가 완료 사건 1건뿐이므로 진행 중 사건의 권한·카드 증가·여러 populated 페이지·다른 담당자 사건 비노출은 실서버에서 미검증이다. 추가 seed나 자료 조작을 하지 않았다. 403/404·강제 통신 실패·시간 초과·사용자 전환·늦은 응답은 자동 테스트로 구분 검증한다.
- UI 복원 수정 후 전체 검사: `npm test` 71개 파일·775개 테스트 통과, `npm run lint` 오류·경고 0, `npm run build` 성공, `git diff --check` 통과. Node 22로 새로 실행했고 이전 761개 결과를 재사용하지 않았다. 별도 관련 검사도 7개 파일·76개 테스트가 통과했다. 기존 사용자 격리·취소·늦은 응답·복귀와 mock 승인 실패 회귀를 포함한다.
- 브라우저·Safari·스크린샷·새 개발 서버는 실행하지 않았다. 선행 인증본에 대한 사용자 확인을 이 새 화면 검증으로 확대하지 않는다. 새 worktree의 화면과 운영 배포는 미검증이다.

## 사용자가 실행하고 확인할 환경

기존 BE `http://127.0.0.1:8000`, 인증 FE `http://127.0.0.1:5181`와 전용 DB를 유지했다. 이번 수정 시 조회 FE `http://127.0.0.1:5182`가 이미 실행 중이며 cwd는 이 전용 worktree였다. 모드와 새 상태 필터 모듈 제공을 터미널 GET으로 확인했다. 서버 시작·종료·재시작은 하지 않았다. 아래는 해당 서버가 종료된 경우에만 사용할 재실행 예시다.

```bash
cd /Users/kyj/Documents/skala/29_final_project/FE-report-query-api
nvm use
VITE_AUTH_MODE=real VITE_REPORT_QUERY_MODE=real VITE_API_REAL=incidentReport npm run dev -- --host 127.0.0.1 --port 5182 --strictPort
```

현재 실행 중인 `http://127.0.0.1:5182/#/login`에서 공정 계정 로그인 후 `/#/reports`, QA 계정은 `/#/qa/reports`를 연다. 목록·요약 확인, 검색/필터 빈 결과와 해제, 정렬·페이지 크기, 행 펼침·문서 안내·목록 복귀를 확인한다. 로그아웃·다른 계정 로그인 뒤 이전 목록과 이동 state가 노출되지 않는지도 확인한다. 현재 자료에서는 pending=0이 정상이며 이를 확인하려고 seed를 추가하지 않는다.

## 이번 UI 복원 수정 파일

- `src/components/ReportListPanel.vue`: 빈 셀 specificity·전체 열 영역·안내 내부 중앙 정렬, 목록/오류 최소 높이, 페이지 중앙 정렬.
- `src/incidentStatusFilter.js`, `src/views/IncidentReportList.vue`: 기존 상태 선택지와 cols:3 재사용, 표시용 선택값과 서버 조건의 명시적 변환.
- `src/incidentQuery.js`, `src/incidentReports.js`, `src/router.js`: 문서 4종 허용 목록·표시명·미지원 경로 차단. 사건 상태·total·요약은 변경하지 않음.
- `src/incidentQuery.test.js`, `src/incidentReports.test.js`, `src/reportQueryRouting.test.js`: 상태 순서/이름/매핑·임시 선택·전체/초기화·4종 문서·851 mock 승인 격리·미지원 경로 회귀.
- `README.md`, `AGENTS.md`, 이 문서: 현재 모드·UI/서버 대응·실서버 증거와 한계 동기화.

`ReportListFilters.vue`·`reportListFilterOptions.js`·`reportListStatus.js`·`status.js`는 이번 수정에서 되돌리거나 고치지 않고 기존 구조·함수를 재사용했다. 기존 미커밋 API 연결 변경은 보존했고 stage·커밋·push·외부 문서 변경은 하지 않았다.

## 화면 높이에 따른 목록 영역

이번 높이 수정은 `src/App.vue`와 `src/components/ReportListPanel.vue` 및 이 설명만 변경했다. API·상태 필터·문서 허용 목록·저장·권한·페이지 계산은 변경하지 않았다.

- 보고서 관리 루트 두 경로에서만 shell 최소 높이를 100dvh로 지정한다. 기존 세로 flex인 main에서 제목의 실제 높이를 먼저 사용하고, ReportListPanel이 남은 공간을 차지한다. 모바일은 상단 메뉴 행 auto, main 행 minmax(min-content,1fr)로 실제 메뉴 높이도 반영한다.
- 패널은 기존 padding·gap을 유지하는 세로 flex다. 요약 카드·필터·페이지는 자연 높이로 배치하고 목록 카드·scroll wrapper만 flex-grow로 남은 공간을 받는다. 상단 카드나 필터가 줄바꿈되면 해당 실제 높이만큼 목록의 여유 공간이 줄어든다. 상단 높이를 추정한 px 상수나 JS 측정은 사용하지 않는다.
- 일반 표는 flex:none으로 고유 높이를 유지한다. 빈 표만 flex-grow를 적용하고 tbody가 남은 표 높이를 받게 한다. 빈 표 thead의 height:0은 내용이 요구하는 고유 높이보다 줄이지 않는 table row-group의 최소 요청이며 고정 px 높이나 clipping이 아니다. td는 table-cell과 전체 열 colspan을 유지한다. 144px 메시지 최소 높이를 없애고 빈 셀의 vertical-align:middle과 내부 중앙 정렬을 사용한다.
- 로딩 중 페이지 조작은 visibility:hidden/aria-hidden으로 감추되 자연 높이 자리를 유지한다. 초기 가상 총수는 보이지 않고 페이지 유무로 목록 공간이 바뀌지 않는다. 오류 안내도 기존 분기에서 세로 flex로 가용 영역을 채운다.
- height/max-height로 목록을 고정하거나 세로 overflow를 숨기지 않았다. 데이터 행과 펼친 문서의 고유 높이를 보존하고 내용이 많거나 창이 작으면 shell과 문서가 자연스럽게 길어진다. 일반 데이터 행이 남은 공간을 나눠 갖지 않는다.
- 높이 수정 당시 에이전트의 브라우저 배치는 미검증이었다. 이후 사용자가 마지막 높이 조정까지 정상 반영을 확인했다고 전달했다. 이를 에이전트의 화면 검증이나 모든 브라우저 시나리오 통과로 확대하지 않는다.

높이 수정 검증: `npm run lint` 오류·경고 0, `npm run build` 성공, `git diff --check` 통과. 5182의 기존 PID 72390과 cwd 유지, 최신 패널 모듈 GET 200을 확인했다. 화면 렌더링·브라우저 검증은 수행하지 않았고 이전 775개 테스트 결과를 이번 레이아웃 검증으로 재사용하지 않는다.

## #69 이후 develop 반영을 위한 통합

#59는 merge commit `17410e2f01d4c0589c66aa011ffd2a6b94bd013d`로 develop에 병합됐다. 부모는 `8a6fa98`과 인증 head `4a98f24`이며 squash가 아니다. #69는 조회 head `6e452aac471f284352d75caec43bc732d48e849a`를 인증 브랜치에 merge commit `305daf82cff503825bba150011adcae5267c52de`로 병합했다. develop에는 조회 변경이 없음을 확인하고 조회 브랜치에 확인된 최신 develop `17410e2`를 merge했다. #59/#69를 revert하거나 이력을 재작성하지 않았다.

통합 전 HEAD는 로컬 `refs/backup/SCRUM-91-report-query-before-develop-20261208`에 보존했다. 실제 충돌은 `src/components/ReportListPanel.vue` 한 파일의 3곳이다. import는 computed와 nextTick/watch를 합쳤고, root의 접근성·초점 복구·오류 전달과 조회 단계의 busy/페이지/높이 CSS를 모두 유지했다. api.js 등 자동 병합 파일도 확인해 인증·사용자별 저장소·실제 조회 API와 develop useLoad.refresh/stale·오류 안내를 보존했다.

새 PR base는 반드시 `develop`, compare는 `feat/SCRUM-91-report-query-api`다. 이전 인증 브랜치 base 안내는 #69 이전 기록이며 새 PR에 사용하지 않는다. 인증 브랜치와 develop에는 직접 push하지 않는다.

### #64와 실제 조회·인증 경계의 결합

- 일반 화면의 develop useLoad.refresh·stale와 공통 focus 1초 중복 제한을 유지했다. 실제 목록은 기존 취소/세대 로더에 quiet 조회를 추가해 현재 표·실패 안내·검색·펼침·높이를 유지한다. 배경 503/통신 실패는 이전 서버 자료와 별도 stale 오류를 유지하고 토스트로 한 번 알린다. 성공하면 stale을 해제한다. mock이나 새 성공 자료로 대체하는 것이 아니다.
- 배경 401/403·응답 계약 불일치는 자료를 비우고 기존 오류/인증 경계로 처리한다. 사용자가 누른 재시도와 조회 조건 변경은 기존 로딩·취소·늦은 응답 검사를 유지한다. 배경 처리 중 aria-busy만 알리고 표를 스켈레톤으로 바꾸지 않는다. develop 패널의 안내 전환 초점 복구와 안쪽 포커스 테두리를 보존했다.
- 창 복귀의 세션 재확인은 이전에 서버로 확정한 동일 사용자만 화면·세대를 유지한다. 최초 진입/새로고침은 기존처럼 인증·내 정보 확인 전 보호 화면을 열지 않는다. 사용자 또는 역할 변경은 세대를 올리고 기존 역할을 해제한 뒤 문서를 다시 불러와 메모리·저장소를 격리한다. 세션 없음은 만료 처리, 통신·내 정보 실패는 오류 처리하며 이전 사용자 상태를 해제한다.
- 실제 목록 요청은 진행 중인 인증 확인을 기다린 뒤, 취소·동일 사용자 세대를 다시 확인하고 서버 조회를 시작한다. 따라서 창 복귀 세션 확인과 목록 재조회가 경합하거나 로그아웃/계정 전환한 뒤 이전 조회가 출발·반영되지 않게 한다. 같은 사용자 확인은 공유 Promise를 사용한다.
- 레이아웃·7개 상태/3열·문서 4종·실제 식별자·서버 total은 유지했다. 본문·업무 쓰기·SSE는 추가하지 않았고 기존 mock 저장본·DB/seed 자료를 보존했다.

통합 후 화면은 에이전트가 브라우저로 확인하지 않았다. 이전 높이 조정까지의 사용자 정상 확인은 통합 이전 조회 head에 대한 기록이다. 새 통합본은 창 복귀 시 표/실패 안내와 초점 유지, 1초 내 연속 focus, 계정 변경/만료, 작은 화면·문서 펼침을 사용자가 재확인해야 한다.

### 통합본 검증 결과

최종 수정까지 포함해 Node 22로 `npm test` 75개 파일·811개 테스트, `npm run lint` 오류·경고 0, `npm run build`, `git diff --check`를 새로 통과했다. 이전 775개 결과를 재사용하지 않았다. 조용한 자료/실패 유지·stale 회복·401/403 해제·사용자/역할 변경·취소·늦은 응답·이동 실패 상태 해제·focus 1초 제한/해제 회귀를 포함한다. 계정 변경 후 문서 이동이 실패하는 새 경로는 실패 테스트로 재현한 뒤 새 세대로 오류를 정리하도록 수정해 통과시켰다.

BE :8000 및 기존 FE :5182에서 pro·qa의 목록/요약/제품 200, 반복 조건 200, sort 6종 × 두 방향 200, 빈 검색·offset=1 빈 페이지, 잘못된 상태 422를 확인했다. health 200/database=ok, 사건은 incident_id=1/Batch 717/완료 1건이고 제품은 2개, pending 카드 값은 모두 0이다. 진행 사건·populated 다중 페이지·실제 브라우저의 DOM/초점 검증은 남아 있다. 브라우저·Safari·촬영은 수행하지 않았고 기존 FE/BE/DB 서버를 재시작하거나 업무 자료를 변경하지 않았다.

최종 develop 대비 diff는 조회 단계 파일과 auth.js·인증/재조회 회귀 등 필요한 호환성 변경만 포함한다. 최신 develop의 오류 안내·토스트·공통 재조회 코드는 그대로 보존했다. #59/#69를 revert하거나 인증 브랜치/develop에 직접 push하지 않는다. PR 생성·병합과 외부 이슈/Jira/Notion 수정은 수행하지 않는다.

### 작업 중 갱신된 develop #68 추가 통합

첫 통합 `37017b954245dda11e459ac2ef8d9eb0a39d7358`을 일반 push한 직후 develop이 `d11393b86c80e6f9d42083f1bcea30b6c672c54a`(#68 RCA 보완·재제출)로 갱신된 것을 확인했다. develop 대상 PR을 바로 통합할 수 있도록 이 추가 SHA를 고정하여 한 번 더 merge했다. 첫 통합본은 `refs/backup/SCRUM-91-report-query-before-d11393b`에도 보존했다.

실제 추가 충돌 파일은 AGENTS.md·README.md·src/App.vue·src/api.js다. 문서에는 실제 조회와 기존 보완 mock 범위를 함께 남겼고 App은 workspaceVisible·로그아웃 복귀 재시도·role.version 화면 key와 목록 높이를 결합했다. API는 실제 조회 import/호출과 기존 보완 mock/실제 미지원 guard를 각각 유지했다. develop의 routeGuard/finalRoleGuard와 sessionScope, 사용자별 보완 저장소·알림은 그대로 보존했고 보완 API를 새로 연결하지 않았다.

#68이 공통 mock 상태 선택지에 보완 필요·수정 중·재검토 중을 추가했으므로 실제 조회의 incidentStatusFilter만 명시적 서버 매핑 허용 목록으로 제한했다. mock 10개 선택지는 그대로 두고 실제 7개/3열을 유지한다. 실제 서버에 없는 보완 상태를 요청하거나 실제 행에 mock 보완 상태를 합치지 않는다. 동일 사용자 세션 재확인이 role.version을 올리지 않아 기존 보완 요청의 세대 검사와 화면 key도 보존됨을 회귀 검증했다.

앞선 75개 파일·811개 검사는 첫 통합본의 기록이다. 이 추가 통합 뒤 전체 검사와 실서버 결과는 별도로 새로 확인하며 이전 결과를 재사용하지 않는다.

추가 통합 최종 검증: 전체 83개 파일·865개 테스트 통과, 린트 오류·경고 0, 빌드·diff 검사 통과. 이전 811개 결과를 재사용하지 않았다. 기존 #68 보완/로그아웃 회귀와 실제 7개 선택지 분리·동일 사용자 역할 세대 유지 회귀를 포함한다. BE 직접·5182 프록시에서 두 계정의 목록/요약/제품과 실제 7개 필터 조건이 모두 200이며 완료 1건, 나머지 상태·851 검색·offset=1은 0건이다. 보완 필요 status는 BE가 422로 거부함을 확인했다. 현재 FE App·목록·공통 패널 모듈 GET도 200이다. 실제 브라우저의 배치/초점 확인과 진행 사건·채워진 다중 페이지 검증은 수행하지 않았다.


## 2026-12-09 미커밋 통합본 검증 결과

- Node 22.16.0에서 새 전체 검사 100개 파일·1,069개 테스트, lint 오류·경고 0, 기본 build와 인증/목록/발생보고서 real build를 통과했다. 이전 865개 결과를 재사용하지 않았다. 첫 표시 상태의 작성/확인 묶음과 9개 업무 상태→7개 표시 상태, 두 역할 실제 route·readonly, 배열 query의 router 직렬화 왕복, 식별자 불일치·사용자/역할 전환·기존 취소/늦은 응답 회귀를 포함한다.
- BE 직접 8000과 FE 프록시 5182에서 pro·qa 각각 실제 FE API/매핑/복귀 함수를 실행했다. 로그인·내 정보·복수 표시 상태/유형/제품 조건·요약·제품·7개 표시 상태·851 빈 검색·offset=1·발생보고서 GET·로그아웃을 새로 확인했다. 네 조합 각각 20개 요청을 수행했으며 업무 쓰기는 없었다. 공개 실행 모듈에서도 auth=real, reportQuery=real, VITE_API_REAL=incidentReport를 확인했다. VITE_NOTIFICATION_API=mock이며 all은 사용하지 않았다.
- 실제 목록은 사건 1 / INC-SIM-17-717 / Code 17 / Batch 717 / order_id=2 완료 1건이다. 발생보고서는 기존 다섯 절로 변환되고 can_edit/can_approve=false다. 원시 status와 display_status는 별도 보존한다. 요약은 공정 2개·QA 3개 카드 각각 0/1이며 851로 목록이 비어도 전체 집계는 1이다. 문서는 4종을 표시하되 실제 목록 링크는 발생보고서 한 종류만 제공한다.
- 실제 사건의 왕복 조건은 q=717, display_status=완료/RCA 진행 중, incident_type=수율 일탈/수율 이상, product_code=17/13, pending_only=false, sort=batch, order=asc, limit=50, offset=0, opened=incident:1이다. 처리 필요는 끈다. 완료와 진행 상태를 함께 고르면 OR 조건이므로 717이 남는다. 비영 offset에서 행이 있는 왕복과 처리 필요 true 보존은 fixture(전체 73건·limit 7·offset 14)로 검증했고 실제 자료로 입증한 것은 아니다.
- 실행 서버는 이 작업본의 PID 48056 / 127.0.0.1:5182다. HEAD는 9ddaa417230e9ba82fe70a4663199f9ff809a912, MERGE_HEAD는 d309d598f569b2d7e6ceb628568c2c23f71ed929를 유지한다. 현재 화면은 이 두 이력과 미커밋 보완으로 구성된 통합 검증본이며 원래 HEAD 그대로의 화면이 아니다. 사용자 화면 확인은 대기이며 브라우저·Safari·Playwright·촬영을 하지 않았다.

### 사용자 확인 URL과 순서

로그인: http://127.0.0.1:5182/#/login. pro는 person_id=7 공정 엔지니어, qa는 person_id=8 품질 담당자이며 비밀번호는 기존 공유 값을 사용한다.

| 역할 | 목록 | 직접 발생보고서 |
|---|---|---|
| 공정 | http://127.0.0.1:5182/#/reports | http://127.0.0.1:5182/#/reports/incidents/1/incident |
| QA | http://127.0.0.1:5182/#/qa/reports | http://127.0.0.1:5182/#/qa/reports/incidents/1/incident |

각 역할로 로그인한 뒤 목록에서 위 실제 왕복 조건을 설정한다. 상태는 완료+RCA 진행 중, 유형은 수율 일탈+이상 추세, 제품은 Code 17+Code 13을 선택하고 처리 필요는 끈다. 배치 정렬 asc·페이지당 50건·첫 페이지를 지정한다. 사건 1 행을 펼쳐 발생보고서 문서번호를 누르면 안내가 아닌 기존 본문이 열려야 한다. Code 17 / Batch 717 / INC-SIM-17-717과 읽기 전용을 확인한 뒤 화면의 ‘보고서 관리’ 복귀를 사용한다. 검색·복수 필터·처리 필요 false·정렬·페이지 크기·첫 페이지·펼침 및 기존 행 복귀 정보를 확인한다. 직접 URL 진입은 목록 문맥이 없으므로 본문 GET 검증에만 사용하고 왕복 검증을 대신하지 않는다.

문서 4종과 역할별 카드가 유지되고, 입력 중 창 복귀에서 조용한 갱신·입력/초점이 유지되는지 확인한다. 로그아웃 후 다른 계정으로 바꾸면 이전 필터·펼침·이동 상태·늦은 응답이 새 계정 화면에 남지 않아야 한다. 다른 로컬 FE도 같은 127.0.0.1 세션 쿠키를 공유하므로 이 순서는 한 창에서 진행한다. 717은 완료 사건이라 저장·승인 검증 대상이 아니며 실제 진행 사건·정렬 순서 차이·채워진 다중 페이지는 현재 자료로 검증할 수 없다.

### 후속 담당 경계

BE #49의 CAPA 최종 승인 연결은 D 담당이다. 사건 status와 문서 status_label, 사건 updated_at, 별도 CAPA report_approved_at은 서로 구분한다. 현재 목록에는 최종 승인 시각이 없으며 문구만으로 최종 승인을 추론하지 않는다. 사건 상태가 같아도 기존 quiet 로더는 새 문서 정보·시각 응답 전체를 교체할 수 있다. incidents SSE 수신과 target.report=capa 문서 이동은 다음 작업이며 이번에 구현하지 않았다. 승인 후 이벤트 검증은 조율된 승인 가능 사건이 필요하다. 717을 변경하거나 851·852가 존재한다고 가정하지 않는다.

BE·DB 변경/재시작/초기화/적재, 업무 PATCH/승인/Agent 실행/알림 읽음, 다른 담당 작업본 수정, Git commit/push/PR/외부 문서 변경은 하지 않았다. 로컬 충돌 해결과 검증을 마쳤으나 merge commit은 만들지 않았으며 상태는 ‘미커밋 통합 검증본, 사용자 화면 확인 대기’다. 이후 사용자 화면 확인도 commit/push 권한으로 확대하지 않는다.
