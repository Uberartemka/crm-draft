"""Цена КП с доставкой и маржа без неё.

Надбавка одной и той же на каждую единицу: доставка / общее количество.
Цена клиенту = база + надбавка. Сумма надбавок равна сумме доставки.
База — цена позиции после скидок, до доставки.

Маржа = (база − закупка) × количество. Надбавка в маржу, процент и итог не входит.
Нет закупочной цены (пусто, null) — строка остаётся в КП с ценой клиенту,
но в счётчик маржи не попадает. Ноль, если он записан, — настоящая закупка.
"""
from __future__ import annotations

from decimal import Decimal
from typing import Any, Optional


def dec(value: Any) -> Decimal:
    if isinstance(value, Decimal):
        return value
    return Decimal(str(value))


def purchase_or_none(value: Any) -> Optional[Decimal]:
    if value is None:
        return None
    if isinstance(value, str) and not value.strip():
        return None
    return dec(value)


def goods_unit(price_final: Any, discount_pct: Any = 0) -> Decimal:
    return dec(price_final) * (1 - dec(discount_pct or 0) / 100)


def unit_addon(delivery: Any, total_qty: Any) -> Decimal:
    qty = dec(total_qty or 0)
    amount = dec(delivery or 0)
    if qty <= 0 or amount <= 0:
        return Decimal(0)
    return amount / qty


def client_unit(base: Any, addon: Any) -> Decimal:
    return dec(base) + dec(addon)


def line_margin(base: Any, purchase: Any, qty: Any) -> Optional[Decimal]:
    cost = purchase_or_none(purchase)
    if cost is None:
        return None
    return (dec(base) - cost) * dec(qty)


def price_quote(lines: list[dict], delivery: Any = 0, discount_pct: Any = 0) -> dict:
    prepared = []
    total_qty = Decimal(0)
    for line in lines:
        qty = dec(line.get("qty") or 0)
        base = goods_unit(line.get("price_final") or 0, discount_pct)
        total_qty += qty
        prepared.append({
            "qty": qty,
            "base": base,
            "purchase": purchase_or_none(line.get("purchase")),
        })
    addon = unit_addon(delivery, total_qty)
    margin = Decimal(0)
    revenue = Decimal(0)
    counted = 0
    goods = Decimal(0)
    out = []
    for line in prepared:
        unit = client_unit(line["base"], addon)
        row_margin = line_margin(line["base"], line["purchase"], line["qty"])
        if row_margin is not None:
            margin += row_margin
            revenue += line["base"] * line["qty"]
            counted += 1
        goods += line["base"] * line["qty"]
        out.append({
            "qty": line["qty"],
            "base": line["base"],
            "addon": addon,
            "purchase": line["purchase"],
            "client_unit": unit,
            "client_sum": unit * line["qty"],
            "margin": row_margin,
        })
    amount = dec(delivery or 0)
    client_total = goods + (amount if total_qty > 0 and amount > 0 else Decimal(0))
    pct = None
    if counted and revenue != 0:
        pct = margin / revenue * 100
    return {
        "addon": addon,
        "lines": out,
        "client_total": client_total,
        "margin": margin if counted else None,
        "margin_pct": pct,
        "counted": counted,
        "skipped": len(prepared) - counted,
    }


def effective_purchase(stored: Any, catalog_cost: Any) -> Optional[float]:
    chosen = stored if stored is not None else catalog_cost
    cost = purchase_or_none(chosen)
    if cost is None:
        return None
    return float(cost)
