import { createRouter, createWebHistory } from 'vue-router'
import { isMockMode } from '../port/mode'
import { demoLogin, fetchMe, hasDemoSession, isSignedIn, session } from '../port/session'
import AccountView from '../views/AccountView.vue'
import AnalysisView from '../views/AnalysisView.vue'
import CalendarView from '../views/CalendarView.vue'
import ChatView from '../views/ChatView.vue'
import DocumentView from '../views/DocumentView.vue'
import HomeView from '../views/HomeView.vue'
import LoginView from '../views/LoginView.vue'
import ProposalsView from '../views/ProposalsView.vue'
import RealizationView from '../views/RealizationView.vue'
import TaskBoardView from '../views/TaskBoardView.vue'
import TasksView from '../views/TasksView.vue'
import ManagerReportView from '../views/ManagerReportView.vue'
import WarehouseView from '../views/WarehouseView.vue'

export const router = createRouter({
  history: createWebHistory(),
  scrollBehavior() {
    return { top: 0 }
  },
  routes: [
    { path: '/login', component: LoginView, meta: { title: 'Вход', public: true } },
    { path: '/', component: HomeView, meta: { title: 'Главная' } },
    { path: '/leads', component: TasksView, meta: { title: 'Лиды' } },
    { path: '/tasks', component: TaskBoardView, meta: { title: 'Задачи' } },
    { path: '/proposals', component: ProposalsView, meta: { title: 'КП и счета' } },
    { path: '/documents/:id', component: DocumentView, meta: { title: 'Документ' } },
    { path: '/realization', component: RealizationView, meta: { title: 'Реализация' } },
    { path: '/warehouse', component: WarehouseView, meta: { title: 'Склад' } },
    { path: '/calendar', component: CalendarView, meta: { title: 'Календарь' } },
    { path: '/chat', component: ChatView, meta: { title: 'Чат' } },
    { path: '/chat/:id', component: ChatView, meta: { title: 'Чат' } },
    { path: '/reports/managers', component: ManagerReportView, meta: { title: 'Отчёт по менеджеру' } },
    { path: '/analysis', component: AnalysisView, meta: { title: 'Анализ' } },
    { path: '/account', component: AccountView, meta: { title: 'Кабинет' } },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

declare module 'vue-router' {
  interface RouteMeta {
    title: string
    public?: boolean
  }
}

router.beforeEach(async (to) => {
  if (to.meta.public) return hasDemoSession() || isSignedIn() ? '/' : true
  if (hasDemoSession()) return true

  // Landing links point straight to the requested screen on the public demo.
  if (!session.token && window.location.hostname === 'crm-draft-ten.vercel.app') {
    demoLogin('')
    return true
  }

  if (isMockMode()) return { path: '/login', query: { next: to.fullPath } }
  if (!session.ready) await fetchMe()
  if (!isSignedIn()) return { path: '/login', query: { next: to.fullPath } }
  return true
})
