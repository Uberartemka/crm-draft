import { createApp } from 'vue'
import '@fontsource/manrope/cyrillic-400.css'
import '@fontsource/manrope/cyrillic-500.css'
import '@fontsource/manrope/cyrillic-600.css'
import '@fontsource/manrope/cyrillic-700.css'
import '@fontsource/manrope/latin-400.css'
import '@fontsource/manrope/latin-500.css'
import '@fontsource/manrope/latin-600.css'
import '@fontsource/manrope/latin-700.css'
import App from './App.vue'
import { router } from './router'
import { initTheme } from './theme'
import './styles/global.css'

initTheme()
const app = createApp(App).use(router)
void router.isReady().then(() => app.mount('#app'))
