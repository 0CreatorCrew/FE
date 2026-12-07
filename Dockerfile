# 화면 이미지. 1단계에서 Vue 코드를 정적 파일로 만들고, 2단계의 nginx가 그 파일을 내준다.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
# 서버에서 받을 api.js 함수 이름을 쉼표로 적는다. 비우면 전부 가짜 응답(src/data)으로 돈다.
# 백엔드에 주소가 생긴 것만 깃허브 저장소 변수 VITE_API_REAL에 더한다. (2026-12-07 기준 all이면 대시보드가 깨진다)
ARG VITE_API_REAL=
ENV VITE_API_REAL=$VITE_API_REAL
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
