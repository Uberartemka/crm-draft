# Публичные КП и счёт: токен, страница, PDF и «Принять»

Источник: репозиторий `Uberartemka/crmks` (только чтение), ветка по умолчанию на момент разбора. Черновик повторяет контракт ссылок: в живом режиме «Открыть» ведёт на `/kp/{id}?doc=&t=`, в демо открывает свой бланк.

## 1. Как появляется токен

Миграция `backend/migrations/088_proposal_public_token.sql` (строки 1–15).

- Это не HMAC и не JWT. Секрет приложения не используется.
- PostgreSQL `gen_random_uuid()` (случайный UUID), дефисы выкидываются: 32 шестнадцатеричных символа.
- Колонка `proposals.public_token TEXT NOT NULL`, уникальный индекс `proposals_public_token_uq`.
- Для старых строк токен заполняется тем же выражением. У новых строк он стоит в `DEFAULT`.
- Срока жизни и отзыва нет. Пока значение в колонке не сменят вручную, ссылка действует.

Чтение и сравнение: `backend/services/public_links.py`.

- `proposal_token` (строки 15–18) делает `SELECT public_token FROM proposals WHERE id = %s`.
- `token_matches` (строки 21–25): пустой `t` сразу ложь; иначе `hmac.compare_digest` со строкой из базы. Разная длина в этом Python даёт ложь, не 500.

## 2. Как рисуется страница и PDF

`GET /kp/{proposal_id}` — `render_proposal_public` в `backend/routes/proposals.py` (строки 302–325). Авторизации сотрудника нет. Неверный или пустой `?t=` — 404 «КП не найдено.». Дальше `load_proposal_for_invoice` и `render_documents`.

`render_documents` в `backend/services/invoice_service.py` (строки 302–321) берёт один шаблон `backend/templates/invoice_csbrg.html` (`_TEMPLATE`, строка 23). `doc=kp` и `doc=invoice` — тот же HTML, другие заголовок, номер и нижний блок. `doc=both` склеивает два бланка. Без `share_url` на КП ставится кнопка «Принять КП»; бланк сотрудника передаёт `share_url` и кнопку не получает (строки 309–320, 505).

HTML на каждый запрос собирается заново, отдельного кэша страницы нет.

PDF не WeasyPrint. `backend/services/pdf_service.py`:

- `POST /api/proposals/{id}/pdf/generate` — только сотрудник (`proposals.py` 328–354), задача очереди `generate_pdf`.
- Playwright открывает тот же URL `/kp/{id}?doc=&t=` и вызывает `page.pdf` (строки 151–172).
- Файл `/tmp/kp_{id}.pdf`, путь в Redis `pdf:{id}` на `PDF_TTL_SECONDS` (по умолчанию 3600, строки 12–13, 88–91).
- `GET /api/proposals/{id}/pdf/status` — сотрудник.
- `GET /api/proposals/{id}/pdf/download?t=` — по токену, без сессии (строки 399–414). Старый `GET /api/proposals/{id}/pdf` PDF больше не генерирует.

Кнопка «Печать / сохранить в PDF» на бланке вызывает `window.print()` (`invoice_csbrg.html`).

## 3. Проверка доступа

- Публичные маршруты зовут `token_matches` / `_require_public_token` (`proposals.py` 253–260, 310–312, 404, 1015, 1033, 745–746).
- Плохой и отсутствующий токен — один ответ: HTTP 404 «КП не найдено.». Так перебор id не отличается от «нет документа».
- Отдельного rate limit на `GET /kp/{id}` и `POST /api/kp/{id}/accept` в этих обработчиках и в `location /kp/` nginx нет.
- Сессия сотрудника этот токен не заменяет. Свой бланк сотрудника — `GET /api/proposals/{id}/document` (`proposals.py` 1103–1116), роль `admin` / `manager` / `sales_head`, без `?t=`.
- «Принять» и скачивание PDF повторяют тот же `?t=`. «Отправить ссылку» — другой запрос: `POST /api/proposals/{id}/share` с bearer сотрудника (`proposals.py` 1058–1074), токен клиента в этот POST не входит.

## 4. Ссылки

Абсолютный адрес собирает `proposal_client_url` (`public_links.py` 43–48):

`{origin}/kp/{id}?doc=kp&t={token}` или `doc=invoice`.

Примеры с выдуманными значениями:

- `https://crm.example.ru/kp/1042?doc=kp&t=0123456789abcdef0123456789abcdef`
- `https://crm.example.ru/kp/1042?doc=invoice&t=0123456789abcdef0123456789abcdef`
- `https://crm.example.ru/api/proposals/1042/pdf/download?t=0123456789abcdef0123456789abcdef`
- `https://crm.example.ru/api/kp/1042/accept?t=0123456789abcdef0123456789abcdef`

Коротких ссылок нет. На бланке сотрудника кнопка «Отправить ссылку» (`invoice_service.py` 216–269) сначала пишет факт отправки, потом копирует URL в буфер. На черновике те же адреса собирает `src/utils/proposalLinks.ts` (`proposalClientUrl`). Живой режим открывает их через прокси `/kp`. Демо открывает бланк внутри приложения и route `/documents/:id`.

## 5. Прокси

`deploy/nginx-crmks.conf`: `location /kp/` на `127.0.0.1:8000` (строки 30–35 и 97–103), `proxy_read_timeout 120s` на HTTPS. `/api/` туда же (строки 22–28 и 85–94). Статика SPA в `/kp/` не попадает.

В черновике `vercel.json` переписывает `/kp/(.*)` и `/api/(.*)` на `https://crmdot.ru`. Поэтому свой маршрут бланка — `/documents/:id`, не `/kp/...`.

## 6. Кнопка «Принять» у клиента

Кнопка рисуется только на публичном КП: `_accept_button` (`invoice_service.py` 272–298), подстановка в `render_documents` / `render_invoice_html` когда `offer_accept` и документ — КП (строки 309–320, 505). На счёте и на бланке сотрудника её нет. Повторный клик глушится атрибутом `data-done` до ответа.

Запрос: `POST /api/kp/{id}/accept?t=` без тела. Токен читается из адреса страницы в момент клика и в HTML не вшивается.

Сервер: `accept_proposal_public` (`proposals.py` 743–787) снова проверяет токен, затем `accept_client_proposal` (`backend/services/kp_accept.py` 107–179).

- Нет строки proposals — 404.
- Статус становится `accepted`, `accepted_at` заполняется один раз, `updated_at` обновляется.
- Повтор: если в `notifications` уже есть `kind = kp_accepted` и тело содержит `предложение №{id}.`, вторая пара уведомлений не пишется (`_already_told`, строки 95–104, 147–157). Статус второй раз не дёргается условием `status IS DISTINCT FROM 'accepted'`.
- Отдельного «истекло» у токена нет, просрочка ссылки accept не отклоняет.
- Стадия лида (`parsed_leads`) не меняется. Меняется только proposals.

Кому писать: `recipient_ids` (строки 42–73). Сначала `parsed_leads.assigned_to` (ответственный за лид). Затем те, кто жал «Отправить ссылку» (`proposal_link_sends`, `kind = kp`). Если таких нет — `proposals.created_by`. Повторы выкидываются.

Текст (`notice_copy`, строки 32–39):

- заголовок: `КП принял. {имя}` (до 300 символов);
- тело: `Клиент «{имя}» принял коммерческое предложение №{id}. Лид №{lead}.` (до 500).

Имя: `client_notice_name` (строки 16–29). Обезличенное КП — «Клиент». Иначе официальное имя покупателя, иначе рабочее, иначе ручное, иначе «клиент».

Запись: `INSERT INTO notifications (user_id, kind, title, body, link_id)` с `kind = kp_accepted` и `link_id = lead_id` (строки 161–168).

Доставка: если кто-то уведомлён, `publish_event` (`notification_service.py` 15–23) публикует в Redis канал `events_bus` кадр `kind: task_notify` с `user_ids`, заголовком и текстом (`proposals.py` 763–775). Это живой пуш колокольчика, не письмо и не Telegram. Отдельной почты и Telegram в этом сценарии нет. Если статус реально сменился, ещё `events_bus.publish` с `kind: proposals`, `action: accepted` (строки 780–785).

Клиент после успеха видит на кнопке «КП принято». Ошибка сети возвращает «Не удалось. Ещё раз» и снимает `data-done`.

В черновике демо-кнопка «Принять» ставит статус `accepted` и кладёт в колокольчик строку `КП KP-… принято клиентом …` ответственному за лид. Живой режим шлёт `POST /api/kp/{id}/accept?t=` через прокси `/api`.
