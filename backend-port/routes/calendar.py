from __future__ import annotations

from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from db import get_db, q, _use_pg
from auth_deps import get_current_user, get_staff_user
from schemas.calendar import CalendarEventIn
from services.calendar_access import plan_where
from utils.db_utils import get_last_id

router = APIRouter()


def _assigned_of(cur, event_row):
    """assigned_to события; для lead-событий резолвим от ответственного лида."""
    lead_id = event_row[12]
    if lead_id:
        cur.execute(q("SELECT assigned_to FROM parsed_leads WHERE id = %s"), (lead_id,))
        lrow = cur.fetchone()
        if lrow and lrow[0]:
            return lrow[0]
    return event_row[13]


def _has_participants(cursor) -> bool:
    cursor.execute(q("SELECT to_regclass('public.lead_participants')"))
    return bool(cursor.fetchone()[0])


def _has_cancelled(cursor) -> bool:
    cursor.execute(
        q("""SELECT 1 FROM information_schema.columns
             WHERE table_schema = 'public' AND table_name = 'calendar_events'
               AND column_name = 'cancelled'""")
    )
    return bool(cursor.fetchone())


def _visible_clause(cursor, user: dict) -> tuple[str, list]:
    return plan_where(user, _has_participants(cursor))


def _require_visible(conn, cursor, event_id: int, user: dict) -> None:
    clause, params = _visible_clause(cursor, user)
    cursor.execute(
        q(f"SELECT 1 FROM calendar_events ce WHERE ce.id = %s AND {clause}"),
        (event_id, *params),
    )
    if not cursor.fetchone():
        conn.close()
        raise HTTPException(status_code=404, detail="Событие не найдено")


@router.get("/api/events")
def list_events(
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    _user: dict = Depends(get_staff_user),
):
    from routes.index import _avatar_url

    conn = get_db()
    cursor = conn.cursor()
    clause, extra = _visible_clause(cursor, _user)
    cancelled_sql = "ce.cancelled" if _has_cancelled(cursor) else "false"
    cursor.execute(
        q(f"""
        SELECT ce.id, ce.title, ce.description, ce.kind, ce.start, ce."end", ce.all_day, ce.location, ce.client_id, ce.color, ce.created_at, ce.updated_at, ce.lead_id, ce.assigned_to, u.name, u.avatar_file_id, ce.done, ce.user_id, {cancelled_sql}
        FROM calendar_events ce
        LEFT JOIN users u ON u.id = COALESCE(ce.assigned_to, ce.user_id)
        WHERE (%s IS NULL OR ce.start >= %s) AND (%s IS NULL OR ce.start <= %s)
          AND {clause}
        ORDER BY ce.start
    """),
        (from_date, from_date, to_date, to_date, *extra),
    )
    rows = cursor.fetchall()
    out = []
    for r in rows:
        assigned = _assigned_of(cursor, r)
        out.append(
            {
                "id": r[0],
                "title": r[1],
                "description": r[2],
                "kind": r[3],
                "start": r[4],
                "end": r[5],
                "all_day": r[6],
                "location": r[7],
                "client_id": r[8],
                "color": r[9],
                "created_at": r[10],
                "updated_at": r[11],
                "lead_id": r[12],
                "assigned_to": assigned,
                "done": bool(r[16]),
                "user_id": r[17],
                "cancelled": bool(r[18]) if len(r) > 18 else False,
                "assigned_name": r[14],
                "avatar_url": _avatar_url(r[15]),
            }
        )
    conn.close()
    return out


@router.post("/api/events")
def create_event(data: CalendarEventIn, current_user: dict = Depends(get_current_user)):
    conn = get_db()
    cursor = conn.cursor()
    now = datetime.now().isoformat()
    # ответственный: для события с лидом — всегда ответственный за лид;
    # иначе выбранный в модалке, а без выбора — создатель
    assigned = data.assigned_to or current_user["id"]
    if data.lead_id:
        cursor.execute(q("SELECT assigned_to FROM parsed_leads WHERE id = %s"), (data.lead_id,))
        lrow = cursor.fetchone()
        if lrow and lrow[0]:
            assigned = lrow[0]
    cancelled_col = ", cancelled" if _has_cancelled(cursor) else ""
    cancelled_val = ", %s" if cancelled_col else ""
    cancelled_arg = (bool(data.cancelled),) if cancelled_col else ()
    cursor.execute(
        q(f"""
        INSERT INTO calendar_events (user_id, created_by, assigned_to, title, description, kind, start, "end", all_day, location, client_id, color, lead_id, done, done_at, created_at, updated_at{cancelled_col})
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s{cancelled_val}) RETURNING id
    """),
        (
            current_user["id"],
            current_user["id"],
            assigned,
            data.title,
            data.description,
            data.kind,
            data.start.isoformat(),
            data.end.isoformat() if data.end else None,
            data.all_day,
            data.location,
            data.client_id,
            data.color,
            data.lead_id,
            data.done,
            now if data.done else None,
            now,
            now,
            *cancelled_arg,
        ),
    )
    event_id = get_last_id(cursor)
    conn.commit()
    conn.close()
    return {"id": event_id, **data.dict(), "created_at": now, "updated_at": now}


@router.patch("/api/events/{event_id}")
def update_event(event_id: int, data: CalendarEventIn, _user: dict = Depends(get_staff_user)):
    conn = get_db()
    cursor = conn.cursor()
    now = datetime.now().isoformat()
    _require_visible(conn, cursor, event_id, _user)
    # у lead-события ответственный всегда от лида; иначе — что выбрали
    assigned = data.assigned_to
    cursor.execute(q("SELECT lead_id FROM calendar_events WHERE id = %s"), (event_id,))
    erow = cursor.fetchone()
    if erow and erow[0]:
        cursor.execute(q("SELECT assigned_to FROM parsed_leads WHERE id = %s"), (erow[0],))
        lrow = cursor.fetchone()
        assigned = lrow[0] if lrow and lrow[0] else assigned
    cancelled_sql = ", cancelled=%s" if _has_cancelled(cursor) else ""
    cancelled_arg = (bool(data.cancelled),) if cancelled_sql else ()
    cursor.execute(
        q(f"""
        UPDATE calendar_events SET title=%s, description=%s, kind=%s, start=%s, "end"=%s,
        all_day=%s, location=%s, client_id=%s, color=%s, assigned_to=%s, lead_id=COALESCE(%s, lead_id),
        done=%s, done_at=%s, updated_at=%s{cancelled_sql} WHERE id=%s
    """),
        (
            data.title,
            data.description,
            data.kind,
            data.start.isoformat(),
            data.end.isoformat() if data.end else None,
            data.all_day,
            data.location,
            data.client_id,
            data.color,
            assigned,
            data.lead_id,
            data.done,
            now if data.done else None,
            now,
            *cancelled_arg,
            event_id,
        ),
    )
    conn.commit()
    conn.close()
    return {"id": event_id, **data.dict(), "updated_at": now}


@router.delete("/api/events/{event_id}")
def delete_event(event_id: int, _user: dict = Depends(get_staff_user)):
    conn = get_db()
    cursor = conn.cursor()
    _require_visible(conn, cursor, event_id, _user)
    cursor.execute(q("DELETE FROM calendar_events WHERE id = %s"), (event_id,))
    conn.commit()
    conn.close()
    return {"status": "deleted"}
