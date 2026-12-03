import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  // 상대 주소로 내서 하위 주소(/yield/ 등)에 올려도 깨지지 않게 한다. 해시 라우터라 안전하다
  base: './',
  plugins: [vue()],
  // 개발할 때 /api와 /health를 로컬 백엔드로 넘긴다. 운영에서는 인그레스가 같은 일을 한다
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: { '/api': 'http://127.0.0.1:8000', '/health': 'http://127.0.0.1:8000' },
  },
})
