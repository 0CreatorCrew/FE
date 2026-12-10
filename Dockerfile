# 화면 이미지. 1단계에서 Vue 코드를 정적 파일로 만들고, 2단계의 nginx가 그 파일을 내준다.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci
COPY . .
# 비어 있는 저장소 변수는 실연동 기본값을 덮지 않는다. 명시한 업무 모드만 재정의한다.
ARG VITE_API_REAL
RUN if [ -z "$VITE_API_REAL" ]; then unset VITE_API_REAL; fi; npm run build

FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
