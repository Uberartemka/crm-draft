import { createRouter, createWebHistory } from 'vue-router'
import CallsView from '../views/CallsView.vue'
import ChatView from '../views/ChatView.vue'
import DashboardView from '../views/DashboardView.vue'
import FunnelView from '../views/FunnelView.vue'
import LeadsView from '../views/LeadsView.vue'
import OrdersView from '../views/OrdersView.vue'
import TasksView from '../views/TasksView.vue'
import WarehouseView from '../views/WarehouseView.vue'

export const router = createRouter({
  history: createWebHistory(),
  scrollBehavior() {
    return { top: 0 }
  },
  routes: [
    { path: '/', redirect: '/dashboard' },
    { path: '/dashboard', component: DashboardView, meta: { title: 'Дашборд' } },
    { path: '/funnel', component: FunnelView, meta: { title: 'Воронка' } },
    { path: '/leads', component: LeadsView, meta: { title: 'Лиды' } },
    { path: '/calls', component: CallsView, meta: { title: 'Анализ звонков' } },
    { path: '/orders', component: OrdersView, meta: { title: 'Заказы' } },
    { path: '/warehouse', component: WarehouseView, meta: { title: 'Склад' } },
    { path: '/tasks', component: TasksView, meta: { title: 'Задачи' } },
    { path: '/chat', component: ChatView, meta: { title: 'Чат' } },
    { path: '/:pathMatch(.*)*', redirect: '/dashboard' },
  ],
})

declare module 'vue-router' {
  interface RouteMeta {
    title: string
  }
}
