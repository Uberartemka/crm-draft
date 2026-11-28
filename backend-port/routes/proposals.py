from __future__ import annotations

import logging
import os
from datetime import datetime, timedelta
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from fastapi.responses import FileResponse, HTMLResponse
from jinja2 import Environment, FileSystemLoader

from auth_deps import get_current_user, get_staff_user
from db import get_db, q
from schemas.proposals import (
    DeliveryInput,
    DiscountInput,
    ProposalClientInput,
    ProposalInput,
    ProposalItemInput,
    PurchaseInput,
    SendEmailInput,
    ShipmentChoiceInput,
)
from services.email_service import send_proposal_email as send_proposal_email_service
from services.kp_pricing import effective_purchase
from services.proposal_service import column_exists, read_ship_choice, recalc_proposal_total
from services.public_links import proposal_token, token_matches
from services.queue_service import get_queue_manager
from utils.db_utils import get_last_id

logger = logging.getLogger("HHB_B2B")

router = APIRouter(tags=["proposals"])

_TEMPLATE_DIR = os.path.join(os.path.dirname(__file__), "..", "templates")
jinja_env = Environment(loader=FileSystemLoader(_TEMPLATE_DIR))


def _get_optional_qm() -> Any | None:
    try:
        return get_queue_manager()
    except HTTPException:
        return None


@router.post("/api/proposals")
def create_proposal(
    data: ProposalInput, current_user: dict = Depends(get_staff_user)
) -> dict[str, Any]:
    now = datetime.now().isoformat()
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute(
        q("""
        INSERT INTO proposals (client_id, lead_id, created_by, title, total_amount, discount_global, status,
                               manual_client_name, manual_client_email, manual_client_requisites, anonymous,
                               doc_type, created_at, updated_at)
        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING id
        """),
        (data.client_id, data.lead_id, current_user["id"], data.title or f"КП от {now[:10]}", 0, data.discount_global, "draft",
         data.manual_client_name or "", data.manual_client_email or "",
         data.manual_client_requisites or "", data.anonymous,
         data.doc_type if data.doc_type in ("kp", "invoice", "both") else "kp", now, now),
    )
    proposal_id = get_last_id(cursor)
    if data.doc_type in ("invoice", "both"):
        from services.invoice_service import remember_invoice_issued
        from services.realization import record_realization

        remember_invoice_issued(cursor, proposal_id)

        record_realization(
            cursor,
            external_id=f"CRM-INV-{proposal_id}",
            lead_id=data.lead_id,
            number=f"СЧ-{proposal_id}",
            partner_name=(data.manual_client_name or "")[:300],
            origin="crm",
        )
    cursor.execute("SELECT COUNT(*) FROM proposals")
    seq_num = cursor.fetchone()[0]
    conn.commit()
    conn.close()
    logger.info(
        f"[Proposal] Создано КП #{proposal_id} (seq: {seq_num}) для клиента {data.client_id} user={current_user['id']}"
    )
    return {"status": "created", "proposal_id": proposal_id, "seq_num": seq_num}


@router.get("/api/proposals")
def list_proposals(_user: dict = Depends(get_staff_user)) -> list[dict[str, Any]]:
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute(
        """
        SELECT p.id, p.client_id,
               COALESCE(pl.name, c.name, p.manual_client_name, '') as client_name,
               p.lead_id, p.title, p.total_amount,
               p.discount_global, p.status, p.email_sent, p.created_at,
               ROW_NUMBER() OVER (ORDER BY p.id) as seq_num,
               COALESCE(pl.legal_name, ''), p.public_token
        FROM proposals p
        LEFT JOIN clients c ON c.id = p.client_id
        LEFT JOIN parsed_leads pl ON pl.id = p.lead_id
        ORDER BY p.id DESC
        """
    )
    rows = cursor.fetchall()
    conn.close()
    return [
        {
            "id": r[0],
            "client_id": r[1],
            "client_name": r[2],
            "lead_id": r[3],
            "title": r[4],
            "total_amount": float(r[5]) if r[5] else 0,
            "discount_global": r[6],
            "status": r[7],
            "email_sent": r[8],
            "created_at": r[9],
            "seq_num": r[10],
            "legal_name": r[11] or "",
            "public_token": r[12] or "",
        }
        for r in rows
    ]


@router.get("/api/proposals/{proposal_id}")
def get_proposal(proposal_id: int, _user: dict = Depends(get_staff_user)) -> dict[str, Any]:
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute(
        q("""
        SELECT sub.id, sub.client_id, sub.client_name, sub.email, sub.title, sub.total_amount, sub.discount_global,
               sub.status, sub.email_sent, sub.created_at, sub.seq_num
        FROM (
            SELECT p.id, p.client_id, c.name as client_name, c.email, p.title, p.total_amount, p.discount_global,
                   p.status, p.email_sent, p.created_at,
                   ROW_NUMBER() OVER (ORDER BY p.id) as seq_num
            FROM proposals p LEFT JOIN clients c ON p.client_id = c.id
        ) sub
        WHERE sub.id = %s
        """),
        (proposal_id,),
    )
    row = cursor.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="КП не найдено.")

    proposal = {
        "id": row[0],
        "client_id": row[1],
        "client_name": row[2],
        "client_email": row[3],
        "title": row[4],
        "total_amount": float(row[5]) if row[5] else 0,
        "discount_global": row[6],
        "status": row[7],
        "email_sent": row[8],
        "created_at": row[9],
        "seq_num": row[10],
        "anonymous": False,  # default, перезаписывается ниже
    }

    # клиент черновика: лид, ручные поля, обезличенное — форма открывается с ними
    cursor.execute(
        q("""SELECT p.anonymous, p.manual_client_name, p.manual_client_email,
                    p.manual_client_requisites, p.lead_id, l.name, l.legal_name
             FROM proposals p LEFT JOIN parsed_leads l ON l.id = p.lead_id
             WHERE p.id = %s"""),
        (proposal_id,),
    )
    arow = cursor.fetchone()
    if arow:
        proposal["anonymous"] = bool(arow[0])
        if arow[1]:
            proposal["client_name"] = arow[1]
        proposal["manual_client_name"] = arow[1] or ""
        proposal["manual_client_email"] = arow[2] or ""
        proposal["manual_client_requisites"] = arow[3] or ""
        proposal["lead_id"] = arow[4]
        proposal["lead_name"] = arow[5] or ""
        proposal["legal_name"] = arow[6] or ""

    has_purchase = column_exists(cursor, "proposal_items", "purchase_price")
    cursor.execute("SELECT to_regclass('public.nomen_1c')")
    has_nomen = bool(cursor.fetchone()[0])
    purchase_sql = "pi.purchase_price" if has_purchase else "NULL"
    cost_sql = "n.cost" if has_nomen else "NULL"
    nomen_join = (
        "LEFT JOIN nomen_1c n ON pi.nomen_guid <> '' AND n.guid::text = pi.nomen_guid"
        if has_nomen else ""
    )
    cursor.execute(
        q(f"""
        SELECT pi.id, pi.sku_id,
               COALESCE(NULLIF(pi.manual_name, ''), p.code) as display_code,
               COALESCE(NULLIF(pi.manual_name, ''), p.name), b.name,
               pi.qty, pi.price_base, pi.discount_item, pi.price_final, pi.nomen_guid,
               {purchase_sql}, {cost_sql}
        FROM proposal_items pi
                LEFT JOIN products p ON pi.sku_id = p.id
                LEFT JOIN brands b ON b.id = p.brand_id
                {nomen_join}
        WHERE pi.proposal_id = %s
        """),
        (proposal_id,),
    )

    items: list[dict[str, Any]] = []
    for r in cursor.fetchall():
        items.append(
            {
                "id": r[0],
                "sku_id": r[1],
                "sku": r[2],
                "type": r[3],
                "brand": r[4],
                "qty": r[5],
                "price_base": float(r[6]) if r[6] else 0,
                "discount_item": r[7],
                "price_final": float(r[8]) if r[8] else 0,
                "nomen_guid": r[9] or "",
                "purchase_price": effective_purchase(r[10], r[11]),
            }
        )

    proposal["items"] = items
    cursor.execute(q("SELECT doc_type FROM proposals WHERE id = %s"), (proposal_id,))
    dtype = cursor.fetchone()
    proposal["doc_type"] = dtype[0] if dtype else "kp"
    proposal.update(read_ship_choice(cursor, proposal_id))
    proposal["delivery_sum"] = 0.0
    if column_exists(cursor, "proposals", "delivery_sum"):
        cursor.execute(q("SELECT COALESCE(delivery_sum, 0) FROM proposals WHERE id = %s"), (proposal_id,))
        drow = cursor.fetchone()
        proposal["delivery_sum"] = float(drow[0] or 0) if drow else 0.0
    cursor.execute(
        q("SELECT posted FROM lead_shipments_1c WHERE external_id = %s"),
        (f"CRM-INV-{proposal_id}",),
    )
    posted_row = cursor.fetchone()
    proposal["posted"] = bool(posted_row and posted_row[0])
    proposal["public_token"] = proposal_token(cursor, proposal_id) or ""
    conn.close()
    return proposal


def _require_public_token(proposal_id: int, token: str | None) -> None:
    conn = get_db()
    try:
        ok = token_matches(conn.cursor(), proposal_id, token)
    finally:
        conn.close()
    if not ok:
        raise HTTPException(status_code=404, detail="КП не найдено.")


def _pdf_filename(proposal_id: int) -> str:
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute(q("SELECT doc_type FROM proposals WHERE id = %s"), (proposal_id,))
    row = cursor.fetchone()
    conn.close()
    kind = row[0] if row else "kp"
    if kind == "invoice":
        return f"Invoice_HHB_{proposal_id}.pdf"
    if kind == "both":
        return f"Invoice_KP_HHB_{proposal_id}.pdf"
    return f"KP_HHB_{proposal_id}.pdf"


def _save_doc_type(proposal_id: int, doc: str) -> str:
    """Запомнить выбранную форму, чтобы печать и PDF не откатывались на КП."""
    chosen = doc if doc in ("kp", "invoice", "both") else "kp"
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute(
        q("UPDATE proposals SET doc_type = %s, updated_at = %s WHERE id = %s"),
        (chosen, datetime.now().isoformat(), proposal_id),
    )
    if chosen in ("invoice", "both"):
        from services.invoice_service import remember_invoice_issued

        remember_invoice_issued(cursor, proposal_id)
    conn.commit()
    conn.close()
    return chosen


@router.put("/api/proposals/{proposal_id}/doc-type")
def set_proposal_doc_type(
    proposal_id: int, doc: str, current_user: dict = Depends(get_staff_user),
) -> dict[str, Any]:
    return {"proposal_id": proposal_id, "doc_type": _save_doc_type(proposal_id, doc)}


@router.get("/kp/{proposal_id}", response_class=HTMLResponse)
def render_proposal_public(proposal_id: int, doc: str | None = None, t: str | None = None) -> str:
    """Публичная страница КП/счёта (без auth, по токену ?t=). Без ?doc= берётся
    сохранённый тип. «Счёт + КП» без явного ?doc=both открывает только счёт."""
    from services.invoice_service import load_proposal_for_invoice, render_documents

    conn = get_db()
    cursor = conn.cursor()
    if not token_matches(cursor, proposal_id, t):
        conn.close()
        raise HTTPException(status_code=404, detail="КП не найдено.")
    try:
        proposal, items = load_proposal_for_invoice(cursor, proposal_id)
    except ValueError as e:
        conn.close()
        return f"<html><body><h1>{e}</h1></body></html>"
    conn.close()
    saved = proposal.get("doc_type") or "kp"
    if doc in ("kp", "invoice", "both"):
        chosen = doc
    else:
        # Сохранённое «счёт + КП» без явного ?doc= открывало оба бланка сразу.
        chosen = "invoice" if saved == "both" else saved
    return render_documents(proposal, items, chosen)


@router.post("/api/proposals/{proposal_id}/pdf/generate")
async def request_pdf_generation(
    proposal_id: int,
    request: Request,
    doc: str | None = None,
    current_user: dict = Depends(get_staff_user),
) -> dict[str, Any]:
    """
    Асинхронная генерация PDF через очередь.
    Возвращает job_id, клиент сам опрашивает status и скачивает готовый файл.
    """
    from services.pdf_service import set_pdf_job_id

    qm = get_queue_manager()
    base_url = str(request.base_url).rstrip("/")

    saved = _save_doc_type(proposal_id, doc) if doc else None
    job_id = qm.add_task(
        "generate_pdf",
        {"proposal_id": proposal_id, "base_url": base_url, "doc": saved},
        max_retries=2,
    )

    # job_id => proposal_id mapping для статуса/скачивания
    set_pdf_job_id(proposal_id=proposal_id, job_id=job_id)

    return {"job_id": job_id, "status": "queued"}


@router.get("/api/proposals/{proposal_id}/pdf/status")
async def get_pdf_status(proposal_id: int, _user: dict = Depends(get_staff_user)) -> dict[str, Any]:
    """
    Статус PDF генерации:
    - pending: задача не готова
    - ready: можно скачивать
    - failed: ошибка (если исчерпаны попытки)
    """
    from services.pdf_service import get_pdf_job_id, get_pdf_result_path

    path = get_pdf_result_path(proposal_id)
    if path:
        conn = get_db()
        try:
            token = proposal_token(conn.cursor(), proposal_id) or ""
        finally:
            conn.close()
        return {"status": "ready", "download_url": f"/api/proposals/{proposal_id}/pdf/download?t={token}"}

    job_id = get_pdf_job_id(proposal_id)
    if not job_id:
        return {"status": "pending"}

    qm = _get_optional_qm()
    if qm is None:
        return {"status": "pending"}

    job_status = qm.get_task_status(job_id)
    if not job_status:
        return {"status": "pending"}

    status = job_status.get("status")
    if status == "failed":
        return {"status": "failed", "error": job_status.get("error_message")}

    if status == "completed":
        # completed, но файл/путь еще не записан: считаем pending
        return {"status": "pending"}

    return {"status": status or "pending"}


@router.get("/api/proposals/{proposal_id}/pdf/download")
async def download_pdf(proposal_id: int, t: str | None = None) -> FileResponse:
    """Открывается window.open без заголовка авторизации — пускаем по токену КП."""
    from services.pdf_service import get_pdf_result_path

    _require_public_token(proposal_id, t)
    path = get_pdf_result_path(proposal_id)
    if not path or not os.path.exists(path):
        raise HTTPException(status_code=404, detail="PDF не готов")

    return FileResponse(
        path,
        media_type="application/pdf",
        filename=_pdf_filename(proposal_id),
        background=None,
    )


# Backward compatibility: старый sync endpoint больше не генерирует PDF.
@router.get("/api/proposals/{proposal_id}/pdf")
async def download_proposal_pdf_deprecated(proposal_id: int) -> dict[str, Any]:
    raise HTTPException(
        status_code=410,
        detail="Use POST /api/proposals/{id}/pdf/generate then poll GET /api/proposals/{id}/pdf/status and GET /api/proposals/{id}/pdf/download",
    )


@router.post("/api/proposals/{proposal_id}/items")
def add_proposal_item(proposal_id: int, data: ProposalItemInput, _user: dict = Depends(get_staff_user)) -> dict[str, Any]:
    conn = get_db()
    cursor = conn.cursor()

    if data.sku_id is not None:
        # позиция из каталога
        cursor.execute(q("SELECT price_new FROM products WHERE id = %s"), (data.sku_id,))
        row = cursor.fetchone()
        if not row:
            conn.close()
            raise HTTPException(status_code=404, detail="SKU не найден.")
        price_base = float(row[0])
        manual_name, manual_price = "", 0
    else:
        # РУЧНАЯ позиция: название и цена вбиваются менеджером
        if not (data.manual_name or "").strip():
            conn.close()
            raise HTTPException(status_code=400, detail="Укажите название позиции")
        price_base = float(data.manual_price or 0)
        manual_name = data.manual_name.strip()[:300]
        manual_price = price_base

    price_final = price_base * (1 - data.discount_item / 100)
    nomen_guid = (data.nomen_guid or "").strip()
    purchase = _catalog_cost(cursor, nomen_guid)

    if column_exists(cursor, "proposal_items", "purchase_price"):
        cursor.execute(
            q("""
            INSERT INTO proposal_items (proposal_id, sku_id, qty, price_base, discount_item, price_final,
                                        manual_name, manual_price, nomen_guid, purchase_price)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING id
            """),
            (proposal_id, data.sku_id, data.qty, price_base, data.discount_item, price_final,
             manual_name, manual_price, nomen_guid, purchase),
        )
    else:
        cursor.execute(
            q("""
            INSERT INTO proposal_items (proposal_id, sku_id, qty, price_base, discount_item, price_final,
                                        manual_name, manual_price, nomen_guid)
            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING id
            """),
            (proposal_id, data.sku_id, data.qty, price_base, data.discount_item, price_final,
             manual_name, manual_price, nomen_guid),
        )

    item_id = get_last_id(cursor)
    from services.realization import sync_invoice

    sync_invoice(cursor, proposal_id)
    conn.commit()
    conn.close()
    recalc_proposal_total(proposal_id)
    logger.info(f"[Proposal] В КП #{proposal_id} добавлена позиция #{item_id} (SKU {data.sku_id})")
    return {"status": "added", "item_id": item_id}


@router.put("/api/proposals/{proposal_id}/items/{item_id}")
def update_proposal_item(
    proposal_id: int, item_id: int, data: ProposalItemInput, _user: dict = Depends(get_staff_user),
) -> dict[str, Any]:
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute(
        q("SELECT price_base FROM proposal_items WHERE id = %s AND proposal_id = %s"),
        (item_id, proposal_id),
    )
    row = cursor.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Позиция не найдена.")

    price_base = float(row[0])
    sets = ["qty = %s", "discount_item = %s"]
    args: list[Any] = [data.qty, data.discount_item]
    if data.manual_price and float(data.manual_price) > 0:
        price_base = float(data.manual_price)
        sets.extend(["price_base = %s", "manual_price = %s"])
        args.extend([price_base, price_base])
    if (data.manual_name or "").strip():
        sets.append("manual_name = %s")
        args.append(data.manual_name.strip()[:300])
    price_final = price_base * (1 - data.discount_item / 100)
    sets.append("price_final = %s")
    args.append(price_final)
    args.append(item_id)
    cursor.execute(
        q(f"UPDATE proposal_items SET {', '.join(sets)} WHERE id = %s"),
        tuple(args),
    )
    from services.realization import sync_invoice

    sync_invoice(cursor, proposal_id)
    conn.commit()
    conn.close()
    recalc_proposal_total(proposal_id)
    return {"status": "updated", "item_id": item_id}


@router.delete("/api/proposals/{proposal_id}/items/{item_id}")
def delete_proposal_item(proposal_id: int, item_id: int, _user: dict = Depends(get_staff_user)) -> dict[str, Any]:
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute(
        q("DELETE FROM proposal_items WHERE id = %s AND proposal_id = %s"),
        (item_id, proposal_id),
    )
    from services.realization import sync_invoice

    sync_invoice(cursor, proposal_id)
    conn.commit()
    conn.close()
    recalc_proposal_total(proposal_id)
    logger.info(f"[Proposal] Из КП #{proposal_id} удалена позиция #{item_id}")
    return {"status": "deleted", "item_id": item_id}


@router.delete("/api/proposals/{proposal_id}")
def delete_proposal(proposal_id: int, _user: dict = Depends(get_staff_user)) -> dict[str, Any]:
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute(q("DELETE FROM proposal_items WHERE proposal_id = %s"), (proposal_id,))
    cursor.execute(q("DELETE FROM proposals WHERE id = %s"), (proposal_id,))
    conn.commit()
    conn.close()
    logger.info(f"[Proposal] Удалено КП #{proposal_id}")
    return {"status": "deleted", "proposal_id": proposal_id}


def _catalog_cost(cursor, nomen_guid: str):
    """Закупка из зеркала 1С. NULL остаётся NULL, записанный 0 не подменяется."""
    if not nomen_guid:
        return None
    cursor.execute("SELECT to_regclass('public.nomen_1c')")
    if not cursor.fetchone()[0]:
        return None
    cursor.execute(
        q("SELECT cost FROM nomen_1c WHERE guid::text = %s"),
        (nomen_guid,),
    )
    row = cursor.fetchone()
    if not row or row[0] is None:
        return None
    return row[0]


@router.post("/api/proposals/{proposal_id}/delivery")
def set_proposal_delivery(proposal_id: int, data: DeliveryInput, _user: dict = Depends(get_staff_user)) -> dict[str, Any]:
    """Сумма доставки клиенту. В номенклатуру не пишется: её разложат в цены строк."""
    amount = max(0.0, float(data.delivery_sum or 0))
    conn = get_db()
    cursor = conn.cursor()
    if not column_exists(cursor, "proposals", "delivery_sum"):
        conn.close()
        raise HTTPException(status_code=500, detail="Колонка доставки ещё не создана")
    cursor.execute(
        q("UPDATE proposals SET delivery_sum = %s, updated_at = %s WHERE id = %s"),
        (amount, datetime.now().isoformat(), proposal_id),
    )
    if cursor.rowcount == 0:
        conn.close()
        raise HTTPException(status_code=404, detail="КП не найдено")
    conn.commit()
    conn.close()
    recalc_proposal_total(proposal_id)
    return {"status": "updated", "delivery_sum": amount}


_SHIP_METHODS = ("самовывоз", "служба доставки")


@router.post("/api/proposals/{proposal_id}/shipment-choice")
def set_shipment_choice(
    proposal_id: int,
    data: ShipmentChoiceInput,
    current_user: dict = Depends(get_staff_user),
) -> dict[str, Any]:
    """Юрлицо бланка (ИП или ООО) и способ доставки. Печать берёт это из документа."""
    kind = data.seller_kind if data.seller_kind in ("ip", "ooo") else ""
    raw = data.delivery_method
    method = "служба доставки" if raw == "доставка" else raw
    method = method if method in _SHIP_METHODS else ""
    if not kind or not method:
        raise HTTPException(status_code=400, detail="Выберите юрлицо и способ доставки")
    term = " ".join((data.delivery_term or "").split())[:200]
    pay = (data.payment_terms or "").strip()
    if pay not in ("", "prepay", "postpay"):
        raise HTTPException(status_code=400, detail="Оплата: предоплата или постоплата")
    conn = get_db()
    cursor = conn.cursor()
    if not column_exists(cursor, "proposals", "seller_kind"):
        conn.close()
        raise HTTPException(status_code=500, detail="Колонки доставки ещё не созданы")
    sets = [
        "seller_kind = %s",
        "delivery_method = %s",
        "transport_company = %s",
    ]
    params: list[Any] = [kind, method, ""]
    if column_exists(cursor, "proposals", "delivery_term"):
        sets.append("delivery_term = %s")
        params.append(term)
    if column_exists(cursor, "proposals", "payment_terms"):
        sets.append("payment_terms = %s")
        params.append(pay)
    sets.append("updated_at = %s")
    params.extend([datetime.now().isoformat(), proposal_id])
    cursor.execute(
        q(f"UPDATE proposals SET {', '.join(sets)} WHERE id = %s"),
        tuple(params),
    )
    conn.commit()
    conn.close()
    return {
        "status": "updated",
        "seller_kind": kind,
        "delivery_method": method,
        "transport_company": "",
        "delivery_term": term,
        "payment_terms": pay,
    }


@router.put("/api/proposals/{proposal_id}/items/{item_id}/purchase")
def set_item_purchase(
    proposal_id: int, item_id: int, data: PurchaseInput, _user: dict = Depends(get_staff_user),
) -> dict[str, Any]:
    """Закупка строки. null — цены нет, строка не входит в маржу. 0 — записанный ноль."""
    conn = get_db()
    cursor = conn.cursor()
    if not column_exists(cursor, "proposal_items", "purchase_price"):
        conn.close()
        raise HTTPException(status_code=500, detail="Колонка закупки ещё не создана")
    cursor.execute(
        q("""UPDATE proposal_items SET purchase_price = %s
             WHERE id = %s AND proposal_id = %s"""),
        (data.purchase_price, item_id, proposal_id),
    )
    if cursor.rowcount == 0:
        conn.close()
        raise HTTPException(status_code=404, detail="Позиция не найдена.")
    conn.commit()
    conn.close()
    return {
        "status": "updated",
        "item_id": item_id,
        "purchase_price": data.purchase_price,
    }


@router.put("/api/proposals/{proposal_id}/client")
def set_proposal_client(
    proposal_id: int,
    data: ProposalClientInput,
    current_user: dict = Depends(get_staff_user),
) -> dict[str, Any]:
    """Компания черновика: лид, ручной клиент, обезличенное. Отправленное и проведённое не меняем."""
    conn = get_db()
    try:
        cursor = conn.cursor()
        cursor.execute(
            q("""SELECT status, lead_id, client_id, COALESCE(manual_client_name, '')
                 FROM proposals WHERE id = %s"""),
            (proposal_id,),
        )
        row = cursor.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="КП не найдено")
        empty_client = not row[1] and not row[2] and not str(row[3] or "").strip()
        if row[0] != "draft" and not empty_client:
            raise HTTPException(status_code=409, detail="КП уже отправлено, клиента не меняем")
        ext = f"CRM-INV-{proposal_id}"
        cursor.execute(q("SELECT posted FROM lead_shipments_1c WHERE external_id = %s"), (ext,))
        posted = cursor.fetchone()
        if posted and posted[0]:
            raise HTTPException(status_code=409, detail="Счёт проведён, клиента не меняем")
        name = (data.manual_client_name or "").strip()
        cursor.execute(
            q("""UPDATE proposals
                 SET lead_id = %s, manual_client_name = %s, manual_client_email = %s,
                     manual_client_requisites = %s, anonymous = %s, updated_at = %s
                 WHERE id = %s"""),
            (
                data.lead_id, name, (data.manual_client_email or "").strip(),
                data.manual_client_requisites or "", data.anonymous,
                datetime.now().isoformat(), proposal_id,
            ),
        )
        if posted:
            cursor.execute(
                q("""UPDATE lead_shipments_1c SET lead_id = %s, partner_name = %s
                     WHERE external_id = %s AND NOT posted"""),
                (data.lead_id, name[:300], ext),
            )
        conn.commit()
    finally:
        conn.close()
    return {"status": "updated", "proposal_id": proposal_id}


@router.post("/api/proposals/{proposal_id}/discount")
def set_proposal_discount(proposal_id: int, data: DiscountInput, _user: dict = Depends(get_staff_user)) -> dict[str, Any]:
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute(
        q("UPDATE proposals SET discount_global = %s, updated_at = %s WHERE id = %s"),
        (data.discount_global, datetime.now().isoformat(), proposal_id),
    )
    conn.commit()
    conn.close()
    recalc_proposal_total(proposal_id)
    logger.info(f"[Proposal] Установлена глобальная скидка {data.discount_global}% для КП #{proposal_id}")
    return {"status": "updated", "discount_global": data.discount_global}


@router.post("/api/kp/{proposal_id}/accept")
def accept_proposal_public(proposal_id: int, t: str | None = None) -> dict[str, Any]:
    """Клиент принимает КП с публичного бланка. Нужен тот же токен, что в ссылке."""
    _require_public_token(proposal_id, t)
    from services.kp_accept import accept_client_proposal

    conn = get_db()
    try:
        result = accept_client_proposal(conn.cursor(), proposal_id)
        if not result["found"]:
            conn.rollback()
            raise HTTPException(status_code=404, detail="КП не найдено.")
        conn.commit()
    except HTTPException:
        raise
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
    if result["notified"]:
        try:
            from services.notification_service import publish_event

            publish_event({
                "kind": "task_notify",
                "user_ids": result["notified"],
                "who": result["title"],
                "text": result["body"],
                "lead_id": result["lead_id"],
                "task_id": None,
                "target": "lead",
            })
        except Exception:
            pass
    if result.get("transitioned") or result["notified"]:
        logger.info(f"[Proposal] КП #{proposal_id} принято клиентом.")
    if result.get("transitioned"):
        try:
            from services.events_bus import publish

            publish({"kind": "proposals", "action": "accepted", "proposal_id": proposal_id})
        except Exception:
            pass
    return {"status": "accepted", "proposal_id": proposal_id}


@router.post("/api/proposals/{proposal_id}/send")
def send_proposal(proposal_id: int, data: SendEmailInput, current_user: dict = Depends(get_staff_user)) -> dict[str, Any]:
    conn = get_db()
    cursor = conn.cursor()
    # email: старый клиент -> manual-клиент -> лид (миграция 050: у лида
    # своего email нет — отправка по адресу, введённому менеджером вручную)
    cursor.execute(
        q("SELECT c.email, COALESCE(pl.name, c.name, p.manual_client_name, ''), p.manual_client_email "
          "FROM proposals p "
          "LEFT JOIN clients c ON c.id = p.client_id "
          "LEFT JOIN parsed_leads pl ON pl.id = p.lead_id "
          "WHERE p.id = %s"),
        (proposal_id,),
    )
    row = cursor.fetchone()
    conn.close()

    if not row:
        raise HTTPException(status_code=404, detail="КП не найдено.")

    client_email = data.recipient_email or row[0] or row[2]
    client_name = row[1]

    if not client_email:
        raise HTTPException(status_code=400, detail="Введите email получателя — у компании из лида адрес не сохранён.")

    sent = send_proposal_email_service(proposal_id, client_email, data.subject)
    if not sent:
        raise HTTPException(status_code=500, detail="Не удалось отправить email. Проверьте настройки SMTP.")

    # лента активности: отправка КП — ключевое событие микроблога
    from services.activity_service import record_activity
    record_activity(current_user, "proposals", "sent", f"отправил(а) КП клиенту «{client_name}»")

    conn = get_db()
    cursor = conn.cursor()
    cursor.execute(
        q("UPDATE proposals SET email_sent = TRUE, status = 'sent', updated_at = %s WHERE id = %s"),
        (datetime.now().isoformat(), proposal_id),
    )
    from services.lead_funnel import advance_active_after_proposal
    advance_active_after_proposal(cursor, proposal_id)
    conn.commit()
    conn.close()

    qm = _get_optional_qm()
    if qm is not None:
        qm.add_task(
            "crm_lead",
            {"type": "proposal_sent", "proposal_id": proposal_id, "client_email": client_email, "client_name": client_name},
            max_retries=3,
        )
    else:
        logger.warning(f"[Queue] CRM-задача для КП #{proposal_id} не добавлена: очередь отключена.")

    return {"status": "sent", "proposal_id": proposal_id, "recipient": client_email}


# ===== ОТГРУЗКА ИЗ КП (миграция 050, процесс 28.09) =====
# КП отправлено → позиции согласованы → кнопка «Отгрузить» создаёт записи
# в логе отгрузок лида (lead_shipments): одна запись на позицию КП.

@router.post("/api/proposals/{proposal_id}/ship")
def ship_proposal(proposal_id: int, current_user: dict = Depends(get_current_user)) -> dict[str, Any]:
    """Создать отгрузки по позициям отправленного КП. Требует: КП привязано
    к лиду, email отправлен (email_sent), позиций больше нуля."""
    if current_user.get("role") not in ("admin", "manager", "sales_head"):
        raise HTTPException(status_code=403, detail="Только админ/менеджер")
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute(
        q("""SELECT p.lead_id, p.email_sent, p.status, p.total_amount, p.title
             FROM proposals p WHERE p.id = %s"""),
        (proposal_id,),
    )
    row = cursor.fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="КП не найдено")
    lead_id, email_sent, status, total, title = row
    if not lead_id:
        conn.close()
        raise HTTPException(status_code=400, detail="КП не привязано к лиду (компании)")
    if not email_sent:
        conn.close()
        raise HTTPException(status_code=400, detail="Сначала отправьте КП клиенту — отгрузка доступна после отправки")

    # уже отгружено по этому КП? (повторный клик)
    cursor.execute(
        q("SELECT COUNT(*) FROM lead_shipments WHERE proposal_id = %s"),
        (proposal_id,),
    )
    if cursor.fetchone()[0] > 0:
        conn.close()
        raise HTTPException(status_code=409, detail="По этому КП отгрузка уже создана")

    # позиции КП: sku-позиции + ручные
    cursor.execute(
        q("""SELECT COALESCE(pr.name, s.sku, 'позиция'), sub.qty,
                   COALESCE(sub.price * sub.qty, 0)
             FROM proposal_items sub
             LEFT JOIN sku_catalog s ON s.id = sub.sku_id
             LEFT JOIN products pr ON pr.code = s.sku
             WHERE sub.proposal_id = %s ORDER BY sub.id"""),
        (proposal_id,),
    )
    items = cursor.fetchall()
    if not items:
        conn.close()
        raise HTTPException(status_code=400, detail="В КП нет позиций")

    now_iso = datetime.now().isoformat()
    created = 0
    for name, qty, amount in items:
        cursor.execute(
            q("""INSERT INTO lead_shipments (lead_id, amount, qty, comment, shipped_at, created_by, proposal_id)
                 VALUES (%s, %s, %s, %s, current_date, %s, %s)"""),
            (lead_id, float(amount) if amount else None, qty, f"{name} · КП #{proposal_id}",
             current_user["id"], proposal_id),
        )
        created += 1
    # валовка: отгрузка = заказ состоялся
    cursor.execute(
        q("UPDATE parsed_leads SET last_order_at = now(), updated_at = %s WHERE id = %s"),
        (now_iso, lead_id),
    )
    cursor.execute(
        q("UPDATE proposals SET status = 'shipped', updated_at = %s WHERE id = %s"),
        (now_iso, proposal_id),
    )
    conn.commit()
    conn.close()
    try:
        from services.events_bus import publish
        publish({"kind": "leads", "action": "shipment", "lead_id": lead_id})
    except Exception:
        pass
    return {"status": "shipped", "proposal_id": proposal_id, "items_shipped": created, "lead_id": lead_id}


@router.get("/api/proposals/lead/{lead_id}")
def proposals_by_lead(lead_id: int, current_user: dict = Depends(get_staff_user)) -> list[dict[str, Any]]:
    """КП клиента (лида) для карточки: статусы цепочки КП→отгрузка."""
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute(
        q("""SELECT p.id,
                  ROW_NUMBER() OVER (ORDER BY p.id) as seq_num,
                  p.status, p.email_sent, p.total_amount, p.created_at, p.accepted_at,
                  p.doc_type,
                  EXISTS (
                    SELECT 1 FROM lead_shipments_1c s
                    WHERE s.external_id = 'CRM-INV-' || p.id::text AND s.posted
                  ),
                  p.public_token
             FROM proposals p WHERE p.lead_id = %s ORDER BY p.id DESC"""),
        (lead_id,),
    )
    rows = cursor.fetchall()
    conn.close()
    return [
        {"id": r[0], "seq_num": r[1], "status": r[2], "email_sent": r[3],
         "total_amount": float(r[4]) if r[4] else 0,
         "created_at": str(r[5])[:10] if r[5] else None,
         "accepted": bool(r[6]),
         "doc_type": r[7] or "kp",
         "posted": bool(r[8]),
         "public_token": r[9] or ""}
        for r in rows
    ]


@router.post("/api/proposals/{proposal_id}/accept")
def accept_proposal(proposal_id: int, body: dict, current_user: dict = Depends(get_current_user)) -> dict[str, Any]:
    """Ручное подтверждение/отказ клиента по КП (пока нет ЛК): accepted true/false."""
    if current_user.get("role") not in ("admin", "manager", "sales_head"):
        raise HTTPException(status_code=403, detail="Только админ/менеджер")
    accepted = bool((body or {}).get("accepted"))
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute(
        q("UPDATE proposals SET accepted_at = %s, status = %s, updated_at = %s WHERE id = %s"),
        (datetime.now().isoformat() if accepted else None,
         "accepted" if accepted else "draft",
         datetime.now().isoformat(), proposal_id),
    )
    updated = cursor.rowcount
    conn.commit()
    conn.close()
    if not updated:
        raise HTTPException(status_code=404, detail="КП не найдено")
    return {"status": "accepted" if accepted else "rejected", "proposal_id": proposal_id}


@router.post("/api/proposals/{proposal_id}/post")
def post_proposal_invoice(proposal_id: int, current_user: dict = Depends(get_current_user)) -> dict[str, Any]:
    """Провести счёт: заказ с резервом и реализация в 1С. Повтор не создаёт второй документ."""
    if current_user.get("role") not in ("admin", "manager", "sales_head"):
        raise HTTPException(status_code=403, detail="Провести счёт может менеджер")
    from services.realization import ReserveRefused, post_invoice

    conn = get_db()
    cursor = conn.cursor()
    try:
        result = post_invoice(cursor, proposal_id)
        conn.commit()
        return result
    except ReserveRefused as exc:
        conn.rollback()
        raise HTTPException(status_code=409, detail=str(exc))
    except ValueError as exc:
        conn.rollback()
        raise HTTPException(status_code=422, detail=str(exc))
    finally:
        conn.close()


# ===== СЧЁТ (спека п.5): рендер HTML по шаблону Артёма → печать в PDF =====
@router.get("/api/proposals/{proposal_id}/invoice.html")
def proposal_invoice_html(proposal_id: int, t: str | None = None):
    """Счёт на оплату по КП: HTML из invoice_csbrg.html, реквизиты из env
    SELLER_*, покупатель из лида. Печать в PDF — кнопкой в самом документе."""
    from fastapi.responses import HTMLResponse
    from services.invoice_service import load_proposal_for_invoice, render_invoice_html

    _require_public_token(proposal_id, t)
    conn = get_db()
    cursor = conn.cursor()
    try:
        proposal, items = load_proposal_for_invoice(cursor, proposal_id)
    except ValueError as e:
        conn.close()
        raise HTTPException(status_code=404, detail=str(e))
    conn.close()
    return HTMLResponse(render_invoice_html(proposal, items))


@router.get("/api/proposals/{proposal_id}/factura.html")
def proposal_factura_html(proposal_id: int, t: str | None = None):
    """Счёт-фактура по КП. Номер и построчный НДС учёта отдаёт 1С: GET /v1/invoice-facts."""
    from fastapi.responses import HTMLResponse
    from services.invoice_service import load_proposal_for_invoice, render_invoice_html

    _require_public_token(proposal_id, t)
    conn = get_db()
    cursor = conn.cursor()
    try:
        proposal, items = load_proposal_for_invoice(cursor, proposal_id)
    except ValueError as e:
        conn.close()
        raise HTTPException(status_code=404, detail=str(e))
    conn.close()
    return HTMLResponse(render_invoice_html(proposal, items, doc="factura"))


class _PaidIn(BaseModel):
    paid: bool


def _order_staff(user: dict) -> None:
    if user.get("role") not in ("admin", "manager", "sales_head"):
        raise HTTPException(status_code=403, detail="Нет доступа к заказам")


class _ShareIn(BaseModel):
    kind: str


@router.post("/api/proposals/{proposal_id}/share")
def share_proposal_link(
    proposal_id: int,
    body: _ShareIn,
    current_user: dict = Depends(get_current_user),
):
    """Клик «Отправить ссылку»: кто направил КП или счёт."""
    _order_staff(current_user)
    if body.kind not in ("kp", "invoice"):
        raise HTTPException(status_code=400, detail="Неизвестный вид документа")
    from services.proposal_sends import record_link_send

    try:
        counted = record_link_send(int(current_user["id"]), proposal_id, body.kind)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail="Документ не найден") from exc
    return {"ok": True, "counted": counted}


@router.patch("/api/proposals/{proposal_id}/paid")
def patch_proposal_paid(
    proposal_id: int,
    body: _PaidIn,
    current_user: dict = Depends(get_current_user),
):
    _order_staff(current_user)
    from services.manager_orders import set_proposal_paid

    try:
        return set_proposal_paid(proposal_id, body.paid)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/api/proposals/{proposal_id}/issue-invoice")
def issue_proposal_invoice(proposal_id: int, current_user: dict = Depends(get_current_user)):
    _order_staff(current_user)
    from services.manager_orders import issue_proposal_invoice as issue

    try:
        return issue(proposal_id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/api/proposals/{proposal_id}/document", response_class=HTMLResponse)
def proposal_document_html(
    proposal_id: int,
    doc: str | None = None,
    origin: str | None = None,
    current_user: dict = Depends(get_current_user),
):
    _order_staff(current_user)
    from services.manager_orders import proposal_html

    html = proposal_html(proposal_id, "document", doc, origin)
    if html is None:
        raise HTTPException(status_code=404, detail="Форма не найдена")
    return HTMLResponse(html)


@router.get("/api/proposals/{proposal_id}/upd", response_class=HTMLResponse)
def proposal_upd(proposal_id: int, current_user: dict = Depends(get_current_user)):
    """УПД только после сборки на складе, датой этой сборки."""
    _order_staff(current_user)
    from services.manager_orders import proposal_upd_html

    try:
        html = proposal_upd_html(proposal_id)
    except LookupError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return HTMLResponse(html)


@router.get("/api/proposals/{proposal_id}/print-forms/{form}")
def proposal_print_form(proposal_id: int, form: str, current_user: dict = Depends(get_current_user)):
    _order_staff(current_user)
    from routes.integrations_1c import realization_print_response

    return realization_print_response("proposal", proposal_id, form)


@router.get("/api/proposals/{proposal_id}/docs/{kind}", response_class=HTMLResponse)
def proposal_print_html(proposal_id: int, kind: str, current_user: dict = Depends(get_current_user)):
    _order_staff(current_user)
    from services.manager_orders import proposal_html

    html = proposal_html(proposal_id, kind)
    if html is None:
        raise HTTPException(status_code=404, detail="Форма не найдена")
    return HTMLResponse(html)
