import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import { installCrashGuard } from './crash'
// 글꼴은 저장소 안의 파일로 받는다(바깥 글꼴 서버를 기다리다 글자가 한 번 바뀌던 것을 줄인다). 글꼴 이름 끝에 Variable이 붙는다
import '@fontsource-variable/outfit/wght.css'
import '@fontsource-variable/noto-sans-kr/wght.css'
import './styles/tokens.css'
import './styles.css'

const app = createApp(App).use(router)
installCrashGuard(app, router)
app.mount('#app')
