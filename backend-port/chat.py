"""Эскиз командного чата. Боевой сервер не обязателен.

События сокета /ws/chat: message, typing, reaction, read.
"""

from datetime import datetime
from typing import Any


def list_conversations(user_id: int) -> list[dict[str, Any]]:
    return []


def list_messages(conversation_id: str, user_id: int) -> list[dict[str, Any]]:
    return []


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
