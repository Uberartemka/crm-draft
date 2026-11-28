# backend-port

Справочная копия модулей из `Uberartemka/crmks` ветка `main`. Не деплоится. Секретов нет.

Снято через GitHub API (read-only). Исходник не менялся.

| Файл здесь | Путь в crmks |
| --- | --- |
| routes/leads.py | backend/routes/leads.py |
| routes/tasks.py | backend/routes/tasks.py |
| routes/calls.py | backend/routes/calls.py |
| routes/notifications.py | backend/routes/notifications.py |
| routes/calendar.py | backend/routes/calendar.py |
| routes/today.py | backend/routes/today.py |
| services/lead_funnel.py | backend/services/lead_funnel.py |
| services/lead_query.py | backend/services/lead_query.py |
| services/lead_people.py | backend/services/lead_people.py |
| services/lead_columns.py | backend/services/lead_columns.py |
| schemas/leads.py | backend/schemas/leads.py |
| schemas/tasks.py | backend/schemas/tasks.py |
| routes/proposals.py | backend/routes/proposals.py |
| schemas/proposals.py | backend/schemas/proposals.py |
| templates/invoice_csbrg.html | backend/templates/invoice_csbrg.html |
| services/kp_pricing.py | backend/services/kp_pricing.py |
| routes/manager_orders.py | backend/routes/manager_orders.py |

Не скопированы в этот проход (большие или соседние модули, пути в том же репозитории): `backend/routes/lead_columns.py`, `clients.py`, `manager_home.py`, `daily_plan.py`, `task_details.py`, `tasks_notes.py`, `kpi_plans.py`, `plan_setup.py`, `dashboard.py`; сервисы `call_records.py`, `call_quality.py`, `manager_home_service.py`, `daily_plan_service.py`, `tasks_service.py`, `task_details_service.py`, `kpi_plans_service.py`, `plan_setup.py`, `notification_service.py`, `calendar_access.py`; схемы `auth.py`, `calendar.py`; миграции `backend/migrations/0xx_*lead*`, `*task*`, `*notif*`, `*calendar*`, `*plan*`.

Префиксы nginx (`deploy/nginx-crmks.conf`): `/api/` и `/kp/` на uvicorn. WebSocket `/ws/events` описан в `backend/routes/events_ws.py` и в dev-прокси Vite (`/ws`), в этом nginx-файле отдельного `location /ws/` нет.
