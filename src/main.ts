import { createApp } from 'vue'
import '@fontsource/jost/cyrillic-400.css'
import '@fontsource/jost/cyrillic-500.css'
import '@fontsource/jost/cyrillic-600.css'
import '@fontsource/jost/latin-400.css'
import '@fontsource/jost/latin-500.css'
import '@fontsource/jost/latin-600.css'
import App from './App.vue'
import { router } from './router'
import './styles/global.css'

createApp(App).use(router).mount('#app')
