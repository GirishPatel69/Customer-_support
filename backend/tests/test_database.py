"""Unit tests for SQLite persistence, parameterized search, filtering, and analytics."""

from __future__ import annotations

from pathlib import Path

from app.database import (
    create_ticket,
    delete_ticket,
    get_dashboard_stats,
    get_ticket_by_id,
    init_db,
    list_tickets,
    update_ticket_status,
)
from app.schemas import (
    AIClassificationResult,
    SupportTeam,
    TicketCategory,
    TicketCreateRequest,
    TicketPriority,
    TicketSentiment,
    TicketStatus,
)


def _sample_ai(
    category: TicketCategory = TicketCategory.BILLING,
    priority: TicketPriority = TicketPriority.P2_HIGH,
    sentiment: TicketSentiment = TicketSentiment.FRUSTRATED,
    team: SupportTeam = SupportTeam.BILLING_TEAM,
) -> AIClassificationResult:
    return AIClassificationResult(
        category=category,
        priority=priority,
        sentiment=sentiment,
        assigned_team=team,
        summary="Customer encountered a duplicate billing charge on their statement.",
        suggested_reply=(
            "Thank you for letting us know. Our team is investigating this billing discrepancy "
            "and will update you after verifying the transaction."
        ),
    )


def test_sqlite_crud_filtering_and_stats(tmp_path: Path) -> None:
    db_file = tmp_path / "test_tickets.db"
    init_db(db_file)

    t1 = create_ticket(
        TicketCreateRequest(
            customer_name="Elena Rostova",
            customer_email="elena@example.com",
            subject="Double charge",
            message="My Visa card was charged twice for order #9921.",
        ),
        _sample_ai(),
        db_path=db_file,
    )
    t2 = create_ticket(
        TicketCreateRequest(
            customer_name="Marcus Vance",
            customer_email="marcus@example.com",
            subject="Account hacked",
            message="Unauthorized login and wire transfer from another country.",
        ),
        _sample_ai(
            category=TicketCategory.ACCOUNT_ACCESS,
            priority=TicketPriority.P1_CRITICAL,
            sentiment=TicketSentiment.ANGRY,
            team=SupportTeam.ACCOUNT_SUPPORT_TEAM,
        ),
        db_path=db_file,
    )

    assert t1.ticket_code == "TKT-1001"
    assert t2.ticket_code == "TKT-1002"
    assert get_ticket_by_id(t1.id, db_path=db_file) is not None

    # Parameterized search resists SQL injection payloads safely
    injection_results = list_tickets(search="' OR '1'='1", db_path=db_file)
    assert injection_results == []

    # Filtering by category and priority
    billing_only = list_tickets(category="Billing", db_path=db_file)
    assert len(billing_only) == 1
    assert billing_only[0].id == t1.id

    # Update status
    updated = update_ticket_status(t1.id, TicketStatus.RESOLVED, db_path=db_file)
    assert updated is not None
    assert updated.status == TicketStatus.RESOLVED

    # Real-time dashboard aggregation
    stats = get_dashboard_stats(db_path=db_file)
    assert stats.total_tickets == 2
    assert stats.high_priority_tickets == 2
    assert stats.critical_tickets == 1
    assert stats.resolved_tickets == 1
    assert stats.open_tickets == 1

    # Delete ticket
    assert delete_ticket(t2.id, db_path=db_file) is True
    assert get_ticket_by_id(t2.id, db_path=db_file) is None
