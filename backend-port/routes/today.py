"""«Сегодня» (запрос 21.09): план дня менеджера + лента активности по датам.
План — агрегатор существующих сущностей (задачи/напоминалки/встречи/согласования/
просрочки поставок), лента — merge временных следов (выполненные задачи, отгрузки,
согласования, комментарии, КП). Ничего не дублируем: клик уводит в сущность."""
from __future__ import annotations

import logging
from datetime import date, datetime, timedelta
from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException

from auth_deps import get_current_user
from db import get_db, q

logger = logging.getLogger("HHB_B2B")

router = APIRouter(tags=["today"])

# varchar-даты ('YYYY-MM-DD...') сравниваем регуляркой+кастом — как в дашборде
_DATE_OK = r"^\d{4}-\d{2}-\d{2}"


@router.get("/api/today/plan")
def today_plan(current_user: dict = Depends(get_current_user)):
    if current_user["role"] not in ("admin", "manager", "sales_head", "employee"):
        raise HTTPException(status_code=403, detail="Forbidden")
    uid = current_user["id"]
    today = date.today().isoformat()
    conn = get_db()
    cur = conn.cursor()

    def rows(sql: str, params: tuple = ()) -> list:
        cur.execute(q(sql), params)
        return cur.fetchall()

    # задачи: просроченные и на сегодня
    tasks = rows(
        f"""SELECT id, title, due_date::text, status FROM tasks
            WHERE assigned_to = %s AND status != 'done' AND deleted_at IS NULL
              AND due_date ~ '{_DATE_OK}'
              AND due_date::date <= current_date
            ORDER BY due_date LIMIT 30""",
        (uid,),
    )
    overdue_tasks = [
        {"id": r[0], "title": r[1], "due": r[2][:10], "overdue": r[2][:10] < today}
        for r in tasks
    ]

    # напоминалки лидов: просроченные и на сегодня (все статусы, кроме отказников)
    reminders = rows(
        """SELECT l.id, l.name, l.next_communication_at, l.status FROM parsed_leads l
           WHERE l.assigned_to = %s
             AND l.next_communication_at IS NOT NULL
             AND l.next_communication_at < now() + interval '1 day'
             AND l.status NOT IN ('отказ')
           ORDER BY l.next_communication_at LIMIT 30""",
        (uid,),
    )
    reminders = [
        {"lead_id": r[0], "name": r[1], "at": r[2].isoformat() if r[2] else None,
         "overdue": r[2] < datetime.now(), "status": r[3]}
        for r in reminders
    ]

    # встречи на сегодня — только свои (ответственный лида, иначе автор)
    meetings = rows(
        """SELECT id, title, start, "end", all_day, kind FROM calendar_events
           WHERE start::date = current_date
             AND COALESCE(
                   (SELECT pl.assigned_to FROM parsed_leads pl WHERE pl.id = calendar_events.lead_id),
                   calendar_events.assigned_to,
                   calendar_events.user_id
                 ) = %s
           ORDER BY start""",
        (uid,),
    )
    meetings = [
        {"id": r[0], "title": r[1], "start": str(r[2])[:16], "end": str(r[3])[:16] if r[3] else None,
         "all_day": r[4], "kind": r[5]}
        for r in meetings
    ]

    # просроченные поставки по моим действующим
    supplier = rows(
        """SELECT id, name, supplier_name, supplier_deadline FROM parsed_leads
           WHERE assigned_to = %s AND status = 'действующий'
             AND active_stage = 'заказ поставщику'
             AND supplier_deadline < current_date
           ORDER BY supplier_deadline LIMIT 20""",
        (uid,),
    )
    supplier = [
        {"lead_id": r[0], "name": r[1], "supplier": r[2], "deadline": str(r[3])}
        for r in supplier
    ]

    # ждут меня: согласования документов + непрочитанные уведомления
    from routes.docflow import _resolve_step_user_ids
    import json as _json

    docs = rows(
        """SELECT d.id, d.title, t.route FROM documents d
           JOIN doc_templates t ON t.id = d.template_id
           WHERE d.status = 'in_review' ORDER BY d.updated_at DESC LIMIT 100""",
    )
    waiting_docs = []
    for r in docs:
        route = r[2] if isinstance(r[2], list) else _json.loads(r[2])
        step_no = rows("SELECT current_step FROM documents WHERE id = %s", (r[0],))[0][0]
        if 0 < step_no <= len(route) and uid in _resolve_step_user_ids(cur, route[step_no - 1]):
            waiting_docs.append({"doc_id": r[0], "title": r[1], "step": route[step_no - 1]["title"]})

    unread = rows(
        """SELECT id, title, kind, link_id FROM notifications
           WHERE user_id = %s AND NOT is_read AND kind != 'docflow'
           ORDER BY created_at DESC LIMIT 15""",
        (uid,),
    )
    unread = [{"id": r[0], "title": r[1], "kind": r[2], "link_id": r[3]} for r in unread]

    conn.close()
    return {
        "date": today,
        "overdue_tasks": overdue_tasks,
        "reminders": reminders,
        "meetings": meetings,
        "supplier_overdue": supplier,
        "waiting_docs": waiting_docs,
        "unread": unread,
    }


@router.get("/api/today/activity")
def today_activity(limit: int = 120, before: str | None = None,
                   current_user: dict = Depends(get_current_user)):
    """Лента активности пользователя по датам: что и когда сделал.
    Источники — временные следы в существующих таблицах."""
    if current_user["role"] not in ("admin", "manager", "sales_head", "employee"):
        raise HTTPException(status_code=403, detail="Forbidden")
    uid = current_user["id"]
    conn = get_db()
    cur = conn.cursor()
    items: List[Dict[str, Any]] = []

    def push(ts, kind, text, ref=None):
        if ts:
            items.append({"ts": str(ts)[:16], "kind": kind, "text": text, "ref": ref})

    cur.execute(q(
        """SELECT completed_at, title, id FROM tasks
           WHERE assigned_to = %s AND status = 'done' AND completed_at IS NOT NULL
             AND deleted_at IS NULL
           ORDER BY completed_at DESC LIMIT 40"""), (uid,))
    for r in cur.fetchall():
        push(r[0], "task_done", f"Выполнена задача: {r[1]}", r[2])

    cur.execute(q(
        """SELECT s.created_at, l.name, s.amount, s.comment, l.id
           FROM lead_shipments s JOIN parsed_leads l ON l.id = s.lead_id
           WHERE s.created_by = %s ORDER BY s.created_at DESC LIMIT 40"""), (uid,))
    for r in cur.fetchall():
        amt = f" · {float(r[2]):,.0f} ₽".replace(",", " ") if r[2] is not None else ""
        push(r[0], "shipment", f"Отгрузка: {r[1]}{amt}" + (f" · {r[3]}" if r[3] else ""), r[4])

    cur.execute(q(
        """SELECT a.decided_at, d.title, a.decision, a.kind, d.id
           FROM document_approvals a JOIN documents d ON d.id = a.document_id
           WHERE a.approver_id = %s AND a.decision IS NOT NULL
           ORDER BY a.decided_at DESC LIMIT 40"""), (uid,))
    for r in cur.fetchall():
        verb = "Подписан документ" if r[3] == "sign" else ("Документ отклонён" if r[2] == "rejected" else "Согласован документ")
        push(r[0], "doc_" + r[2], f"{verb}: {r[1]}", r[4])

    cur.execute(q(
        """SELECT c.created_at, l.name, c.content, l.id
           FROM lead_comments c JOIN parsed_leads l ON l.id = c.lead_id
           WHERE c.author_id = %s ORDER BY c.id DESC LIMIT 40"""), (uid,))
    for r in cur.fetchall():
        note = (r[2] or "")[:60] + ("…" if len(r[2] or "") > 60 else "")
        push(r[0], "lead_comment", f"Комментарий · {r[1]}: «{note}»", r[3])

    cur.execute(q(
        """SELECT created_at, title, id FROM proposals
           WHERE created_by = %s ORDER BY created_at DESC LIMIT 40"""), (uid,))
    for r in cur.fetchall():
        push(r[0], "proposal", f"Создано КП: {r[1] or '#' + str(r[2])}", r[2])

    conn.close()
    items.sort(key=lambda x: x["ts"], reverse=True)
    if before:
        items = [i for i in items if i["ts"] < before]
    return items[:limit]
