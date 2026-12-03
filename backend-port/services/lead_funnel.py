"""Колонка нового лида — сохранённый status. Факты её не переставляют."""
from __future__ import annotations

from datetime import datetime

from db import q

PARK_NEW = frozenset({"отказ", "тендер", "долгий ящик"})
ACTIVE = "действующий"
ORDER = ("новый", "целевой", "встреча", "договор", "отгружен")
BEFORE_KP = frozenset({"база", "взаимодействие", "заявка"})


def column_for(*, call: bool, meeting: bool, signed: bool, shipments: int) -> str:
    column = "новый"
    if call:
        column = "целевой"
    if meeting:
        column = "встреча"
    if signed:
        column = "договор"
    if shipments >= 1:
        column = "отгружен"
    return column


def resolve(current: str, *, call: bool, meeting: bool, signed: bool, shipments: int) -> str:
    if current in PARK_NEW or current == ACTIVE or current not in ORDER:
        return current
    target = column_for(call=call, meeting=meeting, signed=signed, shipments=shipments)
    if ORDER.index(target) < ORDER.index(current):
        return current
    return target


def apply_new_funnel(cursor, lead_id: int) -> str:
    cursor.execute(
        q("SELECT COALESCE(status, 'новый') FROM parsed_leads WHERE id = %s"),
        (lead_id,),
    )
    row = cursor.fetchone()
    if not row:
        return ""
    return row[0] or "новый"


def advance_active_after_proposal(cursor, proposal_id: int) -> None:
    cursor.execute(q("SELECT lead_id FROM proposals WHERE id = %s"), (proposal_id,))
    row = cursor.fetchone()
    lead_id = row[0] if row else None
    if not lead_id:
        return
    cursor.execute(
        q("SELECT status, COALESCE(active_stage, 'база') FROM parsed_leads WHERE id = %s"),
        (lead_id,),
    )
    lead = cursor.fetchone()
    if not lead or lead[0] != ACTIVE or lead[1] not in BEFORE_KP:
        return
    cursor.execute(
        q("UPDATE parsed_leads SET active_stage = 'кп', updated_at = %s WHERE id = %s"),
        (datetime.now().isoformat(), lead_id),
    )
