from __future__ import annotations

from typing import Any, Dict, Optional

from fastapi import APIRouter, Depends, HTTPException, Request

from auth_deps import get_current_user_async as _get_current_user_async
from db import q
from services.events_bus import publish
from routes.task_details import _notify_task
from services.activity_service import record_activity

# Человекочитаемые подписи для ленты активности
_TASK_STATUS_LABELS = {"todo": "К выполнению", "in_progress": "В работе", "blocked": "Срочное", "done": "Готово"}
_TASK_PRIORITY_LABELS = {"low": "Низкий", "medium": "Средний", "high": "Высокий", "urgent": "Срочный"}


_LOUD_TASK_FIELDS = {"status", "priority", "assignee_id", "due_date", "column_id"}


def task_update_should_notify(body: dict) -> bool:
    """Правка названия, описания и оценки не звенит исполнителю.

    Юлия Кутищева получала такое на каждую правку текста в своих задачах.
    Статус, срок, приоритет, исполнитель и перенос по колонкам по-прежнему слышно.
    """
    return any(field in body for field in _LOUD_TASK_FIELDS)


def _describe_task_update(body: dict, updated: dict) -> str:
    """Конкретика вместо «обновил задачу»: что именно изменилось."""
    title = (updated.get("title") or "без названия").strip()
    parts: list[str] = []
    if "status" in body:
        parts.append(f"статус → {_TASK_STATUS_LABELS.get(body["status"], body["status"])}")
    if "priority" in body:
        parts.append(f"приоритет → {_TASK_PRIORITY_LABELS.get(body["priority"], body["priority"])}")
    if "assignee_id" in body:
        parts.append(f"исполнитель → {updated.get("assignee_name") or "без исполнителя"}")
    if "title" in body:
        parts.append("переименовал(а)")
    if "due_date" in body:
        parts.append("срок")
    if "description" in body:
        parts.append("описание")
    if "estimated_minutes" in body:
        parts.append("оценка времени")
    if not parts:
        return f"обновил(а) задачу «{title}»"
    return f"обновил(а) задачу «{title}»: {", ".join(parts)}"
from services.tasks_service import (
    set_contract_signed,
    complete_task,
    create_task_endpoint,
    delete_task_endpoint,
    list_tasks_endpoint,
    my_tasks,
    update_task_endpoint,
    list_columns_endpoint,
    create_column_endpoint,
    delete_column_endpoint,
)
from schemas.tasks import TaskCreateRequest, TaskUpdateRequest

router = APIRouter(tags=["tasks"])


def get_current_user():
    async def _dep(request: Request):
        return await _get_current_user_async(request)

    return _dep


@router.get("/api/tasks")
async def list_tasks(
    status: Optional[str] = None,
    client_id: Optional[int] = None,
    current_user: Dict[str, Any] = Depends(get_current_user()),
):
    return await list_tasks_endpoint(
        status=status,
        client_id=client_id,
        current_user=current_user,
    )


@router.post("/api/tasks")
async def create_task(
    body: TaskCreateRequest,
    current_user: Dict[str, Any] = Depends(get_current_user()),
):
    created = await create_task_endpoint(
        # exclude_unset (не exclude_none!): явный assignee_id=null («Без
        # исполнителя») должен доехать до сервиса, а не вырезаться.
        body=body.model_dump(exclude_unset=True),
        current_user=current_user,
    )
    record_activity(current_user, "tasks", "created", f"поставил(а) задачу «{created.get('title', '')}»")
    await publish({"kind": "tasks", "action": "created"})
    await _notify_task(created["id"], current_user, "новая задача")
    return created


@router.patch("/api/tasks/{task_id}")
async def update_task(
    task_id: int,
    body: TaskUpdateRequest,
    current_user: Dict[str, Any] = Depends(get_current_user()),
):
    changes = body.model_dump(exclude_unset=True)
    updated = await update_task_endpoint(
        task_id=task_id,
        # exclude_unset (не exclude_none!): PATCH-семантика — менять только
        # присланное; явный null (снять исполнителя) не должен вырезаться.
        body=changes,
        current_user=current_user,
    )
    record_activity(current_user, "tasks", "updated", _describe_task_update(changes, updated))
    await publish({"kind": "tasks", "action": "updated"})
    if task_update_should_notify(changes):
        await _notify_task(
            task_id, current_user, "изменение",
            _describe_task_update(changes, updated),
        )
    return updated


@router.post("/api/tasks/{task_id}/restore")
async def restore_task(task_id: int, current_user: Dict[str, Any] = Depends(get_current_user())):
    # восстановление мягко удалённой задачи — только администратор
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Только администратор")
    from services.tasks_service import async_execute, async_fetch_one
    row = await async_fetch_one(
        "SELECT id FROM tasks WHERE id = %s AND deleted_at IS NOT NULL", (task_id,),
    )
    if not row:
        raise HTTPException(status_code=404, detail="Удалённая задача не найдена")
    await async_execute(
        q("UPDATE tasks SET deleted_at = NULL, deleted_by = NULL WHERE id = %s"), (task_id,)
    )
    try:
        from services.events_bus import publish
        await publish({"kind": "tasks", "action": "updated"})
    except Exception:
        pass
    return {"ok": True}


@router.delete("/api/tasks/{task_id}")
async def delete_task(
    task_id: int,
    current_user: Dict[str, Any] = Depends(get_current_user()),
):
    deleted = await delete_task_endpoint(
        task_id=task_id,
        current_user=current_user,
    )
    record_activity(current_user, "tasks", "deleted", "удалил(а) задачу")
    await publish({"kind": "tasks", "action": "deleted"})
    return deleted


@router.get("/api/tasks/my")
async def my_tasks_endpoint(current_user: Dict[str, Any] = Depends(get_current_user())):
    return await my_tasks(
        current_user=current_user,
    )


@router.post("/api/tasks/{task_id}/contract-signed")
async def contract_signed_endpoint(
    task_id: int,
    body: dict,
    current_user: Dict[str, Any] = Depends(get_current_user()),
):
    """Плашка «договор подписан»: toggle + событие в ленту активности."""
    res = await set_contract_signed(task_id=task_id, signed=bool(body.get("signed")), current_user=current_user)
    await publish({"kind": "tasks", "action": "updated"})
    return res


@router.post("/api/tasks/{task_id}/done")
async def complete_task_endpoint(
    task_id: int,
    current_user: Dict[str, Any] = Depends(get_current_user()),
):
    res = await complete_task(
        task_id=task_id,
        current_user=current_user,
    )
    record_activity(current_user, "tasks", "done", f"выполнил(а) задачу #{task_id}")
    return res


# ===== Кастомные столбцы канбана =====

@router.get("/api/task-columns")
async def list_task_columns(current_user: Dict[str, Any] = Depends(get_current_user())):
    return await list_columns_endpoint()


@router.post("/api/task-columns")
async def create_task_column(
    body: dict,
    current_user: Dict[str, Any] = Depends(get_current_user()),
):
    col = await create_column_endpoint(body, current_user)
    record_activity(current_user, "tasks", "create", f"добавил(а) столбец «{col['title']}»")
    await publish({"kind": "tasks", "action": "columns"})
    return col


@router.delete("/api/task-columns/{column_id}")
async def delete_task_column(
    column_id: int,
    current_user: Dict[str, Any] = Depends(get_current_user()),
):
    res = await delete_column_endpoint(column_id, current_user)
    await publish({"kind": "tasks", "action": "columns"})
    return res
