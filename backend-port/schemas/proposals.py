from __future__ import annotations

from typing import Optional

from pydantic import BaseModel


class ProposalInput(BaseModel):
    client_id: Optional[int] = None  # null = ручной клиент (manual_*)
    lead_id: Optional[int] = None    # КП из лида (миграция 050)
    title: Optional[str] = ""
    discount_global: int = 0
    manual_client_name: Optional[str] = ""
    manual_client_email: Optional[str] = ""
    manual_client_requisites: Optional[str] = ""
    anonymous: bool = False  # обезличенное КП (без бренда)
    doc_type: str = "kp"     # kp | invoice | both (спека п.5: чаще счёт)


class ProposalClientInput(BaseModel):
    lead_id: Optional[int] = None
    manual_client_name: Optional[str] = ""
    manual_client_email: Optional[str] = ""
    manual_client_requisites: Optional[str] = ""
    anonymous: bool = False


class ProposalItemInput(BaseModel):
    sku_id: Optional[int] = None  # null = ручная позиция
    qty: int = 1
    discount_item: int = 0
    manual_name: Optional[str] = ""   # название для ручной позиции
    manual_price: Optional[float] = 0  # цена за единицу
    nomen_guid: Optional[str] = ""     # guid номенклатуры 1С, если строка из зеркала


class SendEmailInput(BaseModel):
    recipient_email: Optional[str] = None
    subject: Optional[str] = "Коммерческое предложение"


class DiscountInput(BaseModel):
    discount_global: int = 0


class DeliveryInput(BaseModel):
    delivery_sum: float = 0


class ShipmentChoiceInput(BaseModel):
    seller_kind: str = "ooo"          # ip | ooo
    delivery_method: str = ""         # самовывоз | доставка
    transport_company: str = ""
    delivery_term: str = ""           # срок поставки на бланке, свободный текст
    payment_terms: str = ""           # prepay | postpay, пусто — старая строка бланка


class PurchaseInput(BaseModel):
    purchase_price: Optional[float] = None
