# 화면 이미지. 1단계에서 Vue 코드를 정적 파일로 만들고, 2단계의 nginx가 그 파일을 내준다.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
# 실제 서버를 부를 기능을 빌드할 때 정한다. 여기 적은 값이 배포 기본값이다.
# VITE_API_REAL: 서버에서 받을 기능 이름을 쉼표로 적는다. 깃허브 저장소 변수 VITE_API_REAL이 비어 있으면 아래 목록(연동이 끝난 기능)을 쓰고,
# 값을 넣으면 그 값이 이긴다. all은 쓰지 않는다(미연동 기능까지 "지원하지 않음" 오류로 바뀌어 대시보드가 깨진다).
# 전부 가짜 응답(src/data)으로 만들려면 저장소 변수에 mock을 넣고, 아래 세 값도 mock으로 넘긴다.
ARG VITE_API_REAL=
ENV VITE_API_REAL=${VITE_API_REAL:-monitoring,yieldHistory,incidentReport,capaReport,completionReport,capaEffectiveness,capaActions,capaAction,saveCapaPlan,approveCapaPlan,approveCapaReport,saveCapaEffectiveness,approveCapaEffectiveness,saveCompletionReport,approveCompletionReport}
# 알림 센터와 실시간 알림, RCA 결과와 진행, RCA 보고서. real이 아니면 가짜 응답으로 돈다.
ARG VITE_NOTIFICATION_API=real
ARG VITE_RCA_READ_API=real
ARG VITE_RCA_REPORT_API=real
ARG VITE_CHAT_API=real
ENV VITE_NOTIFICATION_API=$VITE_NOTIFICATION_API VITE_RCA_READ_API=$VITE_RCA_READ_API VITE_RCA_REPORT_API=$VITE_RCA_REPORT_API VITE_CHAT_API=$VITE_CHAT_API
# Vite는 빌드 때 값을 정한다. 저장소 변수가 빈 값이어도 기본 시연 표시를 유지한다.
ARG VITE_DEMO_CURRENT_BATCH=true
ARG VITE_DEMO_CURRENT_PRODUCT=13
ARG VITE_DEMO_CURRENT_CAMPAIGN=920013
ARG VITE_DEMO_CURRENT_BATCH_NO=851
ENV VITE_DEMO_CURRENT_BATCH=${VITE_DEMO_CURRENT_BATCH:-true} \
    VITE_DEMO_CURRENT_PRODUCT=${VITE_DEMO_CURRENT_PRODUCT:-13} \
    VITE_DEMO_CURRENT_CAMPAIGN=${VITE_DEMO_CURRENT_CAMPAIGN:-920013} \
    VITE_DEMO_CURRENT_BATCH_NO=${VITE_DEMO_CURRENT_BATCH_NO:-851}
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
