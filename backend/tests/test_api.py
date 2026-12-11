"""Integration tests for FastAPI routes using TestClient with isolated temporary SQLite DB."""

from __future__ import annotations

from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.ai_service import AIClassificationError
from app.config import settings
from app.database import init_db
from app.main import app
from app.schemas import (
    AIClassificationResult,
    SupportTeam,
    TicketCategory,
    TicketPriority,
    TicketSentiment,
)


def test_api_lifecycle_and_error_handling(tmp_path: Path, monkeypatch) -> None:
    test_db = tmp_path / "api_test.db"
    monkeypatch.setattr(settings, "DATABASE_PATH", test_db)
    init_db(test_db)

    client = TestClient(app)

    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["backend"] == "python-fastapi"

    mock_ai = AIClassificationResult(
        category=TicketCategory.ORDERS_SHIPPING,
        priority=TicketPriority.P3_MEDIUM,
        sentiment=TicketSentiment.FRUSTRATED,
        assigned_team=SupportTeam.ORDER_SUPPORT_TEAM,
        summary="Customer received cold food and missing fries in delivery.",
        suggested_reply=(
            "Hello Priya, we are sorry your delivery arrived late and incomplete. "
            "Our Order Support Team is reviewing your order details to assist you."
        ),
    )

    with patch("app.main.classify_ticket", return_value=mock_ai):
        created = client.post(
            "/api/tickets",
            json={
                "customer_name": "Priya Nair",
                "customer_email": "priya@example.com",
                "subject": "Cold burgers and missing fries",
                "message": "Our delivery was 50 minutes late and missing two large fries.",
            },
        )
        assert created.status_code == 201
        body = created.json()
        assert body["category"] == "Orders & Shipping"
        assert body["assigned_team"] == "Order Support Team"

    # When AI fails, ticket must NOT be saved
    with patch("app.main.classify_ticket", side_effect=AIClassificationError("Malformed AI JSON")):
        failed = client.post(
            "/api/tickets",
            json={
                "customer_name": "Bob",
                "subject": "Broken app",
                "message": "The checkout page keeps throwing an unexpected error.",
            },
        )
        assert failed.status_code == 502

    # Confirm only 1 valid ticket exists in SQLite
    stats = client.get("/api/dashboard/stats").json()
    assert stats["total_tickets"] == 1
