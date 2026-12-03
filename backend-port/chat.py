"""Эскиз командного чата. Боевой сервер не обязателен.

События сокета /ws/chat: message, typing, reaction, read.

Закрепление хранится на участника, не на весь чат: у каждого user_id свой
флаг pinned и время pinned_at. Список отдаёт закреплённые сверху в этом порядке.
"""

from datetime import datetime
from typing import Any


def list_conversations(user_id: int) -> list[dict[str, Any]]:
    return []


def list_messages(conversation_id: str, user_id: int) -> list[dict[str, Any]]:
    return []


def set_pinned(conversation_id: str, user_id: int, pinned: bool) -> dict[str, Any]:
    return {
        "conversationId": conversation_id,
        "userId": user_id,
        "pinned": pinned,
        "pinnedAt": datetime.now().isoformat() if pinned else None,
    }


def list_media(conversation_id: str, user_id: int, kind: str) -> list[dict[str, Any]]:
    """kind: photo, video, file, link. Пустой эскиз, клиент считает демо сам."""
    return []


def invite_member(conversation_id: str, user_id: int, member_id: int) -> dict[str, Any]:
    return {"conversationId": conversation_id, "invitedBy": user_id, "memberId": member_id}


def leave_conversation(conversation_id: str, user_id: int) -> dict[str, Any]:
    return {
        "conversationId": conversation_id,
        "userId": user_id,
        "left": True,
        "system": "покинул чат",
    }


def post_message(conversation_id: str, user_id: int, text: str) -> dict[str, Any]:
    return {
        "id": "sketch",
        "chatId": conversation_id,
        "authorId": str(user_id),
        "text": text.strip()[:4000],
        "createdAt": datetime.now().isoformat(),
        "delivery": "sent",
        "reactions": [],
        "files": [],
    }
