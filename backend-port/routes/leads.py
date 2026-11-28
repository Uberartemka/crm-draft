from __future__ import annotations

import logging
from datetime import datetime
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from db import get_db, q
from auth_deps import get_current_user, get_staff_user
from schemas.leads import LeadAssign, LeadStatusUpdate, PatchLeadRequest
from services.file_links import signed
from services.lead_funnel import apply_new_funnel
from services.lead_query import inn_key, kpp_same_party, names_collide

logger = logging.getLogger("HHB_B2B")

router = APIRouter(tags=["leads"])

# ===== ДЕЙСТВУЮЩАЯ БАЗА (миграция 036) =====
# Канбан действующих — циклический процесс (не воронка): клиент после
# отгрузки возвращается в начало и бегает по стадиям снова. Заказные
# стадии обновляют last_order_at — от него работает автоправило
# «месяц без заказов → Взаимодействие» (см. list_leads).
# Сами стадии — колонки доски в lead_board_columns (миграция 087).
ORDER_STAGES = ("заказ поставщику", "ожидает отгрузки")
DELIVERY_METHODS = ("", "самовывоз", "доставка")


def _stored_debts(cursor, lead_ids: list[int]) -> dict[int, float]:
    if not lead_ids:
        return {}
    cursor.execute(
        """SELECT
             EXISTS (
               SELECT 1 FROM information_schema.columns
               WHERE table_name = 'parsed_leads' AND column_name = 'onec_partner_guid'
             ),
             EXISTS (
               SELECT 1 FROM information_schema.tables
               WHERE table_name = 'onec_debt_seen'
             )"""
    )
    has_guid, has_debt = cursor.fetchone()
    if not (has_guid and has_debt):
        return {}
    cursor.execute(
        q(
            """SELECT l.id, COALESCE(d.debt, 0)
               FROM parsed_leads l
               LEFT JOIN onec_debt_seen d
                 ON d.partner_guid = l.onec_partner_guid::text
                AND d.contract_guid = ''
               WHERE l.id IN %s"""
        ),
        (tuple(lead_ids),),
    )
    return {int(r[0]): float(r[1] or 0) for r in cursor.fetchall()}

# Граница «нового». Дата внесения — parsed_leads.created_at (varchar,
# isoformat при создании и при импорте; в карточке это «создан»).
# Остальные даты — договор, следующий контакт, заказ, дедлайн поставщика,
# связь с 1С, выдача со склада. Счётчик отгрузок — parsed_leads.shipments
# (n на кнопке), не число строк lead_shipments и не lead_shipments_1c.
# Статус «действующий» уже есть в базе. Мария — пользователь id 17.
MARIA_USER_ID = 17
ACTIVE_CLIENT_STATUS = "действующий"
REASON_SHIPMENTS = "было уже три отгрузки"
REASON_MONTHS = "прошло три месяца"


def _aged_sql(alias: str = "") -> str:
    col = f"{alias}.created_at" if alias else "created_at"
    return (
        f"({col} ~ '^[0-9]{{4}}-[0-9]{{2}}-[0-9]{{2}}' "
        f"AND left({col}, 10)::date + interval '3 months' <= CURRENT_DATE)"
    )


def _due_sql(alias: str = "") -> str:
    """Порог автовыпуска. graduation_hold — ручной возврат в новые:
    список не забирает лид обратно ни по трём отгрузкам, ни по возрасту."""
    prefix = f"{alias}." if alias else ""
    return (
        f"{prefix}status IS DISTINCT FROM '{ACTIVE_CLIENT_STATUS}' "
        f"AND NOT COALESCE({prefix}graduation_hold, false) AND ("
        f"COALESCE({prefix}shipments, 0) >= 3 OR COALESCE({_aged_sql(alias)}, false))"
    )


def _graduation_reasons(by_shipments: bool, by_age: bool) -> list[str]:
    reasons: list[str] = []
    if by_shipments:
        reasons.append(REASON_SHIPMENTS)
    if by_age:
        reasons.append(REASON_MONTHS)
    return reasons


def _graduation_title(name: str, reasons: list[str]) -> str:
    who = (name or "Лид").strip() or "Лид"
    return f"Лид {who} перемещён в действующие клиенты, так как {' и '.join(reasons)}"


def _active_recipient_ids(cursor, assigned_to: int | None) -> list[int]:
    """Админы, Мария и ответственный. UNION не повторяет одного человека."""
    cursor.execute(
        q(
            """SELECT id FROM users WHERE role = 'admin'
               UNION
               SELECT id FROM users WHERE id = %s
               UNION
               SELECT id FROM users WHERE id = %s"""
        ),
        (MARIA_USER_ID, assigned_to),
    )
    seen: list[int] = []
    for (uid,) in cursor.fetchall():
        if uid and uid not in seen:
            seen.append(uid)
    return seen


def _notify_graduated(lead_id: int, name: str, reasons: list[str], user_ids: list[int]) -> None:
    if not reasons or not user_ids:
        return
    try:
        from services.notification_service import notify_users

        notify_users(
            user_ids,
            kind="lead_change",
            title=_graduation_title(name, reasons),
            body="",
            link_id=lead_id,
            target="lead",
        )
    except Exception:
        logger.exception("graduation notice failed for lead %s", lead_id)


def _move_due_leads(conn, only_id: int | None = None, stamp_order: bool = False) -> None:
    """Один раз переводит порог в «действующий» и пишет в колокольчик.
    Уже действующий в WHERE не попадает: ни повторного перевода, ни пуша."""
    cursor = conn.cursor()
    order_sql = ", last_order_at = now()" if stamp_order else ""
    id_sql = " AND l.id = %s" if only_id is not None else ""
    params: list[object] = [ACTIVE_CLIENT_STATUS, datetime.now().isoformat()]
    if only_id is not None:
        params.append(only_id)
    cursor.execute(
        q(
            f"""UPDATE parsed_leads AS l
                SET status = %s,
                    active_stage = COALESCE(l.active_stage, 'база'),
                    updated_at = %s{order_sql}
                WHERE {_due_sql('l')}{id_sql}
                RETURNING l.id, l.name, l.assigned_to,
                          (COALESCE(l.shipments, 0) >= 3),
                          COALESCE({_aged_sql('l')}, false)"""
        ),
        tuple(params),
    )
    notices = []
    for lead_id, name, assigned_to, by_shipments, by_age in cursor.fetchall():
        reasons = _graduation_reasons(bool(by_shipments), bool(by_age))
        notices.append((lead_id, name, reasons, _active_recipient_ids(cursor, assigned_to)))
    conn.commit()
    for lead_id, name, reasons, recipients in notices:
        _notify_graduated(lead_id, name, reasons, recipients)


class LeadCreate(BaseModel):
    name: Optional[str] = None
    category: Optional[str] = None
    city: Optional[str] = None
    contacts: Optional[str] = None
    need_description: Optional[str] = None
    query: Optional[str] = None
    region: Optional[str] = None
    status: Optional[str] = None
    assigned_to: Optional[int] = None
    inn: Optional[str] = None
    force: bool = False  # «всё равно создать» после 409 по имени. ИНН не обходится.


@router.get("/api/leads")
def list_leads(
    query: Optional[str] = None,
    region: Optional[str] = None,
    status: Optional[str] = None,
    assigned_to: Optional[int] = None,
    current_user: dict = Depends(get_staff_user),
):
    conn = get_db()
    cursor = conn.cursor()

    # автоправило простоя (миграция 036): действующий в «Базе накопленной»,
    # у которого последний заказ старше 30 дней, уезжает во «Взаимодействие».
    # last_order_at ставят заказные стадии и выпуск из воронки; для legacy
    # без даты fallback — updated_at (TEXT с isoformat).
    try:
        # сначала нормализуем NULL-стадию (лид стал «действующим» не через
        # кнопку отгрузки — PATCH статуса, ручная правка)
        cursor.execute(
            q(
                """UPDATE parsed_leads SET active_stage = 'база'
                   WHERE status = 'действующий' AND active_stage IS NULL"""
            ),
        )
        cursor.execute(
            q(
                """UPDATE parsed_leads
                   SET active_stage = 'взаимодействие', updated_at = %s
                   WHERE status = 'действующий'
                     AND active_stage = 'база'
                     AND COALESCE(last_order_at, updated_at::timestamptz)
                         < now() - interval '30 days'"""
            ),
            (datetime.now().isoformat(),),
        )
        conn.commit()
    except Exception:
        # правило не должно ронять список (например, колонок ещё нет до
        # применения миграции) — откатываем и читаем как есть
        conn.rollback()

    # Три календарных месяца с created_at, и счётчик, который уже стал 3
    # без кнопки отгрузки. Сама третья отгрузка переводит в том же запросе
    # (add_shipment), не отложенной задачей. Уже действующие не трогаем.
    # Ручной возврат ставит graduation_hold: ни этот проход, ни тихий
    # проход миграции 077 не забирают лид обратно.
    # Исторический проход без пушей делает миграция 077 до старта API.
    try:
        _move_due_leads(conn)
    except Exception:
        logger.exception("[leads] переход в действующие не выполнен")
        conn.rollback()

    sql = q(
        """
        SELECT l.id, l.name, l.category, l.city, l.contacts, l.need_description,
               l.query, l.region, l.status, l.assigned_to, u.name, l.call_count, l.created_at,
               l.is_contract, l.contract_signed, l.contract_requisites,
               l.holding, l.reject_reason, l.contract_signed_at, l.shipments,
               l.next_communication_at,
               l.active_stage, l.supplier_name, l.supplier_deadline,
               l.delivery_method, l.transport_company, l.last_order_at,
               l.dev_focus, l.inn, l.picked_up_at, pu.name,
               l.map_name, l.map_city, l.map_address, l.map_phone, l.map_rubric,
               l.map_found, l.map_lookup_at,
               l.dadata_okved, l.dadata_okved_name, l.dadata_city,
               l.dadata_status, l.dadata_lookup_at,
               l.next_communication_kind,
               l.legal_name, l.kpp
        FROM parsed_leads l
        LEFT JOIN users u ON u.id = l.assigned_to
        LEFT JOIN users pu ON pu.id = l.picked_up_by
        WHERE 1=1
        """
    )
    params: list[object] = []

    # Всю базу видят все роли. «Мои» на доске — фильтр по ответственному.
    from services.lead_query import lead_sql

    search_clause, search_params = lead_sql(query or "")

    if search_clause:
        sql += q(search_clause)
        params.extend(search_params)

    if region:
        sql += q(" AND l.region = %s")
        params.append(region)

    if status:
        sql += q(" AND l.status = %s")
        params.append(status)

    if assigned_to is not None:
        sql += q(" AND l.assigned_to = %s")
        params.append(assigned_to)

    # id DESC как tie-breaker: у импортённой базы created_at одинаковый до
    # микросекунд, и без тай-брейка порядок «ничьих» менялся после любого
    # PATCH — карточки «падали вниз» (репорт 25.09)
    sql += q(" ORDER BY l.created_at DESC, l.id DESC")

    cursor.execute(sql, tuple(params))
    rows = cursor.fetchall()
    supply = _supply_by_lead(cursor, [r[0] for r in rows])
    debts = _stored_debts(cursor, [r[0] for r in rows])
    conn.close()

    return [
        {
            "id": r[0],
            "name": r[1],
            "category": r[2],
            "city": r[3],
            "contacts": r[4],
            "need_description": r[5],
            "query": r[6],
            "region": r[7],
            "status": r[8],
            "assigned_to": r[9],
            "assigned_name": r[10],
            "call_count": r[11] or 0,
            "created_at": r[12],
            "is_contract": bool(r[13]),
            "contract_signed": bool(r[14]),
            "contract_requisites": r[15] or "",
            "holding": r[16] or "",
            "reject_reason": r[17] or "",
            "contract_signed_at": str(r[18]) if r[18] else None,
            "shipments": r[19] or 0,
            "next_communication_at": r[20].isoformat() if r[20] else None,
            # действующая база (миграция 036)
            "active_stage": r[21] or "база",
            "supplier_name": (supply.get(r[0]) or ("", ""))[0] or r[22] or "",
            "supplier_deadline": (supply.get(r[0]) or ("", ""))[1] or (str(r[23]) if r[23] else None),
            "delivery_method": r[24] or "",
            "transport_company": r[25] or "",
            "last_order_at": r[26].isoformat() if r[26] else None,
            "dev_focus": bool(r[27]),
            "inn": r[28] or "",
            "picked_up_at": r[29].isoformat() if r[29] else None,
            "picked_up_by_name": r[30],
            "map_name": r[31],
            "map_city": r[32],
            "map_address": r[33],
            "map_phone": r[34],
            "map_rubric": r[35],
            "map_found": r[36],
            "map_lookup_at": r[37],
            "dadata_okved": r[38],
            "dadata_okved_name": r[39],
            "dadata_city": r[40],
            "dadata_status": r[41],
            "dadata_lookup_at": r[42],
            "next_communication_kind": r[43] if r[43] in ("meeting", "call") else None,
            "legal_name": r[44] or "",
            "kpp": r[45] or "",
            "debt_1c": debts.get(r[0], 0),
        }
        for r in rows
    ]


def find_duplicate_lead(cur, name: str, inn: str = "", exclude_id: int = 0, kpp: str = ""):
    """Дубль по ИНН или по рабочему/официальному имени → (id, name, status, owner) | None.

    Один ИНН и два разных КПП — обособка, не дубль. Пустой КПП обособку не доказывает.
    """
    n = (name or "").strip()
    inn_clean = (inn or "").strip()
    if not n and not inn_clean:
        return None
    if inn_clean:
        cur.execute(
            q("""SELECT l.id, l.name, l.status, COALESCE(u.name, ''), COALESCE(l.kpp, '')
                 FROM parsed_leads l
                 LEFT JOIN users u ON u.id = l.assigned_to
                 WHERE l.inn = %s AND l.id != %s"""),
            (inn_clean, exclude_id),
        )
        for lid, lname, lstatus, aname, lkpp in cur.fetchall():
            if kpp_same_party(lkpp, kpp):
                return (lid, lname, lstatus, aname)
    if n:
        cur.execute(
            q("""SELECT l.id, l.name, COALESCE(l.legal_name, ''), l.status, COALESCE(u.name, '')
                 FROM parsed_leads l
                 LEFT JOIN users u ON u.id = l.assigned_to"""),
        )
        for lid, lname, llegal, lstatus, aname in cur.fetchall():
            if lid != exclude_id and names_collide(n, lname, llegal):
                return (lid, lname, lstatus, aname)
    return None


def _inn_owner(cursor, inn: str, exclude_id: int = 0):
    """Карточка с тем же ИНН, если она есть. КПП обособку не оправдывает."""
    key = inn_key(inn)
    if not key:
        return None
    cursor.execute(
        q("""SELECT l.id, l.name, l.status, COALESCE(u.name, '')
             FROM parsed_leads l
             LEFT JOIN users u ON u.id = l.assigned_to
             WHERE regexp_replace(COALESCE(l.inn, ''), '\\D', '', 'g') = %s
               AND l.id <> %s
             LIMIT 1"""),
        (key, exclude_id),
    )
    return cursor.fetchone()


def _raise_if_inn_taken(cursor, inn: str, exclude_id: int = 0) -> None:
    dup = _inn_owner(cursor, inn, exclude_id)
    if not dup:
        return
    lid, lname, lstatus, aname = dup
    owner = f", ответственный {aname}" if aname else ""
    raise HTTPException(
        status_code=409,
        detail=f"Клиент с таким ИНН уже есть: «{lname}» (лид {lid}, статус «{lstatus}»{owner})",
        headers={"X-Existing-Id": str(lid)},
    )


def _check_status(cursor, status: str) -> None:
    """Статус лида — колонка доски новых или «действующий»."""
    from services.lead_columns import ACTIVE_STATUS, board_keys

    if status != ACTIVE_STATUS and status not in board_keys(cursor, "new"):
        raise HTTPException(status_code=400, detail="Такой колонки на доске нет")


@router.post("/api/leads")
def create_lead(data: LeadCreate, current_user: dict = Depends(get_current_user)):
    if not (data.name or "").strip():
        # БД: parsed_leads.name NOT NULL; без проверки POST без имени падал 500
        raise HTTPException(status_code=422, detail="Укажите название клиента")

    conn = get_db()
    cursor = conn.cursor()
    now = datetime.now().isoformat()
    try:
        _check_status(cursor, data.status or "новый")
    except HTTPException:
        conn.close()
        raise

    assigned_to = data.assigned_to
    # Employees can only create leads assigned to themselves
    if current_user["role"] == "employee":
        if not assigned_to:
            assigned_to = current_user["id"]
        elif assigned_to != current_user["id"]:
            conn.close()
            raise HTTPException(status_code=403, detail="Forbidden")

    # ИНН нельзя завести второй раз, даже с force. Имя по-прежнему можно
    # подтвердить: обособка с тем же названием, но своим ИНН, остаётся возможной.
    inn_clean = inn_key(data.inn or "")
    if (data.inn or "").strip() and not inn_clean:
        conn.close()
        raise HTTPException(status_code=400, detail="ИНН: 10 или 12 цифр")
    try:
        _raise_if_inn_taken(cursor, inn_clean)
    except HTTPException:
        conn.close()
        raise

    # дубль-гард (07.10): тот же клиент уже есть? 409 с карточкой существующего,
    # force=true — создать осознанно (обособленные подразделения не считаются дублем)
    if not data.force:
        dup = find_duplicate_lead(cursor, data.name, getattr(data, "inn", "") or "")
        if dup:
            conn.close()
            owner = f", ответственный {dup[3]}" if len(dup) > 3 and dup[3] else ""
            raise HTTPException(
                status_code=409,
                detail=f"Клиент уже есть: «{dup[1]}» (лид {dup[0]}, статус «{dup[2]}»{owner})",
                headers={"X-Existing-Id": str(dup[0])},
            )

    cursor.execute(
        q(
            """
            INSERT INTO parsed_leads
                (name, category, city, contacts, need_description, query, region, status, assigned_to, inn, created_at, updated_at)
            VALUES
                (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
            RETURNING id
            """
        ),
        (
            data.name,
            data.category,
            data.city,
            data.contacts,
            data.need_description,
            data.query,
            data.region,
            data.status or "новый",
            assigned_to,
            inn_clean,
            now,
            now,
        ),
    )

    try:
        lid = cursor.fetchone()[0]
        conn.commit()
    except Exception as exc:
        import psycopg2
        conn.rollback()
        conn.close()
        if isinstance(exc, psycopg2.IntegrityError):
            raise HTTPException(status_code=409, detail="Клиент с таким ИНН уже есть")
        raise
    conn.close()
    return {"id": lid, "status": "created"}


@router.put("/api/leads/{lead_id}/assign")
def assign_lead(
    lead_id: int, data: LeadAssign, current_user: dict = Depends(get_staff_user)
):
    conn = get_db()
    cursor = conn.cursor()
    now = datetime.now().isoformat()

    cursor.execute(
        q(
            """
            UPDATE parsed_leads
            SET assigned_to = %s, updated_at = %s
            WHERE id = %s
            """
        ),
        (data.user_id, now, lead_id),
    )
    conn.commit()
    conn.close()
    if data.user_id and data.user_id != current_user.get("id"):
        who = current_user.get("name") or current_user.get("username") or "Коллега"
        lead_name, _owner = _lead_owner(lead_id)
        from services.notification_service import notify_users
        notify_users(
            [data.user_id], kind="lead_change",
            title=f"{who} назначил(а) вам «{lead_name}»",
            body="Вы ответственный за этот лид",
            link_id=lead_id, target="lead",
        )
    return {"status": "assigned", "lead_id": lead_id, "assigned_to": data.user_id}


@router.put("/api/leads/{lead_id}/status")
def update_lead_status(
    lead_id: int, data: LeadStatusUpdate, current_user: dict = Depends(get_current_user)
):
    conn = get_db()
    cursor = conn.cursor()

    if current_user["role"] == "employee":
        cursor.execute(
            q("SELECT assigned_to FROM parsed_leads WHERE id = %s"),
            (lead_id,),
        )
        row = cursor.fetchone()
        if not row or row[0] != current_user["id"]:
            conn.close()
            raise HTTPException(status_code=403, detail="Forbidden")

    try:
        _check_status(cursor, data.status)
    except HTTPException:
        conn.close()
        raise

    cursor.execute(
        q("SELECT status, COALESCE(shipments, 0) FROM parsed_leads WHERE id = %s"),
        (lead_id,),
    )
    row = cursor.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Лид не найден")
    previous, shipments = row[0], row[1]
    now = datetime.now().isoformat()
    cursor.execute(
        q("UPDATE parsed_leads SET status = %s, updated_at = %s WHERE id = %s"),
        (data.status, now, lead_id),
    )
    actual = data.status
    conn.commit()
    conn.close()
    if actual != previous:
        who = current_user.get("name") or current_user.get("username") or "Коллега"
        lead_name, _owner = _lead_owner(lead_id)
        _tell_lead_owner(
            lead_id, current_user, "lead_change",
            f"{who} сменил(а) статус «{lead_name}»",
            actual,
        )
    return {"status": "updated", "lead_id": lead_id, "new_status": actual, "shipments": shipments}


@router.post("/api/leads/{lead_id}/return-to-new")
def return_lead_to_new(lead_id: int, current_user: dict = Depends(get_current_user)):
    """Действующий → колонка «новый» (её нельзя убрать с доски новых).

    Счётчик отгрузок становится 0/3. active_stage очищается: NULL — это
    «не действующий» (миграция 036). graduation_hold не даёт list_leads
    сразу выпустить лид снова, даже если created_at старше трёх месяцев.
    Права те же, что у смены статуса: сотрудник — только свой лид.
    """
    from services.lead_columns import LOCKED

    target = LOCKED["new"]
    conn = get_db()
    cursor = conn.cursor()
    try:
        if current_user["role"] == "employee":
            cursor.execute(
                q("SELECT assigned_to FROM parsed_leads WHERE id = %s"),
                (lead_id,),
            )
            owned = cursor.fetchone()
            if not owned or owned[0] != current_user["id"]:
                raise HTTPException(status_code=403, detail="Forbidden")

        _check_status(cursor, target)

        cursor.execute(
            q("SELECT status FROM parsed_leads WHERE id = %s"),
            (lead_id,),
        )
        row = cursor.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Лид не найден")
        if row[0] != ACTIVE_CLIENT_STATUS:
            raise HTTPException(status_code=400, detail="Вернуть можно только действующего лида")

        now = datetime.now().isoformat()
        cursor.execute(
            q(
                """UPDATE parsed_leads
                   SET status = %s,
                       active_stage = NULL,
                       shipments = 0,
                       graduation_hold = true,
                       updated_at = %s
                   WHERE id = %s AND status = %s
                   RETURNING shipments"""
            ),
            (target, now, lead_id, ACTIVE_CLIENT_STATUS),
        )
        updated = cursor.fetchone()
        if not updated:
            raise HTTPException(status_code=400, detail="Вернуть можно только действующего лида")
        conn.commit()
    except HTTPException:
        conn.rollback()
        raise
    finally:
        conn.close()

    who = current_user.get("name") or current_user.get("username") or "Коллега"
    lead_name, _owner = _lead_owner(lead_id)
    _tell_lead_owner(
        lead_id,
        current_user,
        "lead_change",
        f"{who} вернул(а) «{lead_name}» в новые",
        target,
    )
    return {"status": "updated", "lead_id": lead_id, "new_status": target, "shipments": 0}


def build_update_sql(
    table: str, fields: dict[str, Any], allowed: set[str]
) -> tuple[str, list[Any]]:
    """
    Build UPDATE ... SET ... using only whitelisted column names.

    Important: this function only interpolates column identifiers (safe because they
    are validated against `allowed`). Values always go to DB placeholders (%s),
    so SQL injection via values is not possible.
    """
    if table != "parsed_leads":
        raise ValueError("Unexpected table for build_update_sql")

    filtered: dict[str, Any] = {k: v for k, v in fields.items() if k in allowed and v is not None}
    if not filtered:
        raise ValueError("No fields to update")

    set_parts: list[str] = []
    values: list[Any] = []
    for col, val in filtered.items():
        set_parts.append(f"{col} = %s")
        values.append(val)

    sql = f"UPDATE {table} SET {', '.join(set_parts)}"
    return sql, values


def _remember_supply(cursor, lead_id: int) -> tuple[str, str]:
    """Последний оформленный заказ поставщику. Нет таблицы — пусто, лид не трогаем."""
    try:
        cursor.execute(
            q("""SELECT supplier_name, supplier_deadline::text
                 FROM lead_supply_orders WHERE lead_id = %s
                 ORDER BY id DESC LIMIT 1"""),
            (lead_id,),
        )
        row = cursor.fetchone()
    except Exception:
        cursor.connection.rollback()
        return "", ""
    if not row:
        return "", ""
    return (row[0] or "").strip(), (row[1] or "")[:10]


def _supply_by_lead(cursor, lead_ids: list[int]) -> dict[int, tuple[str, str]]:
    """Последний заказ на лид — для доски и карточки. Колонку лида не подменяем в базе.
    Нет таблицы — пусто, список лидов от этого не падает."""
    if not lead_ids:
        return {}
    try:
        cursor.execute(
            q("""SELECT DISTINCT ON (lead_id) lead_id, supplier_name, supplier_deadline::text
                 FROM lead_supply_orders
                 WHERE lead_id = ANY(%s)
                 ORDER BY lead_id, id DESC"""),
            (lead_ids,),
        )
        found: dict[int, tuple[str, str]] = {}
        for lead_id, name, deadline in cursor.fetchall():
            found[int(lead_id)] = ((name or "").strip(), (deadline or "")[:10])
        return found
    except Exception:
        cursor.connection.rollback()
        return {}


def _save_supply(cursor, lead_id: int, name: str, deadline: str) -> None:
    cursor.execute(
        q("""INSERT INTO lead_supply_orders (lead_id, supplier_name, supplier_deadline)
             VALUES (%s, %s, %s::date)"""),
        (lead_id, name, deadline),
    )


@router.patch("/api/leads/{lead_id}")
def patch_lead(
    lead_id: int,
    data: PatchLeadRequest,
    current_user: dict = Depends(get_current_user),
):
    conn = get_db()
    cursor = conn.cursor()

    if current_user["role"] == "employee":
        cursor.execute(
            q("SELECT assigned_to FROM parsed_leads WHERE id = %s"),
            (lead_id,),
        )
        row = cursor.fetchone()
        if not row or row[0] != current_user["id"]:
            conn.close()
            raise HTTPException(status_code=403, detail="Forbidden")

    now = datetime.now().isoformat()
    allowed = {
        "name",
        "category",
        "city",
        "contacts",
        "need_description",
        "query",
        "region",
        "status",
        # договоры (миграция 023: переехали из задач в лиды)
        "is_contract",
        "contract_signed",
        "contract_requisites",
        # воронка/холдинги (миграция 028)
        "holding",
        "reject_reason",
        "contract_signed_at",
        "shipments",
        "next_communication_at",
        "next_communication_kind",
        # действующая база (миграция 036)
        "active_stage",
        "supplier_name",
        "supplier_deadline",
        "delivery_method",
        "transport_company",
        "dev_focus",
        "inn",
        "legal_name",
        "kpp",
    }

    payload = data.model_dump(exclude_none=True)

    import re as _re2

    if "inn" in payload:
        inn_val = _re2.sub(r"\D", "", payload["inn"] or "")
        if inn_val and len(inn_val) not in (10, 12):
            conn.close()
            raise HTTPException(status_code=400, detail="ИНН: 10 или 12 цифр")
        payload["inn"] = inn_val
        if inn_val:
            try:
                _raise_if_inn_taken(cursor, inn_val, lead_id)
            except HTTPException:
                conn.close()
                raise

    if "legal_name" in payload:
        payload["legal_name"] = (payload["legal_name"] or "").strip()[:300]

    if "kpp" in payload:
        kpp_val = _re2.sub(r"\D", "", payload["kpp"] or "")
        if kpp_val and len(kpp_val) != 9:
            conn.close()
            raise HTTPException(status_code=400, detail="КПП: 9 цифр")
        payload["kpp"] = kpp_val

    if "inn" in payload or "kpp" in payload:
        cursor.execute(
            q("SELECT COALESCE(inn, ''), COALESCE(kpp, '') FROM parsed_leads WHERE id = %s"),
            (lead_id,),
        )
        locked = cursor.fetchone()
        if not locked:
            conn.close()
            raise HTTPException(status_code=404, detail="Лид не найден")
        have_inn = _re2.sub(r"\D", "", locked[0] or "")
        have_kpp = _re2.sub(r"\D", "", locked[1] or "")
        if "inn" in payload and have_inn and payload["inn"] != have_inn:
            conn.close()
            raise HTTPException(status_code=409, detail="ИНН уже задан")
        if "kpp" in payload and have_kpp and payload["kpp"] != have_kpp:
            conn.close()
            raise HTTPException(status_code=409, detail="КПП уже задан")

    if "status" in payload:
        try:
            _check_status(cursor, payload["status"])
        except HTTPException:
            conn.close()
            raise

    # ===== действующая база: валидация стадий/полей (миграция 036) =====
    if "active_stage" in payload:
        from services.lead_columns import board_keys

        if payload["active_stage"] not in board_keys(cursor, "active"):
            conn.close()
            raise HTTPException(status_code=400, detail="Неизвестная стадия действующего клиента")

    # заказные стадии и смена способа доставки требуют данные; уже
    # сохранённые значения считаются (повторный заказ после возврата в
    # базу — поля прошлого цикла не блокируют перенос)
    needs_saved = (
        ("active_stage" in payload and payload["active_stage"] in ORDER_STAGES)
        or "delivery_method" in payload
    )
    saved: dict = {}
    if needs_saved:
        cursor.execute(
            q("SELECT supplier_name, supplier_deadline, delivery_method, transport_company FROM parsed_leads WHERE id = %s"),
            (lead_id,),
        )
        cur = cursor.fetchone()
        if cur:
            saved = {
                "supplier_name": cur[0] or "",
                "supplier_deadline": str(cur[1]) if cur[1] else "",
                "delivery_method": cur[2] or "",
                "transport_company": cur[3] or "",
            }

    arranged_name, arranged_deadline = ("", "")
    if payload.get("active_stage") == "заказ поставщику":
        arranged_name, arranged_deadline = _remember_supply(cursor, lead_id)

    def _eff(key: str) -> str:
        fresh = str(payload.get(key) or "").strip() if key in payload else ""
        if fresh:
            return fresh
        if key == "supplier_name" and arranged_name:
            return arranged_name
        if key == "supplier_deadline" and arranged_deadline:
            return arranged_deadline
        return str(saved.get(key) or "").strip()

    if "delivery_method" in payload and payload["delivery_method"] not in DELIVERY_METHODS:
        conn.close()
        raise HTTPException(status_code=400, detail="Способ доставки: самовывоз или доставка")
    if "delivery_method" in payload and payload["delivery_method"] == "доставка" and not _eff("transport_company"):
        conn.close()
        raise HTTPException(status_code=400, detail="Для доставки выберите транспортную компанию")

    if payload.get("active_stage") == "заказ поставщику":
        if not _eff("supplier_name") or not _eff("supplier_deadline"):
            conn.close()
            raise HTTPException(
                status_code=400,
                detail="Для стадии «Заказ поставщику» укажите поставщика и срок",
            )
    if payload.get("active_stage") == "ожидает отгрузки":
        if not _eff("delivery_method"):
            conn.close()
            raise HTTPException(
                status_code=400,
                detail="Для стадии «Ожидает отгрузки» укажите способ доставки (самовывоз/доставка)",
            )
        if _eff("delivery_method") == "доставка" and not _eff("transport_company"):
            conn.close()
            raise HTTPException(
                status_code=400,
                detail="Для доставки выберите транспортную компанию",
            )

    # Новый заказ не пишется в parsed_leads: колонки лида — только старая история.
    supply_name = str(payload.get("supplier_name") or "").strip() if "supplier_name" in payload else ""
    supply_deadline = str(payload.get("supplier_deadline") or "").strip() if "supplier_deadline" in payload else ""
    if supply_deadline and not _re2.fullmatch(r"\d{4}-\d{2}-\d{2}", supply_deadline):
        conn.close()
        raise HTTPException(status_code=400, detail="Срок поставки: ГГГГ-ММ-ДД")
    payload.pop("supplier_name", None)
    payload.pop("supplier_deadline", None)
    if supply_name and supply_deadline:
        _save_supply(cursor, lead_id, supply_name, supply_deadline)

    # пустая строка даты = снять напоминалку
    nca_cleared = False
    if payload.get("next_communication_at") == "":
        payload["next_communication_at"] = None
        # build_update_sql фильтрует None → снимаем вручную ниже
        payload.pop("next_communication_at", None)
        payload.pop("next_communication_kind", None)
        nca_cleared = True
        cursor.execute(
            q("""UPDATE parsed_leads
                 SET next_communication_at = NULL, next_communication_kind = NULL
                 WHERE id = %s"""),
            (lead_id,),
        )

    kind_raw = payload.get("next_communication_kind")
    if kind_raw not in (None, "meeting", "call"):
        conn.close()
        raise HTTPException(status_code=400, detail="Тип коммуникации: встреча или звонок")

    # ===== «След. коммуникация» = встреча или звонок в календаре =====
    # Дату поставили → событие, поменяли → переезжает, сняли → удаляется.
    # Без явного типа остаётся встреча, чтобы старые напоминания не сменились.
    if nca_cleared or "next_communication_at" in payload or "next_communication_kind" in payload:
        cursor.execute(q("SELECT name, assigned_to, next_communication_kind FROM parsed_leads WHERE id = %s"), (lead_id,))
        lrow = cursor.fetchone()
        if lrow:
            if nca_cleared:
                cursor.execute(
                    q("DELETE FROM calendar_events WHERE lead_id = %s"),
                    (lead_id,),
                )
            else:
                iso = payload.get("next_communication_at")
                if iso is None:
                    cursor.execute(
                        q("SELECT next_communication_at FROM parsed_leads WHERE id = %s"),
                        (lead_id,),
                    )
                    stored_at = cursor.fetchone()
                    iso = stored_at[0].isoformat() if stored_at and stored_at[0] else None
                if iso:
                    kind = kind_raw if kind_raw in ("meeting", "call") else (lrow[2] if lrow[2] in ("meeting", "call") else "meeting")
                    label, color = ("Звонок", "green") if kind == "call" else ("Встреча", "blue")
                    title = f"{label}: {lrow[0]}"
                    cursor.execute(
                        q("SELECT id FROM calendar_events WHERE lead_id = %s"),
                        (lead_id,),
                    )
                    erow = cursor.fetchone()
                    if erow:
                        cursor.execute(
                            q(
                                """UPDATE calendar_events
                                   SET title = %s, kind = %s, color = %s,
                                       start = (%s::timestamptz AT TIME ZONE 'Europe/Moscow'),
                                       "end" = ((%s::timestamptz AT TIME ZONE 'Europe/Moscow') + interval '1 hour'),
                                       assigned_to = %s,
                                       updated_at = %s
                                   WHERE id = %s"""
                            ),
                            (title, kind, color, iso, iso, lrow[1], now, erow[0]),
                        )
                    else:
                        cursor.execute(
                            q(
                                """INSERT INTO calendar_events
                                   (user_id, created_by, assigned_to, title, description, kind, start, "end",
                                    all_day, color, lead_id, created_at, updated_at)
                                   VALUES (%s, %s, %s, %s, %s, %s,
                                           (%s::timestamptz AT TIME ZONE 'Europe/Moscow'),
                                           ((%s::timestamptz AT TIME ZONE 'Europe/Moscow') + interval '1 hour'),
                                           false, %s, %s, %s, %s)
                                   RETURNING id"""
                            ),
                            (
                                lrow[1], current_user.get("id"), lrow[1],
                                title,
                                "Запланирована из карточки лида", kind, iso, iso, color, lead_id, now, now,
                            ),
                        )
    # единственное поле могло быть «снятием» (явный UPDATE выше уже всё сделал)
    if not payload:
        conn.commit()
        conn.close()
        if nca_cleared:
            who = current_user.get("name") or current_user.get("username") or "Коллега"
            lead_name, _owner = _lead_owner(lead_id)
            _tell_lead_owner(
                lead_id, current_user, "lead_change",
                f"{who} изменил(а) «{lead_name}»",
                _lead_change_text(["next_communication_at"]),
            )
        return {"status": "updated", "lead_id": lead_id, "fields": []}

    try:
        sql_base, values = build_update_sql("parsed_leads", payload, allowed)
    except ValueError as e:
        conn.close()
        raise HTTPException(status_code=400, detail=str(e))

    # вход в заказную стадию = «клиент заказал» — точка отсчёта автоправила
    # «месяц без заказов → Взаимодействие»
    order_marker = ", last_order_at = now()" if payload.get("active_stage") in ORDER_STAGES else ""
    sql = f"{sql_base}, updated_at = %s{order_marker} WHERE id = %s"
    newly_signed = False
    if payload.get("contract_signed") is True:
        cursor.execute(
            q("SELECT COALESCE(contract_signed, false) FROM parsed_leads WHERE id = %s"),
            (lead_id,),
        )
        prev = cursor.fetchone()
        newly_signed = not bool(prev and prev[0])
    cursor.execute(q(sql), (*values, now, lead_id))
    # подписан без даты → датой считается сегодня (месяц виден на карточке)
    if payload.get("contract_signed") is True:
        cursor.execute(
            q("UPDATE parsed_leads SET contract_signed_at = COALESCE(contract_signed_at, current_date) WHERE id = %s"),
            (lead_id,),
        )
    if (
        payload.get("contract_signed") is True
        or payload.get("next_communication_kind") == "meeting"
        or "shipments" in payload
    ):
        apply_new_funnel(cursor, lead_id)
    conn.commit()
    conn.close()

    if newly_signed:
        from services.retention import open_followup
        open_followup(lead_id)

    if "shipments" in payload:
        try:
            promoted = get_db()
            try:
                _move_due_leads(promoted, only_id=lead_id)
            finally:
                promoted.close()
        except Exception:
            logger.exception("[leads] порог после правки счётчика не проверен")

    updated_fields = [k for k in payload.keys() if k in allowed]
    who = current_user.get("name") or current_user.get("username") or "Коллега"
    lead_name, _owner = _lead_owner(lead_id)
    _tell_lead_owner(
        lead_id, current_user, "lead_change",
        f"{who} изменил(а) «{lead_name}»",
        _lead_change_text(updated_fields),
    )
    return {"status": "updated", "lead_id": lead_id, "fields": updated_fields}


@router.delete("/api/leads/{lead_id}")
def delete_lead(lead_id: int, current_user: dict = Depends(get_current_user)):
    """
    Удалить лид из parsed_leads.
    Разрешено только admin и manager.
    """
    if current_user["role"] not in ("admin", "manager", "sales_head"):
        raise HTTPException(status_code=403, detail="Forbidden")

    conn = get_db()
    cursor = conn.cursor()

    cursor.execute(q("DELETE FROM parsed_leads WHERE id = %s"), (lead_id,))
    deleted_count = cursor.rowcount
    conn.commit()
    conn.close()

    if deleted_count == 0:
        raise HTTPException(status_code=404, detail="Лид не найден")

    return {"status": "deleted", "lead_id": lead_id}


# ===== СТРУКТУРНЫЕ КОНТАКТЫ ЛИДА (миграция 025, под телефонию) =====
# phone хранится в E.164 (+7XXXXXXXXXX) — прямой набор через tel: и АТС.

import re as _re


def _normalize_phone(raw: str) -> Optional[str]:
    """8 (495) 123-45-67 / 4951234567 / +7... → +7XXXXXXXXXX (или None)."""
    s = (raw or "").strip()
    if not s:
        return None
    has_plus = s.startswith("+")
    d = _re.sub(r"\D", "", s)
    if len(d) == 11 and d[0] in "78":
        return "+7" + d[1:]
    if len(d) == 10:
        return "+7" + d
    if has_plus and 8 <= len(d) <= 15:
        return "+" + d
    return None


class LeadContactIn(BaseModel):
    name: str = ""
    position: str = ""
    phone: str


class LeadContactPatch(BaseModel):
    name: Optional[str] = None
    position: Optional[str] = None
    phone: Optional[str] = None


def _people_table(cursor) -> bool:
    cursor.execute("SELECT to_regclass('public.lead_participants')")
    return bool(cursor.fetchone()[0])


def _check_lead_access(cursor, lead_id: int, current_user: dict) -> None:
    """Всю базу видят все роли, здесь проверяется только, что лид есть."""
    cursor.execute(q("SELECT assigned_to FROM parsed_leads WHERE id = %s"), (lead_id,))
    row = cursor.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Лид не найден")


@router.get("/api/leads/{lead_id}/contacts")
def list_lead_contacts(lead_id: int, current_user: dict = Depends(get_current_user)):
    conn = get_db()
    cursor = conn.cursor()
    _check_lead_access(cursor, lead_id, current_user)
    cursor.execute(
        q("SELECT id, name, position, phone FROM lead_contacts WHERE lead_id = %s ORDER BY id"),
        (lead_id,),
    )
    rows = cursor.fetchall()
    conn.close()
    return [{"id": r[0], "name": r[1], "position": r[2], "phone": r[3]} for r in rows]


@router.post("/api/leads/{lead_id}/contacts")
def add_lead_contact(
    lead_id: int,
    body: LeadContactIn,
    current_user: dict = Depends(get_current_user),
):
    phone = _normalize_phone(body.phone)
    if not phone:
        raise HTTPException(status_code=400, detail="Не похоже на телефон — нужно 10-11 цифр")
    conn = get_db()
    cursor = conn.cursor()
    _check_lead_access(cursor, lead_id, current_user)
    cursor.execute(
        q("INSERT INTO lead_contacts (lead_id, name, position, phone) VALUES (%s, %s, %s, %s) RETURNING id"),
        (lead_id, body.name.strip()[:100], body.position.strip()[:100], phone),
    )
    contact_id = cursor.fetchone()[0]
    conn.commit()
    conn.close()
    return {"id": contact_id, "name": body.name.strip(), "position": body.position.strip(), "phone": phone}


@router.patch("/api/leads/{lead_id}/contacts/{contact_id}")
def patch_lead_contact(
    lead_id: int,
    contact_id: int,
    body: LeadContactPatch,
    current_user: dict = Depends(get_current_user),
):
    phone = _normalize_phone(body.phone) if body.phone else None
    if body.phone and not phone:
        raise HTTPException(status_code=400, detail="Не похоже на телефон — нужно 10-11 цифр")
    conn = get_db()
    cursor = conn.cursor()
    try:
        _check_lead_access(cursor, lead_id, current_user)
        sets, vals = [], []
        for field, value in (("name", body.name), ("position", body.position)):
            if value is not None:
                sets.append(f"{field} = %s")
                vals.append(value.strip()[:100])
        if phone:
            sets.append("phone = %s")
            vals.append(phone)
        if sets:
            vals.extend([contact_id, lead_id])
            cursor.execute(
                q(
                    f"UPDATE lead_contacts SET {', '.join(sets)} "
                    "WHERE id = %s AND lead_id = %s RETURNING id, name, position, phone"
                ),
                tuple(vals),
            )
        else:
            cursor.execute(
                q("SELECT id, name, position, phone FROM lead_contacts WHERE id = %s AND lead_id = %s"),
                (contact_id, lead_id),
            )
        row = cursor.fetchone()
        if not row:
            conn.rollback()
            raise HTTPException(status_code=404, detail="Контакт не найден")
        conn.commit()
    finally:
        conn.close()
    return {"id": row[0], "name": row[1], "position": row[2], "phone": row[3]}


@router.delete("/api/leads/{lead_id}/contacts/{contact_id}")
def delete_lead_contact(lead_id: int, contact_id: int, current_user: dict = Depends(get_current_user)):
    conn = get_db()
    cursor = conn.cursor()
    _check_lead_access(cursor, lead_id, current_user)
    cursor.execute(
        q("DELETE FROM lead_contacts WHERE id = %s AND lead_id = %s"),
        (contact_id, lead_id),
    )
    deleted = cursor.rowcount
    conn.commit()
    conn.close()
    if not deleted:
        raise HTTPException(status_code=404, detail="Контакт не найден")
    return {"status": "deleted", "contact_id": contact_id}


# ===== КОММЕНТАРИИ ЛИДА (миграция 027, персистентные) =====

class LeadCommentIn(BaseModel):
    content: str


@router.get("/api/leads/{lead_id}/comments")
def list_lead_comments(lead_id: int, current_user: dict = Depends(get_current_user)):
    conn = get_db()
    cursor = conn.cursor()
    _check_lead_access(cursor, lead_id, current_user)
    cursor.execute(
        q("""SELECT lc.id, lc.content, lc.created_at, lc.author_id, u.name, u.avatar_file_id
             FROM lead_comments lc LEFT JOIN users u ON u.id = lc.author_id
             WHERE lc.lead_id = %s ORDER BY lc.id"""),
        (lead_id,),
    )
    rows = cursor.fetchall()
    conn.close()
    return [
        {
            "id": r[0],
            "content": r[1],
            "created_at": r[2].isoformat() if r[2] else None,
            "author_id": r[3],
            "author_name": r[4],
            "avatar_url": f"/api/avatars/{r[5]}" if r[5] else None,
        }
        for r in rows
    ]


def _lead_owner(lead_id: int) -> tuple[str, int | None]:
    conn = get_db()
    try:
        cur = conn.cursor()
        cur.execute(q("SELECT name, assigned_to FROM parsed_leads WHERE id = %s"), (lead_id,))
        row = cur.fetchone()
    finally:
        conn.close()
    if not row:
        return ("Лид", None)
    return ((row[0] or "Лид")[:60], row[1])


def _tell_lead_owner(lead_id: int, actor: dict, kind: str, title: str, body: str) -> None:
    """Пуш ответственному, если карточку трогал не он сам."""
    try:
        _name, owner = _lead_owner(lead_id)
        if not owner or owner == actor.get("id"):
            return
        from services.notification_service import notify_users

        notify_users([owner], kind=kind, title=title, body=body, link_id=lead_id, target="lead")
    except Exception:
        pass


_LEAD_FIELD_RU = {
    "name": "название",
    "status": "статус",
    "active_stage": "стадия",
    "city": "город",
    "region": "регион",
    "inn": "ИНН",
    "legal_name": "официальное название",
    "kpp": "КПП",
    "category": "категория",
    "contacts": "контакты",
    "need_description": "потребность",
    "query": "запрос",
    "holding": "холдинг",
    "reject_reason": "причина отказа",
    "next_communication_at": "следующий контакт",
    "next_communication_kind": "тип контакта",
    "delivery_method": "доставка",
    "transport_company": "транспортная компания",
    "supplier_name": "поставщик",
    "supplier_deadline": "срок поставки",
    "contract_signed": "договор",
    "contract_requisites": "реквизиты",
    "dev_focus": "на развитии",
    "is_contract": "договор",
}


def _lead_change_text(fields: list[str]) -> str:
    names = [_LEAD_FIELD_RU.get(field, field) for field in fields]
    return "Изменил(а): " + ", ".join(names[:6]) if names else "Изменил(а) карточку"


@router.post("/api/leads/{lead_id}/comments")
def add_lead_comment(lead_id: int, body: LeadCommentIn, current_user: dict = Depends(get_current_user)):
    content = (body.content or "").strip()
    if not content:
        raise HTTPException(status_code=400, detail="Пустой комментарий")
    if len(content) > 5000:
        raise HTTPException(status_code=400, detail="Слишком длинный комментарий")
    conn = get_db()
    cursor = conn.cursor()
    _check_lead_access(cursor, lead_id, current_user)
    cursor.execute(
        q("INSERT INTO lead_comments (lead_id, author_id, content) VALUES (%s, %s, %s) RETURNING id, created_at"),
        (lead_id, current_user["id"], content),
    )
    row = cursor.fetchone()
    conn.commit()
    conn.close()
    # ответственному — даже без @тега: это его клиент
    try:
        who = current_user.get("name") or current_user.get("username") or "Коллега"
        lead_name, _owner = _lead_owner(lead_id)
        _tell_lead_owner(
            lead_id, current_user, "lead_comment",
            f"{who} написал(а) в «{lead_name}»",
            content[:200],
        )
        from services.notification_service import publish_event
        publish_event({"kind": "leads", "action": "comment", "lead_id": lead_id})
    except Exception:
        pass  # уведомление не должно ронять комментарий
    return {
        "id": row[0],
        "content": content,
        "created_at": row[1].isoformat() if row[1] else None,
        "author_id": current_user["id"],
        "author_name": current_user.get("name"),
    }


@router.delete("/api/leads/{lead_id}/comments/{comment_id}")
def delete_lead_comment(lead_id: int, comment_id: int, current_user: dict = Depends(get_current_user)):
    conn = get_db()
    cursor = conn.cursor()
    _check_lead_access(cursor, lead_id, current_user)
    cursor.execute(q("SELECT author_id FROM lead_comments WHERE id = %s AND lead_id = %s"), (comment_id, lead_id))
    row = cursor.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Комментарий не найден")
    # удалять может автор или админ/менеджер
    if row[0] != current_user["id"] and current_user["role"] not in ("admin", "manager", "sales_head"):
        raise HTTPException(status_code=403, detail="Forbidden")
    cursor.execute(q("DELETE FROM lead_comments WHERE id = %s"), (comment_id,))
    conn.commit()
    conn.close()
    try:
        from services.events_bus import publish
        publish({"kind": "leads", "action": "comment", "lead_id": lead_id})
    except Exception:
        pass
    return {"status": "deleted", "comment_id": comment_id}


@router.post("/api/leads/{lead_id}/shipment")
def add_shipment(lead_id: int, current_user: dict = Depends(get_current_user)):
    """Зафиксировать отгрузку в этом же запросе. Две ещё оставляют лид новым.
    Счётчик стал 3 — статус сразу «действующий», если он ещё не там.
    Три месяца с даты внесения тоже переводят здесь, даже если отгрузок меньше.
    Уже действующий только увеличивает счётчик, без повторного уведомления."""
    if current_user["role"] == "employee":
        raise HTTPException(status_code=403, detail="Forbidden")
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute(
        q(
            f"""SELECT status, COALESCE(shipments, 0), name, assigned_to,
                      COALESCE({_aged_sql('')}, false)
                 FROM parsed_leads WHERE id = %s"""
        ),
        (lead_id,),
    )
    row = cursor.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Лид не найден")
    already = row[0] == ACTIVE_CLIENT_STATUS
    shipments = (row[1] or 0) + 1
    lead_name, assigned_to, aged = row[2], row[3], bool(row[4])
    now = datetime.now().isoformat()
    reasons = _graduation_reasons(shipments >= 3, aged) if not already else []
    status = row[0]
    stage = None
    graduated = False
    if reasons:
        cursor.execute(
            q(
                """UPDATE parsed_leads
                   SET shipments = %s, status = %s,
                       active_stage = COALESCE(active_stage, 'база'),
                       last_order_at = now(), updated_at = %s
                   WHERE id = %s AND status IS DISTINCT FROM %s
                   RETURNING active_stage"""
            ),
            (shipments, ACTIVE_CLIENT_STATUS, now, lead_id, ACTIVE_CLIENT_STATUS),
        )
        won = cursor.fetchone()
        if won:
            recipients = _active_recipient_ids(cursor, assigned_to)
            conn.commit()
            _notify_graduated(lead_id, lead_name, reasons, recipients)
            graduated = True
            status = ACTIVE_CLIENT_STATUS
            stage = won[0]
        else:
            cursor.execute(
                q(
                    """UPDATE parsed_leads
                       SET shipments = %s, last_order_at = now(), updated_at = %s
                       WHERE id = %s"""
                ),
                (shipments, now, lead_id),
            )
            conn.commit()
            status = ACTIVE_CLIENT_STATUS
    elif already:
        cursor.execute(
            q(
                """UPDATE parsed_leads
                   SET shipments = %s, last_order_at = now(), updated_at = %s
                   WHERE id = %s"""
            ),
            (shipments, now, lead_id),
        )
        conn.commit()
    else:
        cursor.execute(
            q("UPDATE parsed_leads SET shipments = %s, updated_at = %s WHERE id = %s"),
            (shipments, now, lead_id),
        )
        apply_new_funnel(cursor, lead_id)
        conn.commit()
    if stage is None:
        cursor = conn.cursor()
        cursor.execute(
            q("SELECT status, active_stage FROM parsed_leads WHERE id = %s"),
            (lead_id,),
        )
        arow = cursor.fetchone()
        if arow:
            status, stage = arow[0], arow[1]
    conn.close()
    return {
        "lead_id": lead_id,
        "shipments": shipments,
        "status": status,
        "graduated": graduated,
        "active_stage": stage,
    }


# ===== ЛОГ ОТГРУЗОК («валовка», миграция 041) =====
# Ручная фиксация факта отгрузки: дата + сумма + комментарий. Сумма
# необязательна (отгрузка может идти в зачёт/без суммы). Каждая отгрузка
# обновляет last_order_at — автоправило простоя видит живого клиента.

class ShipmentAdd(BaseModel):
    amount: Optional[float] = None
    qty: Optional[float] = None  # количество номенклатуры (шт), ≥ 0
    comment: str = ""
    shipped_at: Optional[str] = None  # YYYY-MM-DD, по умолчанию сегодня
    proposal_id: Optional[int] = None  # счёт этой компании, а не позиция номенклатуры
    supplier_name: str = ""
    supplier_deadline: Optional[str] = None  # срок поставки этой отгрузки


@router.get("/api/leads/{lead_id}/shipments")
def list_shipments_log(lead_id: int, current_user: dict = Depends(get_current_user)):
    conn = get_db()
    cursor = conn.cursor()
    _check_lead_access(cursor, lead_id, current_user)
    cursor.execute(
        q("""SELECT s.id, s.amount, s.qty, s.comment, s.shipped_at, s.created_by, u.name, s.proposal_id,
                    s.supplier_name, s.supplier_deadline
             FROM lead_shipments s LEFT JOIN users u ON u.id = s.created_by
             WHERE s.lead_id = %s ORDER BY s.shipped_at DESC, s.id DESC"""),
        (lead_id,),
    )
    rows = cursor.fetchall()
    conn.close()
    return [
        {
            "id": r[0],
            "amount": float(r[1]) if r[1] is not None else None,
            "qty": float(r[2]) if r[2] is not None else None,
            "comment": r[3] or "",
            "shipped_at": str(r[4])[:10] if r[4] else "",
            "created_by": r[5],
            "created_by_name": r[6],
            "proposal_id": r[7],
            "supplier_name": r[8] or "",
            "supplier_deadline": str(r[9])[:10] if r[9] else "",
        }
        for r in rows
    ]


@router.post("/api/leads/{lead_id}/shipments")
def add_shipment_log(lead_id: int, body: ShipmentAdd, current_user: dict = Depends(get_current_user)):
    conn = get_db()
    try:
        cursor = conn.cursor()
        _check_lead_access(cursor, lead_id, current_user)
        if body.shipped_at and not _re.fullmatch(r"\d{4}-\d{2}-\d{2}", body.shipped_at):
            raise HTTPException(status_code=400, detail="Дата отгрузки: ГГГГ-ММ-ДД")
        supplier_deadline = (body.supplier_deadline or "").strip() or None
        if supplier_deadline and not _re.fullmatch(r"\d{4}-\d{2}-\d{2}", supplier_deadline):
            raise HTTPException(status_code=400, detail="Срок поставки: ГГГГ-ММ-ДД")
        supplier_name = (body.supplier_name or "").strip()[:200]
        amount = body.amount
        comment = (body.comment or "").strip()[:500]
        proposal_id = body.proposal_id
        if proposal_id is not None:
            cursor.execute(
                q("SELECT lead_id, COALESCE(doc_type, 'kp'), total_amount FROM proposals WHERE id = %s"),
                (proposal_id,),
            )
            prow = cursor.fetchone()
            if not prow or prow[0] != lead_id:
                raise HTTPException(status_code=400, detail="Счёт не относится к этой компании")
            if prow[1] not in ("invoice", "both"):
                raise HTTPException(status_code=400, detail="Это не счёт")
            cursor.execute(
                q("SELECT 1 FROM lead_shipments WHERE proposal_id = %s LIMIT 1"),
                (proposal_id,),
            )
            if cursor.fetchone():
                raise HTTPException(status_code=409, detail="По этому счёту отгрузка уже записана")
            if amount is None and prow[2] is not None:
                amount = float(prow[2])
            if not comment:
                comment = f"СЧ-{proposal_id}"
        cursor.execute(
            q("""INSERT INTO lead_shipments
                    (lead_id, amount, qty, comment, shipped_at, created_by, proposal_id,
                     supplier_name, supplier_deadline)
                 VALUES (%s, %s, %s, %s, COALESCE(%s::date, current_date), %s, %s, %s, %s::date)
                 RETURNING id"""),
            (lead_id, amount, body.qty, comment, body.shipped_at, current_user["id"], proposal_id,
             supplier_name, supplier_deadline),
        )
        sid = cursor.fetchone()[0]
        # отгрузка = заказ состоялся: точка отсчёта автоправила простоя
        cursor.execute(
            q("UPDATE parsed_leads SET last_order_at = now(), updated_at = %s WHERE id = %s"),
            (datetime.now().isoformat(), lead_id),
        )
        conn.commit()
    finally:
        conn.close()
    try:
        from services.events_bus import publish
        publish({"kind": "leads", "action": "shipment", "lead_id": lead_id})
    except Exception:
        pass
    return {"id": sid, "status": "added"}


@router.delete("/api/leads/{lead_id}/shipments/{shipment_id}")
def delete_shipment_log(lead_id: int, shipment_id: int, current_user: dict = Depends(get_current_user)):
    conn = get_db()
    try:
        cursor = conn.cursor()
        _check_lead_access(cursor, lead_id, current_user)
        cursor.execute(
            q("DELETE FROM lead_shipments WHERE id = %s AND lead_id = %s"),
            (shipment_id, lead_id),
        )
        deleted = cursor.rowcount
        # last_order_at пересчитываем по оставшимся отгрузкам (репорт 27.09:
        # удалили ошибочную отгрузку — лид до 30 дней считался «недавно
        # заказывавшим», хотя отгрузок нет). Нет отгрузок → сброс.
        cursor.execute(
            q("""UPDATE parsed_leads SET last_order_at =
                   COALESCE((SELECT MAX(created_at) FROM lead_shipments
                             WHERE lead_id = %s), NULL),
                   updated_at = %s
                 WHERE id = %s"""),
            (lead_id, datetime.now().isoformat(), lead_id),
        )
        conn.commit()
    finally:
        conn.close()
    if not deleted:
        raise HTTPException(status_code=404, detail="Отгрузка не найдена")
    return {"status": "deleted"}


# «Менеджеры лидов» — те, кого можно выбрать при создании (по умолчанию
# Эд/Серёжа/Дэн/Маша; список настраивается env LEAD_MANAGERS=id,id,...)
@router.get("/api/leads/managers")
def lead_managers(current_user: dict = Depends(get_current_user)):
    import os as _os

    raw = _os.getenv("LEAD_MANAGERS", "13,14,16,17")
    ids = []
    for part in raw.split(","):
        part = part.strip()
        if part.isdigit():
            ids.append(int(part))
    if not ids:
        return []
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute(q("SELECT id, name FROM users WHERE id = ANY(%s) ORDER BY name"), (ids,))
    rows = cursor.fetchall()
    conn.close()
    return [{"id": r[0], "name": r[1]} for r in rows]


# ===== ЗАДАЧА НА ДОГОВОР ИЗ ЛИДА (запрос 31.08) =====
# Создавать договоры может ТОЛЬКО Кутищева — задача сразу назначается ей
# (env CONTRACT_MAKER_USER_ID, дефолт 15). Правило зашито на бэке.

CONTRACT_MAKER_USER_ID = int(__import__("os").getenv("CONTRACT_MAKER_USER_ID", "15"))


@router.post("/api/leads/{lead_id}/contract-task")
def create_contract_task(lead_id: int, current_user: dict = Depends(get_current_user)):
    import os

    if current_user["role"] == "employee":
        raise HTTPException(status_code=403, detail="Forbidden")

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute(q("SELECT name, contract_requisites FROM parsed_leads WHERE id = %s"), (lead_id,))
    lead = cursor.fetchone()
    if not lead:
        conn.close()
        raise HTTPException(status_code=404, detail="Лид не найден")

    maker = int(os.getenv("CONTRACT_MAKER_USER_ID", "15"))
    cursor.execute(q("SELECT name FROM users WHERE id = %s AND role IN ('admin','manager','sales_head','employee')"), (maker,))
    urow = cursor.fetchone()
    if not urow:
        conn.close()
        raise HTTPException(status_code=503, detail="Не настроен исполнитель договоров (CONTRACT_MAKER_USER_ID)")

    # дубль-гард: незакрытая договорная задача на этот лид уже есть
    cursor.execute(
        q("SELECT id FROM tasks WHERE lead_id = %s AND status != 'done' AND is_contract LIMIT 1"),
        (lead_id,),
    )
    existing = cursor.fetchone()
    if existing:
        conn.close()
        return {"already": True, "task_id": existing[0], "maker_name": urow[0]}

    title = f"Договор: {lead[0]}"[:200]
    now = datetime.now().isoformat()
    cursor.execute(
        q(
            """INSERT INTO tasks (assigned_to, created_by, lead_id, title, description,
                   priority, status, source, is_contract, created_at, updated_at)
               VALUES (%s, %s, %s, %s, %s, 'medium', 'todo', 'lead', true, %s, %s) RETURNING id"""
        ),
        (maker, current_user["username"], lead_id, title, lead[1] or "", now, now),
    )
    try:
        task_id = cursor.fetchone()[0]
        conn.commit()
    except Exception as exc:
        import psycopg2
        conn.rollback()
        conn.close()
        if isinstance(exc, psycopg2.IntegrityError):
            raise HTTPException(status_code=409, detail="Договорная задача по этому лиду уже есть")
        raise
    conn.close()

    from services.events_bus import publish
    publish({"kind": "tasks", "action": "updated"})
    return {"already": False, "task_id": task_id, "maker_name": urow[0]}


@router.get("/api/leads/reminders")
def my_lead_reminders(current_user: dict = Depends(get_current_user)):
    """НАСТУПИВШИЕ напоминалки по лидам (follow-up), где я ответственный:
    next_communication_at <= now, стадия не терминальная. Фронт опрашивает
    раз в минуту → тост/звук/десктоп-уведомление (как чат)."""
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute(
        q("""SELECT id, name, next_communication_at FROM parsed_leads
             WHERE assigned_to = %s
               AND next_communication_at IS NOT NULL
               AND next_communication_at <= now() + interval '1 minute'
               AND status NOT IN ('отказ', 'действующий')
               AND deleted_marker_never""").replace(" AND deleted_marker_never", ""),
        (current_user["id"],),
    )
    rows = cursor.fetchall()
    conn.close()
    return [
        {"id": r[0], "name": r[1],
         "next_communication_at": r[2].isoformat() if r[2] else None}
        for r in rows
    ]


# ===== ВЛОЖЕНИЯ ЛИДА (миграция 033, как в задачах) =====

class LeadAttachmentAdd(BaseModel):
    file_id: int


@router.post("/api/leads/{lead_id}/attachments")
def attach_lead_file(lead_id: int, body: LeadAttachmentAdd, current_user: dict = Depends(get_current_user)):
    conn = get_db()
    cursor = conn.cursor()
    _check_lead_access(cursor, lead_id, current_user)
    cursor.execute(
        q("SELECT uploaded_by FROM files WHERE id = %s"),
        (body.file_id,),
    )
    frow = cursor.fetchone()
    if not frow:
        conn.close()
        raise HTTPException(status_code=404, detail="Файл не найден")
    if frow[0] != current_user["id"] and current_user["role"] != "admin":
        conn.close()
        raise HTTPException(status_code=403, detail="Можно прикрепить только свой файл")
    cursor.execute(
        q("INSERT INTO lead_attachments (lead_id, file_id) VALUES (%s, %s) ON CONFLICT DO NOTHING"),
        (lead_id, body.file_id),
    )
    conn.commit()
    conn.close()
    try:
        from services.events_bus import publish
        publish({"kind": "leads", "action": "attachment", "lead_id": lead_id})
    except Exception:
        pass
    return {"status": "attached", "file_id": body.file_id}


@router.delete("/api/leads/{lead_id}/attachments/{file_id}")
def detach_lead_file(lead_id: int, file_id: int, current_user: dict = Depends(get_current_user)):
    conn = get_db()
    cursor = conn.cursor()
    _check_lead_access(cursor, lead_id, current_user)
    cursor.execute(
        q("DELETE FROM lead_attachments WHERE lead_id = %s AND file_id = %s"),
        (lead_id, file_id),
    )
    conn.commit()
    conn.close()
    try:
        from services.events_bus import publish
        publish({"kind": "leads", "action": "attachment", "lead_id": lead_id})
    except Exception:
        pass
    return {"status": "detached", "file_id": file_id}


@router.get("/api/leads/{lead_id}/attachments")
def list_lead_attachments(lead_id: int, current_user: dict = Depends(get_current_user)):
    conn = get_db()
    cursor = conn.cursor()
    _check_lead_access(cursor, lead_id, current_user)
    cursor.execute(
        q("""SELECT f.id, f.original_name, f.mime_type, f.size_bytes, f.is_image
             FROM lead_attachments la JOIN files f ON f.id = la.file_id
             WHERE la.lead_id = %s ORDER BY la.id"""),
        (lead_id,),
    )
    rows = cursor.fetchall()
    conn.close()
    return [
        {
            "file_id": r[0], "original_name": r[1], "mime_type": r[2],
            "size_bytes": r[3], "is_image": r[4],
            "url": signed(f"/api/lead-attachments/{r[0]}", r[0]),
        }
        for r in rows
    ]


# ===== ПЕРЕСЫЛКА ВЛОЖЕНИЯ ЛИДА В ЧАТ (запрос 15.09) =====
# Кнопка «↗» на вложении: файл уходит сообщением в выбранный чат команды
# с подписью «Переслано из лида». Отправитель не владеет файлом — поэтому
# send_message зовётся с allow_foreign_attachment (доступ уже проверен тут:
# файл обязан быть прикреплён к лиду, доступному пользователю).

class LeadFileForward(BaseModel):
    channel_id: int
    comment: str = ""


@router.post("/api/leads/{lead_id}/attachments/{file_id}/forward")
async def forward_lead_file(
    lead_id: int,
    file_id: int,
    body: LeadFileForward,
    current_user: dict = Depends(get_current_user),
):
    conn = get_db()
    cursor = conn.cursor()
    _check_lead_access(cursor, lead_id, current_user)
    cursor.execute(
        q("""SELECT f.original_name FROM lead_attachments la
             JOIN files f ON f.id = la.file_id
             WHERE la.lead_id = %s AND la.file_id = %s"""),
        (lead_id, file_id),
    )
    frow = cursor.fetchone()
    if not frow:
        conn.close()
        raise HTTPException(status_code=404, detail="Файл не прикреплён к этому лиду")
    cursor.execute(q("SELECT name FROM parsed_leads WHERE id = %s"), (lead_id,))
    lead_name = cursor.fetchone()[0]
    conn.close()

    comment = (body.comment or "").strip()
    content = f"↗️ Переслано из лида «{lead_name}»"
    if comment:
        content += f"\n{comment}"

    class _ForwardMsg:
        """Минимальный MessageCreate-совместимый объект для send_message."""
        def __init__(self, text: str, attachment_id: int):
            self.content = text
            self.reply_to_id = None
            self.attachment_id = attachment_id

    from services.chat_service import send_message
    result = await send_message(
        body.channel_id,
        _ForwardMsg(content, file_id),
        current_user,
        allow_foreign_attachment=True,
    )
    return {"status": "forwarded", "message_id": result.get("id"), "file_id": file_id,
            "channel_id": body.channel_id}


@router.get("/api/leads/missing-inn-count")
def missing_inn_count(current_user: dict = Depends(get_current_user)):
    """Напоминание «заполните ИНН»: сколько лидов текущего менеджера
    (или всех, для админа) без ИНН. Для оверлея в колокольчике."""
    conn = get_db()
    cursor = conn.cursor()
    if current_user.get("role") == "admin":
        cursor.execute(
            q("SELECT COUNT(*) FROM parsed_leads WHERE inn = '' AND deleted_marker_never IS NULL").replace(" AND deleted_marker_never IS NULL", "")
        )
    else:
        cursor.execute(
            q("SELECT COUNT(*) FROM parsed_leads WHERE inn = '' AND assigned_to = %s"),
            (current_user["id"],),
        )
    n = cursor.fetchone()[0]
    conn.close()
    return {"count": n}


@router.get("/api/leads/{lead_id}")
def get_lead(lead_id: int, current_user: dict = Depends(get_current_user)):
    """Карточка по id. Доска режется правами, карточка — нет: её открывают
    из поиска по всей базе, из дубля и из календаря."""
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute(
        q(
            """
        SELECT l.id, l.name, l.category, l.city, l.contacts, l.need_description,
               l.query, l.region, l.status, l.assigned_to, u.name, l.call_count, l.created_at,
               l.is_contract, l.contract_signed, l.contract_requisites,
               l.holding, l.reject_reason, l.contract_signed_at, l.shipments,
               l.next_communication_at,
               l.active_stage, l.supplier_name, l.supplier_deadline,
               l.delivery_method, l.transport_company, l.last_order_at,
               l.dev_focus, l.inn, l.picked_up_at, pu.name,
               l.map_name, l.map_city, l.map_address, l.map_phone, l.map_rubric,
               l.map_found, l.map_lookup_at,
               l.dadata_okved, l.dadata_okved_name, l.dadata_city,
               l.dadata_status, l.dadata_lookup_at,
               l.next_communication_kind,
               l.legal_name, l.kpp
        FROM parsed_leads l
        LEFT JOIN users u ON u.id = l.assigned_to
        LEFT JOIN users pu ON pu.id = l.picked_up_by
        WHERE l.id = %s
        """
        ),
        (lead_id,),
    )
    r = cursor.fetchone()
    if not r:
        conn.close()
        raise HTTPException(status_code=404, detail="Лид не найден")
    supply_name, supply_deadline = _supply_by_lead(cursor, [r[0]]).get(r[0], ("", ""))
    debts = _stored_debts(cursor, [r[0]])
    conn.close()
    return {
        "id": r[0], "name": r[1], "category": r[2], "city": r[3],
        "contacts": r[4], "need_description": r[5], "query": r[6],
        "region": r[7], "status": r[8], "assigned_to": r[9],
        "assigned_name": r[10], "call_count": r[11] or 0, "created_at": r[12],
        "is_contract": bool(r[13]), "contract_signed": bool(r[14]),
        "contract_requisites": r[15] or "", "holding": r[16] or "",
        "reject_reason": r[17] or "", "contract_signed_at": str(r[18]) if r[18] else None,
        "shipments": r[19] or 0,
        "next_communication_at": r[20].isoformat() if r[20] else None,
        "active_stage": r[21] or "база",
        "supplier_name": supply_name or r[22] or "",
        "supplier_deadline": supply_deadline or (str(r[23]) if r[23] else None),
        "delivery_method": r[24] or "", "transport_company": r[25] or "",
        "last_order_at": r[26].isoformat() if r[26] else None,
        "dev_focus": bool(r[27]), "inn": r[28] or "",
        "picked_up_at": r[29].isoformat() if r[29] else None,
        "picked_up_by_name": r[30],
        "map_name": r[31],
        "map_city": r[32],
        "map_address": r[33],
        "map_phone": r[34],
        "map_rubric": r[35],
        "map_found": r[36],
        "map_lookup_at": r[37],
        "dadata_okved": r[38],
        "dadata_okved_name": r[39],
        "dadata_city": r[40],
        "dadata_status": r[41],
        "dadata_lookup_at": r[42],
        "next_communication_kind": r[43] if r[43] in ("meeting", "call") else None,
        "legal_name": r[44] or "",
        "kpp": r[45] or "",
        "debt_1c": debts.get(r[0], 0),
    }


class LeadParticipantIn(BaseModel):
    user_id: int
    role: str


@router.get("/api/leads/{lead_id}/participants")
def lead_participants(lead_id: int, current_user: dict = Depends(get_current_user)):
    from services.lead_people import list_people
    return list_people(lead_id, current_user)


@router.post("/api/leads/{lead_id}/participants")
def invite_lead_participant(
    lead_id: int,
    body: LeadParticipantIn,
    current_user: dict = Depends(get_current_user),
):
    from services.lead_people import add_person
    return add_person(lead_id, body.user_id, body.role, current_user)


@router.delete("/api/leads/{lead_id}/participants/{user_id}/{role}")
def drop_lead_participant(
    lead_id: int,
    user_id: int,
    role: str,
    current_user: dict = Depends(get_current_user),
):
    from services.lead_people import remove_person
    return remove_person(lead_id, user_id, role, current_user)
