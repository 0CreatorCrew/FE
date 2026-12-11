# #142 CAPA 분석 유사 사례·문서 근거 연결

## 기준 및 범위

- 이슈 #142 / SCRUM-154 / fix/SCRUM-154-capa-analysis-evidence
- 독립 작업본: /Users/kyj/.codex/worktrees/capa-evidence-investigation/FE
- 원격 이슈 브랜치와 최신 develop의 시작 SHA는 a9b512ea0672bc76d572cb8cf27dfd1af02d6842. merge는 Already up to date였다.
- #132·#136 작업본·커밋·서버를 보존한다. BE·DB·API 계약·분석·승인·적재·배포는 변경하지 않는다.

## 원인과 수정

GET /api/v1/capa/3의 similar_cases1건·document_evidence5건은 readCapaFinalReport에서 보존됐지만 ServerCapaAnalysis record가 causes/actions만 재구성해 화면에서는 사라졌다. 같은 실제 컴포넌트를 쓰는 공정·QA가 함께 영향을 받았다.

- capaAnalysisPresentation.capaAnalysisRecord를 추가해 기존 GET 자료를 공통 표시 모델에 연결한다. 누락 필드는 별도 안내, 실제 빈 배열은 자료 없음, 잘못된 형식은 기존 LoadFail로 구분한다.
- 사례 선택 키는 문자열 incident_id이며, 화면 레이블은 Code·Batch다. 같은 배치 번호·다른 제품/사건을 혼동하지 않고 matched_categories=[]도 삭제하지 않는다. 복수 조치의 action_id/type/cause/content/scope/rationale을 보존한다.
- 문서는 chunk_id를 불투명 식별자로 유지하고 source/document/location/excerpt/reference/action_ids를 보존한다. action_ids와 현재 조치 action_id 관계로 원인에 연결한다. 미연결 항목은 별도 안내 영역에 두며 특정 원인에 임의 귀속하지 않는다.
- SimilarPick·QaCapaSimilar·QaCapaDetail과 기존 펼침·접기/선택 query를 재사용한다. 실제 근거 펼침 scope에는 incident_id·제품·배치·문서·선택 원인을 포함한다. mock scope와 mock 비교/문서 계약은 유지한다.
- 사용자 후속 지시에 따라 실제 문서의 **발췌 보기 버튼과 별도 실제 팝업은 제공하지 않는다.** 펼친 카드에서 발췌를 읽기 전용으로 읽고 접는다. mock의 기존 원문 보기·팝업·Esc·초점 복귀는 보존한다.
- 전체 원문·목차·문서 URL·버전·실측·다른 RCA 자료를 생성하거나 정규식으로 추정하지 않는다. sourceRca는 기존 원인 제목 대조에만 사용한다.
- 사건·제품·배치 및 제공된 문서 번호를 대조하고 문서 번호 변경도 기존 조회 취소/재검증 키에 포함한다. 기존 인증 세대·취소·늦은 응답 방지와 업무 권한을 유지한다. CAPA404는 계획을 찾지 못했다는 안내로 정상 빈 자료와 구분한다.

## 실제 API와 격리 검증의 구분

| 검사 | 실제 확인 범위 | 제한 |
|---|---|---|
| 배포 GET | 공정·QA 로그인204, CAPA 사건3 GET200. Code13/Batch851/CAPA-2026-1211-851, 사례1·SOP5건을 최종 재조회 | 배포 FE를 수정·배포하지 않음. 배포 화면 자체는 기존 버전 |
| 실제 응답의 새 FE 표시 | 위 GET 저장 응답을 새 adapter·실제 QaCapaDetail로 격리 렌더. 선택값capaSimilar=1로717 비교, 문서5개, source/location/excerpt 확인 | 실시간 배포 API에 붙은 신규 화면 E2E로 과장하지 않음 |
| 로컬 실제 API | 127.0.0.1:5332 → 기존 로컬8000. QA 사건1/Code17/717의 GET200 빈 두 배열 및 화면의 빈 안내 확인. 사건5/851 CAPA404와 계획 없음 안내 확인 | 배포3과 로컬5는 별개. 새 자료를 만들기 위해 재분석/적재하지 않음 |
| 역할 | 공정·QA의 실제 배포 GET, 두 역할 ServerCapaAnalysis 연결 테스트, 공통 상세 표시 | 공정의 별도 실제 로그인 브라우저 검증은 미수행 |
| mock | 기존 capaPlan을 같은 상세 컴포넌트에 격리 공급. 기존 원문 보기 → 팝업 → Esc 닫기 → 버튼 초점 복귀 확인 | 실제 mock 업무 승인·제출 상태를 진행하지 않음 |
| 키보드·좁은 화면 | Enter로 사례 선택·문서 펼침, 문서5개·발췌 버튼0개 확인. CSS390px에서 본문 가로 넘침 없음. 임시 viewport 복원 | 스크린샷 촬영/제출 없음 |

임시 검증 HTML과 원본 응답은 ignored .temp 및 저장소 밖 recovery에 보관하며 커밋하지 않는다. 실제 API 실패를 가리는 fallback은 아니다. 이 HTML은 실제 큐·읽음·승인·분석 요청과 연결되지 않은 격리 표시 검사다.

## 실행 주소

- 실제 로컬 QA 빈 자료: http://127.0.0.1:5332/#/qa/capa/incidents/1/analysis?code=17&batch=717&docNo=CAPA-SIM-17-717
- 실제 로컬 QA 미생성: http://127.0.0.1:5332/#/qa/capa/incidents/5/analysis?code=13&batch=851
- 배포 GET 저장 응답의 격리 표시: http://127.0.0.1:5332/.temp/e142-preview.html
- 기존 mock 격리 표시: http://127.0.0.1:5332/.temp/e142-preview.html?sample=mock

ignored .env.local은 인증·알림·보고서 목록·RCA 읽기/보고서 real, VITE_API_REAL=all,capaReport. 프록시는 기존 http://127.0.0.1:8000 그대로다. 새 BE나 DB를 기동하지 않았다.

## 자동 검사·사용자 확인

기존 원인·조치 검증을 유지하고 공정/QA의 실제 사례·문서 전달까지 확장했다. adapter의1/5건 보존·같은 배치/다른 사건·복수 조치·null·빈 배열·누락·잘못된 형식·문서 귀속·사건/원인 전환 scope를 검사한다. 기존 테스트를 삭제하거나 약화하지 않았다.
관련6파일/90개, 전체204파일/2761개 테스트 통과. lint 오류·경고0, build 성공. 기존 500kB 초과 청크 경고는 남아 있다.
사용자가 확인한 격리 화면에서 발췌 보기 제거 요청을 반영했다. 이는 사용자의 전체 완료 조건 직접 검증을 의미하지 않는다. 서버500·403·계정 전환을 브라우저에서 강제 재현하지 않았으며 기존 요청/권한 회귀 테스트와 분리해 보고한다.
