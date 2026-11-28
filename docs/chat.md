# Командный чат

Новый чат черновика. Старый vue-advanced-chat не используется. Имена учебные: Андрей Соколов (текущий пользователь), Дмитрий Лебедев, Сергей Никитин, Ольга Морозова.

## Где лежит

- Страницы `/chat` и `/chat/:id`: `src/views/ChatView.vue`
- Лента, список, композер, поиск, пересылка, группа: `src/components/chat/ChatPane.vue`
- Данные демо: `src/data/chatStore.ts`, ключ `localStorage` `ks-chat-demo-v1`
- Порт: `src/port/chat.ts`
- Аватар: `src/data/avatar.ts`, ключ `ks-avatar-demo`, кроп в `/account`
- Ящик лида: кнопка «Чат» в `LeadCard.vue`, панель около 440px
- Эскиз сервера: `backend-port/chat.py`

## Демо

Каналы «Общий», «Продажи», «Склад/Реализация», личные диалоги, чат лида `L-2401` и группа «Снабжение учебное». После своего сообщения коллега печатает и отвечает. Переключатель «обрыв сети» оставляет сообщение с кнопкой «Повторить». Картинки до 1,5 МБ кладутся data URL в то же хранилище. Лимит сообщения 4000 символов, файла 200 МБ, группы 100 человек.

Упоминания и новые сообщения, если чат не открыт и не в муте, попадают в колокольчик. Упоминание проходит и при муте.

## Живой режим

Если нет демо-сессии, клиент пробует `GET /api/chat/conversations`, `GET/POST /api/chat/conversations/{id}/messages`, `GET /api/chat/leads/{leadId}/messages` и WebSocket `/ws/chat`. Ошибка оставляет локальный черновик.

## Модель

- conversations: id, kind (channel, dm, lead, group), title, lead_id, members, roles (owner, admin, member), pinned, archived, muted, avatar, last_read
- messages: id, conversation_id, author_id, text, created_at, edited_at, deleted, reply_to, reactions, files, pinned, delivery, forwarded_from, lead_id, proposal_id
- files: id, name, mime, size, storage ref

Лид-чат виден тем, у кого есть доступ к лиду; в демо старший видит все. Новый участник группы видит всю историю. Чат не пишется в ленту активности. Удаление мягкое: остаётся «Сообщение удалено».
