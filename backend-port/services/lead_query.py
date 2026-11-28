"""Поиск компании на «Умном КП» и на доске лидов.

Ищем рабочее название, официальное (ЕГРЮЛ), ИНН и текст заявки —
фрагментом, без точного совпадения. Район сюда не входит:
его выбирают во втором списке фильтра области.
"""
from __future__ import annotations

import re

from services.nomen_query import fold_text, search_tokens

_FIELDS = ("name", "legal_name", "inn", "query")


def norm_party_name(name: str) -> str:
    """Нижний регистр, без кавычек и без ООО/ИП. Обособки не схлопываются."""
    n = (name or "").lower()
    n = re.sub(r"\b(ооо|ип|кфх|ао|зао|пао|оао|нао)\b", "", n)
    n = re.sub(r"[^0-9a-zа-яё]", "", n)
    return n


def names_collide(candidate: str, working: str, official: str = "") -> bool:
    """Одно и то же юрлицо: кличка или официальное совпали с тем, что вводят."""
    n = norm_party_name(candidate)
    if not n:
        return False
    return n in {norm_party_name(working), norm_party_name(official)} - {""}


def inn_key(value: str) -> str:
    """10 или 12 цифр. Пробелы и дефисы не делают ИНН другим."""
    digits = re.sub(r"\D", "", value or "")
    return digits if len(digits) in (10, 12) else ""


def kpp_same_party(existing: str, incoming: str) -> bool:
    """Пустой КПП не отличает обособку. Два разных девятизначных — разные карточки."""
    a = re.sub(r"\D", "", existing or "")
    b = re.sub(r"\D", "", incoming or "")
    if len(a) == 9 and len(b) == 9 and a != b:
        return False
    return True


def lead_matches(query: str, row: dict) -> bool:
    tokens = search_tokens(query)
    if not tokens:
        return True
    hay = []
    for key in _FIELDS:
        text = fold_text(row.get(key)).strip()
        if text:
            hay.append(text)
    return all(any(token in part for part in hay) for token in tokens)


def lead_sql(query: str) -> tuple[str, list[str]]:
    tokens = search_tokens(query)
    if not tokens:
        return "", []
    groups: list[str] = []
    params: list[str] = []
    for token in tokens:
        ors = " OR ".join(
            f"replace(replace(COALESCE(l.{col}, ''), 'ё', 'е'), 'Ё', 'Е') ILIKE %s"
            for col in _FIELDS
        )
        groups.append(f"({ors})")
        params.extend([f"%{token}%"] * len(_FIELDS))
    return " AND " + " AND ".join(groups), params
