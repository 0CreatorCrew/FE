# #132 전면 알림 표시 검토 및 검증

## 작업 기준

- 브랜치: `fix/SCRUM-148-front-notification-presentation`
- 독립 작업본: `/Users/kyj/.codex/worktrees/front-notification-presentation/FE`
- 시작 HEAD 및 이슈 기준: `409dbc975fd7a773db1d4d6d31db1515ef7499a0`. fetch한 develop `57f22480c9a83f7bde08e859ccdf4e184fdfaa2b`는 #113 병합분으로, 이번 브랜치에 임의 통합하지 않았다. PR base는 develop이다.
- #113 작업본·5205와 공유 BE·DB를 보존했다. 새 FE만 5318에서 실행한다. BE 코드·DB·계약·Notion 변경, 이벤트 생성을 위한 적재·삭제·승인·분석은 하지 않았다.

## 유형별 조사표

공통 현재 UI는 Alarm 창·AlarmMail 봉투·나중에 보기/지금 확인하기·Esc·초점 복귀다. 기존 서버 전면은 모두 request 문서 분기였다. 표의 역할은 서버 수신과 FE 노출을 구분한다. 실제 계약은 고정 BE 4d175ee6의 app/schemas/notification.py 및 app/services/notification_service.py를 읽기 전용으로 대조했다. 운영 이벤트 발생 성공을 의미하지 않는다.

| 서버 유형 / mock 출처 | 수신 역할·조건 | 기존 그림·색·제목·본문 | 버튼·기존 목적지 | 재사용·수정 및 없는 항목 |
|---|---|---|---|---|
| 수율 일탈 / data/notifications.js → api.notifications → notify → alarm | 감지 후 공정·QA. mock 공정 전면 우선 대상 | mock 그래프/빨강, 서버 문서/빨강. Batch 수율 일탈, 실제 감지 요약 | 대시보드(mock), 실제 incident target 검증 후 발생보고서(server) | yield 목적/빨강 통일. 최근 값 없으면 경고 그림과 실측·하한·단위 요약. 서버 과거 수율 필드 없음 |
| 수율 이상 / 같은 mock 자료 | 감지 후 공정·QA. mock은 센터만, 실제 신규 수신은 기존 정책 | mock 추세/노랑, 서버 문서/노랑. 이상 추세·감지 요약 | 기존 배치/발생보고서 연결 | 같은 yield 목적/노랑. 자료 부족 시 수치·그래프 생성 없음. mock 전면 수신 정책은 확대하지 않음 |
| RCA 완료 / 운영 mock 동일 이벤트 없음 | 분석 완료 후 양 역할 수신. FE QA는 검토 검증 전 숨김 | 돋보기/사건색, RCA 보고서 작성 완료를 기존 row가 분석 완료로 정정 | 실제 RCA 문서, mock 견본은 업무 연결 없음 | 돋보기·파랑·RCA 분석 완료. 제출/승인 완료로 표현하지 않음 |
| 검증된 RCA 검토 요청 / qaNotices.qaNoticeItems | QA, 실제 보고서 status=RCA 보고서 검토 중 및 can_approve=true 대조. mock 유효 제출본 pending | 문서/사건색, 승인 또는 검토 요청·제출 안내 | serverRcaReport 검증 후 QA 사건 보고서 / mock submissionPath | 문서+확인 아이콘·검토 요청 명칭·파랑. 독립 BE 검토 요청 이벤트 없음. 제목으로 상태 추측하지 않음 |
| RCA 보완 요청 / rcaRevision.revisionNotices | mock 공정, QA의 changes-requested 제출본 | 문서/파랑, 보완 요청·실제 검토 의견 | revisionTarget의 수정 초안 | 공통 review 그림·보완 요청 명칭, 의견 보존. 실제 보완 요청 이벤트/API 미지원 |
| RCA 승인 / 운영 mock 동일 이벤트 없음 | QA 승인 후 공정. 기존 공정 전면 제외·센터 표시 | 문서/사건색, RCA 보고서 승인 완료·서버 요약 | 실제 RCA target | report 목적/파랑. 기존 수신·전면 제외 유지, 견본으로만 전면 확인 |
| CAPA 완료 / 운영 mock 동일 이벤트 없음 | Agent 완료 후 양 역할. 기존 FE 공정 숨김 | 돋보기/사건색, CAPA 분석 완료·분석 요약 | QA CAPA 문서. 공정 미연결 안내 유지 | analysis 목적/돋보기·파랑. 승인·제출 추정 없음 |
| CAPA 승인 / 운영 mock 동일 이벤트 없음 | QA 계획 승인 후 공정. 기존 공정 전면 제외 | 문서/사건색, CAPA 분석 승인 완료·조치 시작 요약 | 기존 target=capa, 공정 미연결 안내 | report 목적·파랑, 업무 실행 추가 없음 |
| 유효성 평가 / qaNotices.capaResultNoticeItems는 별개인 조치 결과 도착 | 서버 평가 완료 후 양 역할, 기존 공정 숨김. mock은 조치 결과 기록이 있을 때 QA | 서버 돋보기/사건색, 평가 완료. mock 문서/사건색, CAPA 조치 결과 도착 | QA 평가 경로 / mock capaEvaluationPath | 서버 analysis 목적. mock 조치 결과는 report 목적과 기존 유효성 평가 버튼 보존. 서로 같은 완료 이벤트로 꾸미지 않음 |
| CAPA 보고서 승인 / 운영 mock 동일 이벤트 없음 | QA 최종 승인 후 공정. 기존 전면 제외 | 문서/사건색, row는 작성 완료로 이름 변경 | target=capa, 기존 역할별 목적지 | 전면만 type으로 승인 완료를 명시, 센터의 기존 작성 완료 표기는 범위 밖이라 유지 |
| 완료보고서 승인 / 운영 mock 동일 이벤트 없음 | QA 종결 승인 후 공정. 기존 전면 제외 | 문서/사건색, row는 작성 완료로 이름 변경 | target=completion, 기존 역할별 목적지 | 전면은 승인 완료, 상태/종결 조작 없음 |
| RCA 보고서·CAPA 보고서·CAPA 수행 완료·완료 보고서 / 운영 mock 대응 없음 | BE는 과거 저장값 조회 호환만, 신규 생성 안 함. CAPA 보고서는 QA만 | 기존 문서, 서버 제목·본문 | 기존 target.report 계약 | report/파랑. 신규 검토·분석 이벤트로 해석하지 않음 |
| 미지원 유형 / 운영 mock 없음 | 기존 계약이 수락한 자료만 표시 | 원문 | 기존 미지원 목적지 안내 | neutral 문서·알림 명칭, 측정값·업무 상태 생성 없음 |

## 재사용과 변경

- notificationPresentation.notificationFront 한곳에서 목적·그림 범주·강조색·제목·버튼·실측 요약·그래프 가능 여부를 결정한다. 센터용 notificationRow/notificationLine·색·정렬·건수는 유지한다.
- Alarm은 기존 창·버튼·열기·읽음·닫기·Tab/Esc·초점 복귀를 재사용한다. source.server는 데이터 공급/목적지 분기에만 사용한다. 배치 번호를 제목에서 추출하지 않는다.
- AlarmMail의 기존 봉투·그래프·문서·분석 돋보기를 재사용한다. 전용 검토 디자인은 없어 문서+기존 확인 형태의 최소 변형을 사용한다. 새 색 토큰·별도 알림 체계·CSS 복제는 없다.
- qaNotices는 실제 mock 제출 상태에서 frontPurpose를 전달한다. CAPA 조치 결과를 분석/평가 완료로 바꾸지 않는다.
- DesignSystem 및 notificationPreview는 10개 격리 견본(mock/API 쌍)을 제공한다. preview 분기는 라우터/visit 이전에 종료하며 큐·서버 읽음·업무 요청과 연결하지 않는다. QA의 동일 컴포넌트 진입용 `/qa/system`만 추가했다.
- notificationAlarm/Data/Visibility/State/Subscription/Navigation, alarm/qaNotify의 수신·역할·계정·닫기·읽음·목적지 계약은 변경하지 않았다. 과거 목록의 검증된 QA 검토 표시 등 기존 동작을 새 이벤트로 재구현하지 않았다.

## 실행 및 검증

- 공정 주소: http://127.0.0.1:5318/#/system
- QA 독립 쿠키 주소: http://localhost:5318/#/qa/system
- ignored .env.local: VITE_AUTH_MODE, VITE_NOTIFICATION_API, VITE_REPORT_QUERY_MODE, VITE_RCA_READ_API, VITE_RCA_REPORT_API 모두 real. VITE_API_REAL=all 및 기존 CAPA·계획·완료보고서 개별 real 키 활성화. 기존 프록시는 로컬 BE http://127.0.0.1:8000이며 배포/RDS로 바꾸지 않았다. .env.local과 node_modules는 커밋하지 않는다.
- 자동 검사: notificationFront의 유형·mock/API 동등성·실제0·누락/NaN·미지원·제목 상태 추측 방지·기존 승인 의미·닫기 중복/계정 검증과 기존 알림 회귀를 실행한다. 기존 테스트 삭제/약화 없음.
- 브라우저: 실제 공정 및 별도 QA 로그인 세션에서 공통 견본 확인. QA에서 수율·추세·보고서 승인·작성·검토·보완·RCA/CAPA 분석·평가의 mock/API 쌍 대조. 측정 수치는 단위 포함, 최근 자료 없는 그래프 없음. 확인 버튼은 견본만 닫는다.
- 키보드: 최초 주 버튼 초점, Tab이 나중에 보기로 순환, Esc 닫기 후 견본 버튼 초점 복귀를 확인했다.
- 좁은 화면: 실제 CSS viewport=390에서 창323px, scrollWidth=clientWidth=323. 긴 본문은 144px 영역 안에서 세로 스크롤(내용357px). 임시 viewport는 복원했다. 콘솔 error 없음. 촬영/제출은 하지 않았다.
- 실제 API: QA 과거 목록에서 851 일탈94.002/하한95.000, 717 기존 자료를 조회했다. 견본 전후 QA 미읽음1 유지. 실제 신규 SSE 이벤트 발생은 검증하지 않았다. A 등 다른 담당의 배치 기록을 E가 생성하지 않았다.
- 움직임 줄이기: 기존 prefers-reduced-motion 미디어 규칙 및 AlarmMail의 정적 표시·애니메이션 취소를 정적으로 대조했다. 현재 브라우저는 reduce=false이며 reduce=true 에뮬레이션은 수행하지 못했다. 실제 환경에서의 동작은 사용자 확인 항목이다.
- 사용자 직접 검증은 담당자의 위 검사와 별도이며 아직 받지 않았다. 실제 신규 수신과 reduce=true 브라우저 확인은 미검증으로 남긴다.

## 사용자 직접 확인

로그인 후 전면 알림에서 각 mock/API 견본을 연다. 그림·색·제목·버튼을 비교하고 Tab/Shift+Tab/Esc·초점 복귀·나중에 보기·확인 닫기·390px 긴 본문을 확인한다. OS/브라우저 움직임 줄이기를 켜고 같은 견본을 확인한다. 실제 이벤트 검증을 위해 공유 DB에 업무 쓰기를 하지 않는다.

### 최종 자동 검사 결과

Node 22.16.0에서 lint 오류·경고0, 전체202파일/2722개 테스트 통과, 실제 모드 build 성공. 신규 전면 의미 테스트16개를 포함하며 기존 테스트를 삭제하거나 약화하지 않았다. build의 기존 500kB 초과 청크 경고는 남아 있다. 테스트 프로세스만 기존 mock 기본 환경을 명시했고 실행 FE의 실제 API 모드를 바꾸지 않았다.
