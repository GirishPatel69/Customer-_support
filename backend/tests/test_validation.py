"""Unit tests for Pydantic v2 input/AI output validation and CSV security checks."""

from __future__ import annotations

import pytest
from pydantic import ValidationError

from app.csv_processor import CSVValidationError, parse_and_validate_csv
from app.schemas import (
    AIClassificationResult,
    SupportTeam,
    TicketCategory,
    TicketCreateRequest,
    TicketPriority,
    TicketSentiment,
)


def test_valid_ai_classification_passes() -> None:
    payload = {
        "category": "Billing",
        "priority": "P2 - High",
        "sentiment": "Frustrated",
        "assigned_team": "Billing Team",
        "summary": "Customer reports being charged twice for the same online order.",
        "suggested_reply": (
            "Hello Elena, thank you for reaching out. Our Billing Team is reviewing the "
            "duplicate charge on your order and will follow up with next steps shortly."
        ),
    }
    result = AIClassificationResult.model_validate(payload)
    assert result.category == TicketCategory.BILLING
    assert result.priority == TicketPriority.P2_HIGH
    assert result.sentiment == TicketSentiment.FRUSTRATED
    assert result.assigned_team == SupportTeam.BILLING_TEAM


def test_invalid_category_is_rejected() -> None:
    with pytest.raises(ValidationError):
        AIClassificationResult.model_validate(
            {
                "category": "Shipping & Magic",
                "priority": "P3 - Medium",
                "sentiment": "Neutral",
                "assigned_team": "Order Support Team",
                "summary": "Valid length summary for testing invalid category.",
                "suggested_reply": "Thank you for contacting support. Our team will review your request shortly.",
            }
        )


def test_invalid_priority_is_rejected() -> None:
    with pytest.raises(ValidationError):
        AIClassificationResult.model_validate(
            {
                "category": "Refunds",
                "priority": "P0 - Emergency",
                "sentiment": "Angry",
                "assigned_team": "Refund Team",
                "summary": "Customer wants a refund on a cancelled order.",
                "suggested_reply": "Thank you for contacting support. Our Refund Team will review your request.",
            }
        )


def test_unverified_refund_claim_is_rejected() -> None:
    with pytest.raises(ValidationError):
        AIClassificationResult.model_validate(
            {
                "category": "Refunds",
                "priority": "P2 - High",
                "sentiment": "Frustrated",
                "assigned_team": "Refund Team",
                "summary": "Customer has not received a refund after returning an item.",
                "suggested_reply": "Good news! Your refund has been processed and sent back to your card.",
            }
        )


def test_mismatched_team_is_reconciled_to_category_mapping() -> None:
    result = AIClassificationResult.model_validate(
        {
            "category": "Account Access",
            "priority": "P1 - Critical",
            "sentiment": "Angry",
            "assigned_team": "Billing Team",  # Incorrect AI routing
            "summary": "Customer suspects unauthorized login and wants the account locked.",
            "suggested_reply": (
                "Thank you for alerting us immediately. Our Account Support Team is prioritizing "
                "your security review and will assist you right away."
            ),
        }
    )
    assert result.assigned_team == SupportTeam.ACCOUNT_SUPPORT_TEAM


def test_ticket_create_request_validation() -> None:
    req = TicketCreateRequest(
        customer_name="  Alex Rivera  ",
        customer_email="",
        subject="Late delivery",
        message="My package was supposed to arrive three days ago and tracking has stopped.",
    )
    assert req.customer_name == "Alex Rivera"
    assert req.customer_email is None

    with pytest.raises(ValidationError):
        TicketCreateRequest(
            customer_name="Alex",
            customer_email="not-an-email",
            subject="Hi",
            message="Valid length complaint description here.",
        )


def test_csv_validation_rejects_missing_message_column() -> None:
    bad_csv = b"customer,email,subject\nAlex,alex@example.com,Hello\n"
    with pytest.raises(CSVValidationError, match="message"):
        parse_and_validate_csv(bad_csv, filename="tickets.csv")


def test_csv_validation_rejects_non_csv_extension() -> None:
    with pytest.raises(CSVValidationError, match=".csv"):
        parse_and_validate_csv(b"message\nhello world complaint", filename="tickets.txt")
