import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

const reactStub = fileURLToPath(new URL('./src/shims/react-stub.js', import.meta.url))

export default defineConfig({
  // 상대 주소로 내서 하위 주소(/yield/ 등)에 올려도 깨지지 않게 한다. 해시 라우터라 안전하다
  base: './',
  test: { env: { VITE_AUTH_MODE: 'mock', VITE_REPORT_QUERY_MODE: 'mock' } },
  plugins: [vue()],
  // bot-avatars의 그리기 함수만 쓴다. React가 묶음에 들어오지 않게 빈 껍데기로 돌린다(src/shims/react-stub.js)
  resolve: {
    alias: [
      { find: /^react\/jsx-runtime$/, replacement: reactStub },
      { find: /^react$/, replacement: reactStub },
    ],
  },
  // 모든 화면이 <script setup>이라 옛 방식(Options API) 지원 코드를 묶음에서 뺀다
  define: { __VUE_OPTIONS_API__: false },
  // 개발할 때 /api와 /health를 로컬 백엔드로 넘긴다. 운영에서는 인그레스가 같은 일을 한다
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: { '/api': 'http://127.0.0.1:8000', '/health': 'http://127.0.0.1:8000' },
  },
})
