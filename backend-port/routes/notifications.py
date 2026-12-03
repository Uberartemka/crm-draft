"""REST для уведомлений колокольчика (задачи, напоминалки)."""
from __future__ import annotations

from typing import Any, Dict

from fastapi import APIRouter, Depends, Request

from auth_deps import get_current_user as _get_current_user
from services.notification_service import (
    list_notifications, mark_read, mark_all_read,
)

router = APIRouter(tags=["notifications"])


def get_current_user():
    async def _dep(request: Request):
        return _get_current_user(request)
    return _dep


@router.get("/api/notifications")
async def list_notifications_endpoint(
    unread_only: bool = True,
    current_user: Dict[str, Any] = Depends(get_current_user()),
):
    return list_notifications(current_user=current_user, unread_only=unread_only)


@router.post("/api/notifications/{notification_id}/read")
async def mark_read_endpoint(notification_id: int, current_user: Dict[str, Any] = Depends(get_current_user())):
    return mark_read(notification_id=notification_id, current_user=current_user)


@router.post("/api/notifications/read-all")
async def mark_all_read_endpoint(current_user: Dict[str, Any] = Depends(get_current_user())):
    return mark_all_read(current_user=current_user)
