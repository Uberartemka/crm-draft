from __future__ import annotations

import logging
import os
from datetime import datetime

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel

from db import get_db, q
from auth_deps import get_current_user
from schemas.tasks import CallLogCreate
from services.ats_dial import AtsDialError, canonical_phone, dial_user, save_token_pair, token_link
from services.phone_bridge import book, clean_label
from services.ats_calls import pull_recent, schedule_pull
from services.call_records import (
    call_review,
    correct_words,
    create_lead_call,
    enrich_call,
    summarize_call,
    transcribe_call,
    fetch_call,
    latest_reviewed_call,
    list_lead_calls,
    mark_call_spam,
    mark_processing,
    open_lead_for_call,
    speech_runs_on_save,
)
from services.call_speech import SpeechError, audio_mime, check_audio, recording_abspath

logger = logging.getLogger("HHB_B2B")

router = APIRouter(tags=["calls"])

_DIAL_ROLES = {"admin", "manager", "sales_head"}


class DialRequest(BaseModel):
    to_number: str
    name: str = ""


class CallClientRequest(BaseModel):
    name: str = ""


class WordsRequest(BaseModel):
    text: str = ""


def _profile_phone(user_id: int) -> str:
    conn = get_db()
    cursor = conn.cursor()
    cursor.execute(q("SELECT phone FROM users WHERE id = %s"), (user_id,))
    row = cursor.fetchone()
    conn.close()
    return (row[0] or "") if row else ""


def _phone_online(user_id: int) -> bool:
    try:
        return book().fresh(user_id)
    except Exception:
        logger.exception("phone presence")
        return False


@router.post("/api/calls/dial")
def dial_call(data: DialRequest, current_user: dict = Depends(get_current_user)):
    """Сначала приложение на телефоне. Если оно молчит, станция звонит сама."""
    if current_user.get("role") not in _DIAL_ROLES:
        raise HTTPException(status_code=403, detail="Звонок из карточки доступен сотруднику")
    try:
        target = canonical_phone(data.to_number)
    except AtsDialError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message) from exc
    label = clean_label(data.name, 120)
    if _phone_online(current_user["id"]):
        try:
            book().enqueue(current_user["id"], target, label)
        except Exception:
            logger.exception("phone enqueue")
        else:
            return {
                "mode": "phone",
                "to_number": target,
                "name": label,
                "from_number": "",
                "from_name": "",
            }
    try:
        result = dial_user(current_user.get("name") or "", _profile_phone(current_user["id"]), target)
    except AtsDialError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message) from exc
    result["mode"] = "ats"
    return result


def _admin_only(current_user: dict) -> None:
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Токены АТС доступны только администратору")


@router.get("/api/calls/ats-status")
def ats_link_status(current_user: dict = Depends(get_current_user)):
    """Жива ли связка с АТС. Без звонка и без токена в ответе."""
    _admin_only(current_user)
    return token_link()


@router.post("/api/calls/ats-tokens")
async def save_ats_tokens(request: Request, current_user: dict = Depends(get_current_user)):
    """Администратор кладёт новую пару. Ответ её не повторяет."""
    _admin_only(current_user)
    try:
        payload = await request.json()
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Нужны оба токена из кабинета АТС") from exc
    if not isinstance(payload, dict):
        raise HTTPException(status_code=400, detail="Нужны оба токена из кабинета АТС")
    try:
        save_token_pair(str(payload.get("access_token") or ""), str(payload.get("refresh_token") or ""))
    except AtsDialError as exc:
        raise HTTPException(status_code=exc.status, detail=exc.message) from exc
    schedule_pull()
    return token_link()


@router.post("/api/calls/ats-sync")
def sync_ats_calls(current_user: dict = Depends(get_current_user)):
    """Забрать журнал сейчас. Ответ — сколько новых строк, без токена."""
    _admin_only(current_user)
    if os.getenv("PYTEST_CURRENT_TEST"):
        return {"imported": 0, "error": ""}
    try:
        saved = pull_recent()
    except Exception as exc:
        message = getattr(exc, "message", None) or str(exc)
        return {"imported": 0, "error": message[:180]}
    stats = getattr(pull_recent, "last", {}) or {}
    return {
        "imported": int(saved),
        "error": "",
        "records": int(stats.get("records") or 0),
        "missing": int(stats.get("missing") or 0),
        "missing_note": str(stats.get("missing_note") or ""),
    }


@router.get("/api/calls/latest-review")
def latest_call_review(current_user: dict = Depends(get_current_user)):
    if current_user.get("role") not in _DIAL_ROLES:
        raise HTTPException(status_code=403, detail="Разбор доступен сотруднику")
    return {"call": latest_reviewed_call()}


@router.get("/api/calls")
def list_calls(current_user: dict = Depends(get_current_user)):
    conn = get_db()
    cursor = conn.cursor()

    if current_user["role"] in ("admin", "manager", "sales_head"):
        cursor.execute(
            q(
                """
                SELECT c.id, c.user_id, u.name, c.client_id, c.lead_id, c.client_name, c.from_number, c.to_number, c.direction,
                       c.call_date, c.status, c.duration, c.recording_url, c.notes, c.is_new_registration, c.bitrix_call_id, c.created_at, c.updated_at, c.ai_score,
                       COALESCE(c.contact_name, ''), COALESCE(c.review_mark, '')
                FROM call_logs c
                LEFT JOIN users u ON u.id = c.user_id
                ORDER BY c.id DESC
                """
            )
        )
    else:
        cursor.execute(
            q(
                """
                SELECT c.id, c.user_id, u.name, c.client_id, c.lead_id, c.client_name, c.from_number, c.to_number, c.direction,
                       c.call_date, c.status, c.duration, c.recording_url, c.notes, c.is_new_registration, c.bitrix_call_id, c.created_at, c.updated_at, c.ai_score,
                       COALESCE(c.contact_name, ''), COALESCE(c.review_mark, '')
                FROM call_logs c
                LEFT JOIN users u ON u.id = c.user_id
                WHERE c.user_id = %s
                ORDER BY c.id DESC
                """
            ),
            (current_user["id"],),
        )

    rows = cursor.fetchall()
    conn.close()

    return [
        {
            "id": r[0],
            "user_id": r[1],
            "user_name": r[2],
            "client_id": r[3],
            "lead_id": r[4],
            "client_name": r[5],
            "from_number": r[6],
            "to_number": r[7],
            "direction": r[8],
            "call_date": r[9],
            "status": r[10],
            "duration": r[11],
            "recording_url": r[12],
            "notes": r[13],
            "is_new_registration": bool(r[14]),
            "bitrix_call_id": r[15],
            "created_at": r[16],
            "updated_at": r[17],
            "ai_score": r[18],
            "contact_name": r[19] or "",
            "review_mark": r[20] or "",
        }
        for r in rows
    ]


@router.post("/api/calls")
def create_call(data: CallLogCreate, current_user: dict = Depends(get_current_user)):
    try:
        conn = get_db()
        cursor = conn.cursor()
        now = datetime.now().isoformat()

        cursor.execute(
            q(
                """
                INSERT INTO call_logs (user_id, client_id, lead_id, client_name, from_number, to_number, direction,
                                       call_date, status, duration, recording_url, notes, is_new_registration, bitrix_call_id, created_at, updated_at)
                VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s) RETURNING id
                """
            ),
            (
                current_user["id"],
                data.client_id,
                data.lead_id,
                data.client_name,
                data.from_number,
                data.to_number,
                data.direction,
                data.call_date,
                data.status,
                data.duration,
                data.recording_url,
                data.notes,
                data.is_new_registration,
                data.bitrix_call_id,
                now,
                now,
            ),
        )

        conn.commit()
        cid_row = cursor.fetchone()
        cid = cid_row[0] if cid_row else None
        conn.close()

        return {
            "id": cid,
            "user_id": current_user["id"],
            "client_name": data.client_name,
            "call_date": data.call_date,
            "status": data.status,
            "notes": data.notes,
            "is_new_registration": data.is_new_registration,
        }
    except Exception as e:
        logger.exception("[create_call ERROR] %s", e)
        raise HTTPException(status_code=400, detail=f"Ошибка сохранения звонка: {e}")


@router.put("/api/calls/{call_id}")
def update_call(call_id: int, data: CallLogCreate, current_user: dict = Depends(get_current_user)):
    conn = get_db()
    cursor = conn.cursor()

    if current_user["role"] not in ("admin", "manager", "sales_head"):
        cursor.execute(q("SELECT user_id FROM call_logs WHERE id = %s"), (call_id,))
        row = cursor.fetchone()
        if not row or row[0] != current_user["id"]:
            conn.close()
            raise HTTPException(status_code=403, detail="Forbidden")

    now = datetime.now().isoformat()
    cursor.execute(
        q(
            """
            UPDATE call_logs
            SET client_id = %s, lead_id = %s, client_name = %s, from_number = %s, to_number = %s,
                direction = %s, call_date = %s, status = %s, duration = %s, recording_url = %s, notes = %s,
                is_new_registration = %s, bitrix_call_id = %s, updated_at = %s
            WHERE id = %s
            """
        ),
        (
            data.client_id,
            data.lead_id,
            data.client_name,
            data.from_number,
            data.to_number,
            data.direction,
            data.call_date,
            data.status,
            data.duration,
            data.recording_url,
            data.notes,
            data.is_new_registration,
            data.bitrix_call_id,
            now,
            call_id,
        ),
    )

    conn.commit()
    conn.close()
    return {"status": "updated", "id": call_id}


@router.delete("/api/calls/{call_id}")
def delete_call(call_id: int, current_user: dict = Depends(get_current_user)):
    conn = get_db()
    cursor = conn.cursor()

    if current_user["role"] not in ("admin", "manager", "sales_head"):
        cursor.execute(q("SELECT user_id FROM call_logs WHERE id = %s"), (call_id,))
        row = cursor.fetchone()
        if not row or row[0] != current_user["id"]:
            conn.close()
            raise HTTPException(status_code=403, detail="Forbidden")

    cursor.execute(q("DELETE FROM call_logs WHERE id = %s"), (call_id,))
    conn.commit()
    conn.close()
    return {"status": "deleted", "id": call_id}


def _guard_lead(lead_id: int, current_user: dict) -> str:
    from routes.leads import _check_lead_access

    conn = get_db()
    try:
        cur = conn.cursor()
        _check_lead_access(cur, lead_id, current_user)
        cur.execute(q("SELECT name FROM parsed_leads WHERE id = %s"), (lead_id,))
        row = cur.fetchone()
        return (row[0] if row else "") or ""
    finally:
        conn.close()


def _guard_call(call_id: int, current_user: dict) -> dict:
    row = fetch_call(call_id)
    if not row:
        raise HTTPException(status_code=404, detail="Звонок не найден")
    if row["lead_id"]:
        _guard_lead(row["lead_id"], current_user)
    elif current_user["role"] not in ("admin", "manager", "sales_head") and row["user_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="Forbidden")
    return row


@router.get("/api/leads/{lead_id}/calls")
def lead_calls(lead_id: int, current_user: dict = Depends(get_current_user)):
    _guard_lead(lead_id, current_user)
    return list_lead_calls(lead_id)


@router.post("/api/leads/{lead_id}/calls")
async def log_lead_call(
    lead_id: int,
    background: BackgroundTasks,
    file: UploadFile | None = File(None),
    transcript: str = Form(""),
    notes: str = Form(""),
    direction: str = Form("outgoing"),
    current_user: dict = Depends(get_current_user),
):
    client_name = _guard_lead(lead_id, current_user)
    raw = b""
    filename = ""
    if file is not None and file.filename:
        raw = await file.read()
        filename = file.filename
    text = (transcript or "").strip()
    note = (notes or "").strip()
    if len(text) > 100_000:
        raise HTTPException(status_code=400, detail="Текст слишком длинный")
    if len(note) > 8_000:
        raise HTTPException(status_code=400, detail="Заметка слишком длинная")
    if not raw and not text and not note:
        raise HTTPException(status_code=400, detail="Нужна запись или текст разговора")
    audio = None
    stored_notes = note
    stored_transcript = text
    if raw:
        try:
            ext = check_audio(filename, len(raw))
        except SpeechError as exc:
            raise HTTPException(status_code=400, detail=exc.message) from exc
        audio = (ext, raw)
        if not note:
            stored_notes = text
            stored_transcript = ""
    if direction not in ("outgoing", "incoming"):
        direction = "outgoing"
    saved, ready = create_lead_call(
        lead_id=lead_id,
        user_id=current_user["id"],
        client_name=client_name,
        direction=direction,
        transcript=stored_transcript,
        notes=stored_notes,
        audio=audio,
    )
    if ready and (audio or stored_transcript) and speech_runs_on_save():
        background.add_task(enrich_call, saved["id"])
    return saved


@router.post("/api/calls/{call_id}/analyze")
async def analyze_call(
    call_id: int,
    background: BackgroundTasks,
    current_user: dict = Depends(get_current_user),
):
    _guard_call(call_id, current_user)
    marked = mark_processing(call_id)
    if not marked:
        raise HTTPException(status_code=404, detail="Звонок не найден")
    background.add_task(enrich_call, call_id)
    return marked


@router.get("/api/calls/{call_id}/review")
def get_call_review(call_id: int, current_user: dict = Depends(get_current_user)):
    _guard_call(call_id, current_user)
    review = call_review(call_id)
    if not review:
        raise HTTPException(status_code=404, detail="Звонок не найден")
    return {"call": review}


@router.post("/api/calls/{call_id}/client")
def create_client_from_call(
    call_id: int,
    body: CallClientRequest,
    current_user: dict = Depends(get_current_user),
):
    _guard_call(call_id, current_user)
    try:
        review = open_lead_for_call(call_id, body.name, None)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if not review:
        raise HTTPException(status_code=404, detail="Звонок не найден")
    return {"call": review}


@router.post("/api/calls/{call_id}/spam")
def spam_call(call_id: int, current_user: dict = Depends(get_current_user)):
    _guard_call(call_id, current_user)
    try:
        review = mark_call_spam(call_id)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if not review:
        raise HTTPException(status_code=404, detail="Звонок не найден")
    return {"call": review}


@router.post("/api/calls/{call_id}/transcribe")
async def transcribe_one_call(call_id: int, current_user: dict = Depends(get_current_user)):
    """Кнопка «Разобрать», первый шаг: только текст разговора."""
    _guard_call(call_id, current_user)
    try:
        review = await transcribe_call(call_id)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if not review:
        raise HTTPException(status_code=404, detail="Звонок не найден")
    return {"call": review}


@router.post("/api/calls/{call_id}/summary")
async def summarize_one_call(call_id: int, current_user: dict = Depends(get_current_user)):
    """Кнопка «Разобрать», второй шаг: выжимка и ошибки по готовому тексту."""
    _guard_call(call_id, current_user)
    try:
        review = await summarize_call(call_id)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if not review:
        raise HTTPException(status_code=404, detail="Звонок не найден")
    return {"call": review}


@router.post("/api/calls/{call_id}/words")
async def correct_call_words(
    call_id: int,
    body: WordsRequest,
    current_user: dict = Depends(get_current_user),
):
    """Менеджер послушал запись и поправил слова. В распознавание файл не отправляем."""
    _guard_call(call_id, current_user)
    try:
        review = await correct_words(call_id, body.text)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if not review:
        raise HTTPException(status_code=404, detail="Звонок не найден")
    return {"call": review}


@router.get("/api/calls/{call_id}/recording")
def download_call_recording(call_id: int, current_user: dict = Depends(get_current_user)):
    row = _guard_call(call_id, current_user)
    path = recording_abspath(row["recording_rel"], call_id)
    if not path:
        raise HTTPException(status_code=404, detail="Записи нет")
    ext = os.path.splitext(path)[1].lower()
    return FileResponse(path, media_type=audio_mime(ext), filename=f"call-{call_id}{ext}")
