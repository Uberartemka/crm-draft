from __future__ import annotations

from typing import Optional

from pydantic import BaseModel, model_validator


class LeadOut(BaseModel):
    id: int
    name: str
    category: Optional[str]
    city: Optional[str]
    contacts: Optional[str]
    need_description: Optional[str]
    query: Optional[str]
    region: Optional[str]
    status: str
    assigned_to: Optional[int]
    assigned_name: Optional[str]
    call_count: int
    created_at: Optional[str]


class LeadAssign(BaseModel):
    user_id: Optional[int]


class LeadStatusUpdate(BaseModel):
    status: str


class PatchLeadRequest(BaseModel):
    # Whitelist fields that are allowed for PATCH /api/leads/{lead_id}
    name: Optional[str] = None
    category: Optional[str] = None
    city: Optional[str] = None
    contacts: Optional[str] = None
    need_description: Optional[str] = None
    query: Optional[str] = None
    region: Optional[str] = None
    status: Optional[str] = None
    # договорной хозяйство (переехало из задач, миграция 023)
    is_contract: Optional[bool] = None
    contract_signed: Optional[bool] = None
    contract_requisites: Optional[str] = None
    # воронка/холдинги (миграция 028)
    holding: Optional[str] = None
    reject_reason: Optional[str] = None
    contract_signed_at: Optional[str] = None
    shipments: Optional[int] = None
    # напоминалка менеджера (миграция 032) — без поля в схеме PATCH отдавал
    # 422 extra_forbidden: роут его ждал, а pydantic с extra=forbid резал
    next_communication_at: Optional[str] = None
    # встреча или звонок — вместе с датой уезжает в календарь
    next_communication_kind: Optional[str] = None
    # действующая база (миграция 036): стадия канбана «Действующие» +
    # обязательные поля заказа поставщику и способа доставки
    active_stage: Optional[str] = None
    supplier_name: Optional[str] = None
    supplier_deadline: Optional[str] = None
    delivery_method: Optional[str] = None
    transport_company: Optional[str] = None
    # «На развитие» — акцент внимания по действующей базе (миграция 044)
    dev_focus: Optional[bool] = None
    # ИНН — ключ связи с 1С/DaData (миграция 048)
    inn: Optional[str] = None
    # официальное название и КПП (миграция 082). Рабочее имя — это name.
    legal_name: Optional[str] = None
    kpp: Optional[str] = None

    class Config:
        extra = "forbid"

    @model_validator(mode="after")
    def validate_not_empty(self) -> "PatchLeadRequest":
        fields = (
            self.name,
            self.category,
            self.city,
            self.contacts,
            self.need_description,
            self.query,
            self.region,
            self.status,
            self.is_contract,
            self.contract_signed,
            self.contract_requisites,
            self.holding,
            self.reject_reason,
            self.contract_signed_at,
            self.shipments,
            self.next_communication_at,
            self.active_stage,
            self.supplier_name,
            self.supplier_deadline,
            self.delivery_method,
            self.transport_company,
            self.dev_focus,
            self.inn,
            self.legal_name,
            self.kpp,
        )
        if all(v is None for v in fields):
            raise ValueError("At least one field must be provided")
        return self
