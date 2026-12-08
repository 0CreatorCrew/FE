import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import { installCrashGuard } from './crash'
import './styles/tokens.css'
import './styles.css'

const app = createApp(App).use(router)
installCrashGuard(app, router)
app.mount('#app')
