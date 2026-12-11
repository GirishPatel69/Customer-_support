"""SQLite persistence layer using strictly parameterized SQL queries."""

from __future__ import annotations

import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Iterator, Optional

from .config import settings
from .schemas import (
    AIClassificationResult,
    CountItem,
    DailyVolumeItem,
    DashboardStatsResponse,
    SupportTeam,
    TicketCategory,
    TicketCreateRequest,
    TicketPriority,
    TicketResponse,
    TicketSentiment,
    TicketStatus,
)

SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS tickets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_code TEXT UNIQUE NOT NULL,
    customer_name TEXT NOT NULL,
    customer_email TEXT,
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    category TEXT NOT NULL,
    priority TEXT NOT NULL,
    sentiment TEXT NOT NULL,
    assigned_team TEXT NOT NULL,
    summary TEXT NOT NULL,
    suggested_reply TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Open',
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tickets_category ON tickets(category);
CREATE INDEX IF NOT EXISTS idx_tickets_priority ON tickets(priority);
CREATE INDEX IF NOT EXISTS idx_tickets_team ON tickets(assigned_team);
CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets(status);
CREATE INDEX IF NOT EXISTS idx_tickets_created_at ON tickets(created_at DESC);
"""


def _ensure_parent_dir(db_path: Path) -> None:
    db_path.parent.mkdir(parents=True, exist_ok=True)


@contextmanager
def get_connection(db_path: Optional[Path] = None) -> Iterator[sqlite3.Connection]:
    """Open a SQLite connection with row_factory and WAL journaling enabled."""
    target = db_path or settings.DATABASE_PATH
    _ensure_parent_dir(target)
    conn = sqlite3.connect(str(target), timeout=15.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db(db_path: Optional[Path] = None) -> None:
    """Initialize SQLite schema and indexes idempotently."""
    with get_connection(db_path) as conn:
        conn.executescript(SCHEMA_SQL)


def _row_to_ticket(row: sqlite3.Row) -> TicketResponse:
    return TicketResponse(
        id=int(row["id"]),
        ticket_code=str(row["ticket_code"]),
        customer_name=str(row["customer_name"]),
        customer_email=row["customer_email"],
        subject=str(row["subject"]),
        message=str(row["message"]),
        category=TicketCategory(row["category"]),
        priority=TicketPriority(row["priority"]),
        sentiment=TicketSentiment(row["sentiment"]),
        assigned_team=SupportTeam(row["assigned_team"]),
        summary=str(row["summary"]),
        suggested_reply=str(row["suggested_reply"]),
        status=TicketStatus(row["status"]),
        created_at=str(row["created_at"]),
    )


def create_ticket(
    payload: TicketCreateRequest,
    ai_result: AIClassificationResult,
    db_path: Optional[Path] = None,
) -> TicketResponse:
    """Persist a validated ticket and its AI triage output into SQLite."""
    created_at = datetime.now(timezone.utc).isoformat()
    with get_connection(db_path) as conn:
        cursor = conn.execute(
            """
            INSERT INTO tickets (
                ticket_code, customer_name, customer_email, subject, message,
                category, priority, sentiment, assigned_team, summary,
                suggested_reply, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                "TKT-PENDING",
                payload.customer_name,
                str(payload.customer_email) if payload.customer_email else None,
                payload.subject,
                payload.message,
                ai_result.category.value,
                ai_result.priority.value,
                ai_result.sentiment.value,
                ai_result.assigned_team.value,
                ai_result.summary,
                ai_result.suggested_reply,
                TicketStatus.OPEN.value,
                created_at,
            ),
        )
        new_id = int(cursor.lastrowid)
        ticket_code = f"TKT-{1000 + new_id}"
        conn.execute(
            "UPDATE tickets SET ticket_code = ? WHERE id = ?",
            (ticket_code, new_id),
        )
        row = conn.execute("SELECT * FROM tickets WHERE id = ?", (new_id,)).fetchone()
        return _row_to_ticket(row)


def get_ticket_by_id(ticket_id: int, db_path: Optional[Path] = None) -> Optional[TicketResponse]:
    """Fetch a single ticket by integer primary key."""
    with get_connection(db_path) as conn:
        row = conn.execute("SELECT * FROM tickets WHERE id = ?", (ticket_id,)).fetchone()
        return _row_to_ticket(row) if row else None


def list_tickets(
    search: Optional[str] = None,
    category: Optional[str] = None,
    priority: Optional[str] = None,
    team: Optional[str] = None,
    status: Optional[str] = None,
    limit: int = 200,
    offset: int = 0,
    db_path: Optional[Path] = None,
) -> list[TicketResponse]:
    """Search and filter tickets using parameterized SQL clauses."""
    clauses: list[str] = []
    params: list[object] = []

    if search and search.strip():
        like = f"%{search.strip()}%"
        clauses.append(
            "(ticket_code LIKE ? OR customer_name LIKE ? OR customer_email LIKE ? OR subject LIKE ? OR message LIKE ? OR summary LIKE ?)"
        )
        params.extend([like, like, like, like, like, like])

    if category and category != "All":
        clauses.append("category = ?")
        params.append(category)

    if priority and priority != "All":
        clauses.append("priority = ?")
        params.append(priority)

    if team and team != "All":
        clauses.append("assigned_team = ?")
        params.append(team)

    if status and status != "All":
        clauses.append("status = ?")
        params.append(status)

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    safe_limit = max(1, min(limit, 500))
    safe_offset = max(0, offset)

    query = f"""
        SELECT * FROM tickets
        {where_sql}
        ORDER BY datetime(created_at) DESC, id DESC
        LIMIT ? OFFSET ?
    """
    params.extend([safe_limit, safe_offset])

    with get_connection(db_path) as conn:
        rows = conn.execute(query, params).fetchall()
        return [_row_to_ticket(row) for row in rows]


def update_ticket_status(
    ticket_id: int,
    status: TicketStatus,
    db_path: Optional[Path] = None,
) -> Optional[TicketResponse]:
    """Update a ticket's status and return the updated record."""
    with get_connection(db_path) as conn:
        cursor = conn.execute(
            "UPDATE tickets SET status = ? WHERE id = ?",
            (status.value, ticket_id),
        )
        if cursor.rowcount == 0:
            return None
        row = conn.execute("SELECT * FROM tickets WHERE id = ?", (ticket_id,)).fetchone()
        return _row_to_ticket(row) if row else None


def delete_ticket(ticket_id: int, db_path: Optional[Path] = None) -> bool:
    """Delete a ticket by primary key."""
    with get_connection(db_path) as conn:
        cursor = conn.execute("DELETE FROM tickets WHERE id = ?", (ticket_id,))
        return cursor.rowcount > 0


def get_dashboard_stats(db_path: Optional[Path] = None) -> DashboardStatsResponse:
    """Compute real-time analytics directly from SQLite records."""
    with get_connection(db_path) as conn:
        total = int(conn.execute("SELECT COUNT(*) FROM tickets").fetchone()[0])
        high_priority = int(
            conn.execute(
                "SELECT COUNT(*) FROM tickets WHERE priority IN (?, ?)",
                (TicketPriority.P1_CRITICAL.value, TicketPriority.P2_HIGH.value),
            ).fetchone()[0]
        )
        critical = int(
            conn.execute(
                "SELECT COUNT(*) FROM tickets WHERE priority = ?",
                (TicketPriority.P1_CRITICAL.value,),
            ).fetchone()[0]
        )
        open_tickets = int(
            conn.execute(
                "SELECT COUNT(*) FROM tickets WHERE status = ?",
                (TicketStatus.OPEN.value,),
            ).fetchone()[0]
        )
        resolved_tickets = int(
            conn.execute(
                "SELECT COUNT(*) FROM tickets WHERE status = ?",
                (TicketStatus.RESOLVED.value,),
            ).fetchone()[0]
        )

        cat_counts = {
            row["category"]: int(row["cnt"])
            for row in conn.execute("SELECT category, COUNT(*) AS cnt FROM tickets GROUP BY category").fetchall()
        }
        pri_counts = {
            row["priority"]: int(row["cnt"])
            for row in conn.execute("SELECT priority, COUNT(*) AS cnt FROM tickets GROUP BY priority").fetchall()
        }
        sent_counts = {
            row["sentiment"]: int(row["cnt"])
            for row in conn.execute("SELECT sentiment, COUNT(*) AS cnt FROM tickets GROUP BY sentiment").fetchall()
        }
        team_counts = {
            row["assigned_team"]: int(row["cnt"])
            for row in conn.execute(
                "SELECT assigned_team, COUNT(*) AS cnt FROM tickets GROUP BY assigned_team"
            ).fetchall()
        }

        daily_rows = conn.execute(
            """
            SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS cnt
            FROM tickets
            GROUP BY day
            ORDER BY day ASC
            LIMIT 14
            """
        ).fetchall()

        recent_rows = conn.execute(
            "SELECT * FROM tickets ORDER BY datetime(created_at) DESC, id DESC LIMIT 6"
        ).fetchall()

        return DashboardStatsResponse(
            total_tickets=total,
            high_priority_tickets=high_priority,
            critical_tickets=critical,
            open_tickets=open_tickets,
            resolved_tickets=resolved_tickets,
            by_category=[CountItem(label=c.value, count=cat_counts.get(c.value, 0)) for c in TicketCategory],
            by_priority=[CountItem(label=p.value, count=pri_counts.get(p.value, 0)) for p in TicketPriority],
            by_sentiment=[CountItem(label=s.value, count=sent_counts.get(s.value, 0)) for s in TicketSentiment],
            by_team=[CountItem(label=t.value, count=team_counts.get(t.value, 0)) for t in SupportTeam],
            daily_volume=[DailyVolumeItem(date=str(r["day"]), count=int(r["cnt"])) for r in daily_rows],
            recent_tickets=[_row_to_ticket(r) for r in recent_rows],
        )
