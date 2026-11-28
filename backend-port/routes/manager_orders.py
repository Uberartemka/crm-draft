"""Заказы менеджера по лиду. Справочная копия backend/routes/manager_orders.py из crmks."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field

from auth_deps import get_current_user
from services import manager_orders

router = APIRouter(tags=["manager-orders"])
_ROLES = ("admin", "manager", "sales_head")


class ItemIn(BaseModel):
    name: str = ""
    article: str = ""
    qty: float = 1
    price: float = 0


class CreateIn(BaseModel):
    lead_id: int
    customer_name: str = ""
    email: str = ""
    phone: str = ""
    inn: str = ""
    comment: str = ""
    payment_days: int | None = None
    kind: str = "invoice"
    items: list[ItemIn] = Field(default_factory=list)


class PatchIn(BaseModel):
    paid: bool | None = None
    payment_days: int | None = None
    customer_name: str | None = None
    inn: str | None = None
    phone: str | None = None
    comment: str | None = None
    items: list[ItemIn] | None = None


def _staff(user: dict) -> None:
    if user.get("role") not in _ROLES:
        raise HTTPException(status_code=403, detail="Нет доступа к заказам")


@router.get("/api/manager-orders")
def list_manager_orders(lead_id: int | None = None, current_user: dict = Depends(get_current_user)) -> list[dict]:
    _staff(current_user)
    return manager_orders.list_orders(lead_id)
