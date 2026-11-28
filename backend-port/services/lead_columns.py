"""Колонки досок лидов (миграция 087).

Доска «new» — воронка, key = parsed_leads.status. Доска «active» — цикл
действующих, key = active_stage при status = 'действующий'. Переименование
меняет только title, сохранённые статусы лидов не трогает.
"""
from __future__ import annotations

import logging
from datetime import datetime
from typing import Any

from db import get_db, q

logger = logging.getLogger("HHB_B2B")

BOARDS = ("new", "active")
ACTIVE_STATUS = "действующий"
# в эти колонки попадают новые лиды, убрать их нельзя
LOCKED = {"new": "новый", "active": "база"}
MAX_TITLE = 40
MAX_COLUMNS = 20

DEFAULTS: dict[str, list[dict[str, Any]]] = {
    "new": [
        {"key": "новый", "title": "Позвонить", "lower_row": False},
        {"key": "целевой", "title": "Целевой", "lower_row": False},
        {"key": "встреча", "title": "Встреча", "lower_row": False},
        {"key": "договор", "title": "Заключение договора", "lower_row": False},
        {"key": "отгружен", "title": "Отгружен", "lower_row": False},
        {"key": "отказ", "title": "Отказ", "lower_row": False},
        {"key": "тендер", "title": "Тендер", "lower_row": True},
        {"key": "долгий ящик", "title": "Долгий ящик", "lower_row": True},
    ],
    "active": [
        {"key": "база", "title": "База накопленная", "lower_row": False},
        {"key": "взаимодействие", "title": "Взаимодействие", "lower_row": False},
        {"key": "заявка", "title": "Получена заявка", "lower_row": False},
        {"key": "кп", "title": "Согласование КП", "lower_row": False},
        {"key": "заказ поставщику", "title": "Заказ поставщику", "lower_row": False},
        {"key": "ожидает отгрузки", "title": "Ожидает отгрузки", "lower_row": False},
        {"key": "в работе", "title": "В работе", "lower_row": False},
        {"key": "удален", "title": "Удалённые", "lower_row": False},
    ],
}

# старые написания статусов, которые доска показывает в той же колонке
ALIASES: dict[str, tuple[str, ...]] = {
    "встреча": ("провести встречу", "meeting", "в_работе"),
    "долгий ящик": ("долгий_ящик", "later"),
    "договор": ("успех", "успешно", "done", "success", "конвертирован"),
    "отказ": ("fail", "провал"),
}


def column_key(title: str) -> str:
    return " ".join((title or "").split()).lower()[:50]


def _clean_title(raw: Any) -> str:
    title = " ".join(str(raw or "").split())
    if not title:
        raise ValueError("У колонки нет названия")
    if len(title) > MAX_TITLE:
        raise ValueError(f"Название колонки длиннее {MAX_TITLE} символов")
    return title


def plan_save(
    board: str,
    current_keys: list[str],
    counts: dict[str, int],
    items: list[dict[str, Any]],
    moves: dict[str, str] | None,
) -> dict[str, Any]:
    """Проверяет новый список колонок. Колонки без key — новые.
    Колонки, которых нет в списке, убираются; лиды из них переносятся в moves[key]."""
    if board not in BOARDS:
        raise ValueError("Неизвестная доска")
    if not items:
        raise ValueError("На доске должна остаться хотя бы одна колонка")
    if len(items) > MAX_COLUMNS:
        raise ValueError(f"Больше {MAX_COLUMNS} колонок не помещается")

    rows: list[dict[str, Any]] = []
    keys: set[str] = set()
    titles: set[str] = set()
    for index, item in enumerate(items):
        title = _clean_title(item.get("title"))
        key = (item.get("key") or "").strip()
        if key:
            if key not in current_keys:
                raise ValueError("Колонку уже убрали. Обновите страницу")
        else:
            key = column_key(title)
            if key == ACTIVE_STATUS:
                raise ValueError(f"Название «{title}» занято под действующих клиентов")
            if key in current_keys:
                raise ValueError(f"Колонка «{title}» уже есть")
        if key in keys or title.lower() in titles:
            raise ValueError(f"Колонка «{title}» повторяется")
        keys.add(key)
        titles.add(title.lower())
        rows.append({
            "key": key,
            "title": title,
            "sort_order": index,
            "lower_row": bool(item.get("lower_row")) and board == "new",
        })

    if LOCKED[board] not in keys:
        raise ValueError("Первую колонку убрать нельзя: в неё попадают новые лиды")

    removed = [key for key in current_keys if key not in keys]
    move_plan: dict[str, str] = {}
    for key in removed:
        if counts.get(key, 0) <= 0:
            continue
        target = (moves or {}).get(key) or ""
        if target not in keys or target not in current_keys:
            raise ValueError("Выберите, куда перенести лиды из убранной колонки")
        move_plan[key] = target
    return {"rows": rows, "removed": removed, "moves": move_plan}


def _read(cur) -> dict[str, list[dict[str, Any]]]:
    cur.execute(
        q("""SELECT board, key, title, lower_row
             FROM lead_board_columns
             ORDER BY board, sort_order, id""")
    )
    out: dict[str, list[dict[str, Any]]] = {"new": [], "active": []}
    for board, key, title, lower_row in cur.fetchall():
        if board in out:
            out[board].append({"key": key, "title": title, "lower_row": bool(lower_row)})
    for board in BOARDS:
        if not out[board]:
            out[board] = [dict(row) for row in DEFAULTS[board]]
    return out


def _counts(cur, board: str) -> dict[str, int]:
    if board == "new":
        cur.execute(
            q("SELECT status, count(*) FROM parsed_leads WHERE status IS DISTINCT FROM %s GROUP BY status"),
            (ACTIVE_STATUS,),
        )
        raw = {str(r[0] or "").strip().lower(): int(r[1] or 0) for r in cur.fetchall()}
        out: dict[str, int] = {}
        for status, n in raw.items():
            main = next((k for k, alias in ALIASES.items() if status in alias), status)
            out[main] = out.get(main, 0) + n
        return out
    cur.execute(
        q("""SELECT COALESCE(NULLIF(active_stage, ''), 'база'), count(*)
             FROM parsed_leads WHERE status = %s GROUP BY 1"""),
        (ACTIVE_STATUS,),
    )
    return {str(r[0]): int(r[1] or 0) for r in cur.fetchall()}


def list_columns() -> dict[str, list[dict[str, Any]]]:
    conn = get_db()
    try:
        cur = conn.cursor()
        try:
            boards = _read(cur)
        except Exception:
            conn.rollback()
            logger.exception("[lead_columns] таблица колонок не прочиталась")
            boards = {board: [dict(row) for row in DEFAULTS[board]] for board in BOARDS}
        for board in BOARDS:
            try:
                counts = _counts(cur, board)
            except Exception:
                conn.rollback()
                counts = {}
            for column in boards[board]:
                column["count"] = counts.get(column["key"], 0)
                column["locked"] = column["key"] == LOCKED[board]
        return boards
    finally:
        conn.close()


def board_keys(cur, board: str) -> set[str]:
    try:
        cur.execute(q("SELECT key FROM lead_board_columns WHERE board = %s"), (board,))
        keys = {r[0] for r in cur.fetchall()}
    except Exception:
        cur.connection.rollback()
        keys = set()
    return keys or {row["key"] for row in DEFAULTS[board]}


def save_columns(board: str, items: list[dict[str, Any]], moves: dict[str, str] | None) -> dict[str, Any]:
    conn = get_db()
    try:
        cur = conn.cursor()
        current_keys = [row["key"] for row in _read(cur)[board]]
        plan = plan_save(board, current_keys, _counts(cur, board), items, moves)
        now = datetime.now().isoformat()
        for source, target in plan["moves"].items():
            if board == "new":
                cur.execute(
                    q("""UPDATE parsed_leads SET status = %s, updated_at = %s
                         WHERE lower(btrim(status)) = ANY(%s)"""),
                    (target, now, [source, *ALIASES.get(source, ())]),
                )
            else:
                cur.execute(
                    q("""UPDATE parsed_leads SET active_stage = %s, updated_at = %s
                         WHERE status = %s AND active_stage = %s"""),
                    (target, now, ACTIVE_STATUS, source),
                )
        if plan["removed"]:
            cur.execute(
                q("DELETE FROM lead_board_columns WHERE board = %s AND key = ANY(%s)"),
                (board, plan["removed"]),
            )
        for row in plan["rows"]:
            cur.execute(
                q("""INSERT INTO lead_board_columns (board, key, title, sort_order, lower_row)
                     VALUES (%s, %s, %s, %s, %s)
                     ON CONFLICT (board, key) DO UPDATE
                     SET title = EXCLUDED.title,
                         sort_order = EXCLUDED.sort_order,
                         lower_row = EXCLUDED.lower_row"""),
                (board, row["key"], row["title"], row["sort_order"], row["lower_row"]),
            )
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
    try:
        from services.notification_service import publish_event

        publish_event({"kind": "lead_columns", "board": board})
    except Exception:
        pass
    return list_columns()
