"""Соисполнитель и наблюдатель на лиде.

Ответственный по-прежнему parsed_leads.assigned_to. Приглашённый видит
карточку и может читать историю задач. Наблюдатель людей не зовёт.
"""
from __future__ import annotations

from fastapi import HTTPException

from db import get_db, q

ROLES = ("accomplice", "watcher")
ROLE_LABEL = {"accomplice": "соисполнителем", "watcher": "наблюдателем"}
STAFF = ("admin", "manager", "sales_head", "employee", "warehouse")


def normalize_role(role: str) -> str:
    if role not in ROLES:
        raise HTTPException(status_code=400, detail="Роль: соисполнитель или наблюдатель")
    return role


def _owns(cur, lead_id: int, user: dict) -> bool:
    cur.execute(q("SELECT assigned_to FROM parsed_leads WHERE id = %s"), (lead_id,))
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Лид не найден")
    if user.get("role") in ("admin", "sales_head"):
        return True
    if row[0] == user["id"]:
        return True
    cur.execute(
        q("""SELECT role FROM lead_participants
             WHERE lead_id = %s AND user_id = %s AND role = 'accomplice'"""),
        (lead_id, user["id"]),
    )
    return cur.fetchone() is not None


def _visible(cur, lead_id: int, user: dict) -> None:
    cur.execute(q("SELECT assigned_to FROM parsed_leads WHERE id = %s"), (lead_id,))
    row = cur.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Лид не найден")
    if user.get("role") in ("admin", "sales_head"):
        return
    if row[0] == user["id"]:
        return
    cur.execute(
        q("SELECT 1 FROM lead_participants WHERE lead_id = %s AND user_id = %s"),
        (lead_id, user["id"]),
    )
    if not cur.fetchone():
        raise HTTPException(status_code=404, detail="Лид не найден")


def list_people(lead_id: int, user: dict) -> list[dict]:
    conn = get_db()
    try:
        cur = conn.cursor()
        _visible(cur, lead_id, user)
        cur.execute(
            q("""SELECT p.user_id, p.role, u.name
                 FROM lead_participants p
                 JOIN users u ON u.id = p.user_id
                 WHERE p.lead_id = %s
                 ORDER BY p.role, u.name"""),
            (lead_id,),
        )
        return [{"user_id": row[0], "role": row[1], "name": row[2]} for row in cur.fetchall()]
    finally:
        conn.close()


def add_person(lead_id: int, user_id: int, role: str, user: dict) -> dict:
    role = normalize_role(role)
    conn = get_db()
    try:
        cur = conn.cursor()
        if not _owns(cur, lead_id, user):
            raise HTTPException(status_code=403, detail="Приглашать может ответственный")
        cur.execute(q("SELECT name, role FROM users WHERE id = %s"), (user_id,))
        person = cur.fetchone()
        if not person or person[1] not in STAFF:
            raise HTTPException(status_code=404, detail="Сотрудник не найден")
        cur.execute(
            q("""INSERT INTO lead_participants (lead_id, user_id, role)
                 VALUES (%s, %s, %s)
                 ON CONFLICT DO NOTHING"""),
            (lead_id, user_id, role),
        )
        cur.execute(q("SELECT name FROM parsed_leads WHERE id = %s"), (lead_id,))
        lead_name = cur.fetchone()[0]
        conn.commit()
    finally:
        conn.close()
    if user_id != user["id"]:
        try:
            from services.notification_service import notify_users

            notify_users(
                [user_id],
                kind="lead_change",
                title=f"Вас пригласили {ROLE_LABEL[role]} к лиду «{lead_name}»",
                link_id=lead_id,
                target="lead",
            )
        except Exception:
            pass
    return {"user_id": user_id, "role": role, "name": person[0]}


def remove_person(lead_id: int, user_id: int, role: str, user: dict) -> dict:
    role = normalize_role(role)
    conn = get_db()
    try:
        cur = conn.cursor()
        if not _owns(cur, lead_id, user):
            raise HTTPException(status_code=403, detail="Убирать людей может ответственный")
        cur.execute(
            q("""DELETE FROM lead_participants
                 WHERE lead_id = %s AND user_id = %s AND role = %s"""),
            (lead_id, user_id, role),
        )
        conn.commit()
    finally:
        conn.close()
    return {"status": "removed", "user_id": user_id, "role": role}
