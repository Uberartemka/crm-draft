import { createRouter, createWebHistory } from 'vue-router'
import AccountView from '../views/AccountView.vue'
import AnalysisView from '../views/AnalysisView.vue'
import CalendarView from '../views/CalendarView.vue'
import HomeView from '../views/HomeView.vue'
import TaskBoardView from '../views/TaskBoardView.vue'
import TasksView from '../views/TasksView.vue'

export const router = createRouter({
  history: createWebHistory(),
  scrollBehavior() {
    return { top: 0 }
  },
  routes: [
    { path: '/', component: HomeView, meta: { title: 'Главная' } },
    { path: '/leads', component: TasksView, meta: { title: 'Лиды' } },
    { path: '/tasks', component: TaskBoardView, meta: { title: 'Задачи' } },
    { path: '/calendar', component: CalendarView, meta: { title: 'Календарь' } },
    { path: '/analysis', component: AnalysisView, meta: { title: 'Анализ' } },
    { path: '/account', component: AccountView, meta: { title: 'Кабинет' } },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

declare module 'vue-router' {
  interface RouteMeta {
    title: string
  }
}
