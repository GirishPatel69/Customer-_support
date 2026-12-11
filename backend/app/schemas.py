"""Pydantic v2 schemas for strict input validation and Gemini AI structured output validation."""

from __future__ import annotations

import re
from enum import Enum
from typing import Optional
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator


class TicketCategory(str, Enum):
    BILLING = "Billing"
    TECHNICAL_SUPPORT = "Technical Support"
    ACCOUNT_ACCESS = "Account Access"
    ORDERS_SHIPPING = "Orders & Shipping"
    REFUNDS = "Refunds"
    OTHER = "Other"


class TicketPriority(str, Enum):
    P1_CRITICAL = "P1 - Critical"
    P2_HIGH = "P2 - High"
    P3_MEDIUM = "P3 - Medium"
    P4_LOW = "P4 - Low"


class TicketSentiment(str, Enum):
    ANGRY = "Angry"
    FRUSTRATED = "Frustrated"
    NEUTRAL = "Neutral"
    POSITIVE = "Positive"
    CONFUSED = "Confused"


class SupportTeam(str, Enum):
    BILLING_TEAM = "Billing Team"
    TECHNICAL_TEAM = "Technical Team"
    ACCOUNT_SUPPORT_TEAM = "Account Support Team"
    ORDER_SUPPORT_TEAM = "Order Support Team"
    REFUND_TEAM = "Refund Team"
    GENERAL_SUPPORT_TEAM = "General Support Team"


class TicketStatus(str, Enum):
    OPEN = "Open"
    IN_PROGRESS = "In Progress"
    RESOLVED = "Resolved"


CATEGORY_TO_TEAM: dict[TicketCategory, SupportTeam] = {
    TicketCategory.BILLING: SupportTeam.BILLING_TEAM,
    TicketCategory.TECHNICAL_SUPPORT: SupportTeam.TECHNICAL_TEAM,
    TicketCategory.ACCOUNT_ACCESS: SupportTeam.ACCOUNT_SUPPORT_TEAM,
    TicketCategory.ORDERS_SHIPPING: SupportTeam.ORDER_SUPPORT_TEAM,
    TicketCategory.REFUNDS: SupportTeam.REFUND_TEAM,
    TicketCategory.OTHER: SupportTeam.GENERAL_SUPPORT_TEAM,
}

# Disallowed claims where AI pretends a refund or fix was already executed without verification
_UNVERIFIED_CLAIM_PATTERNS = [
    re.compile(r"\byour refund has (already )?been processed\b", re.IGNORECASE),
    re.compile(r"\bwe have (already )?(issued|processed|completed) your refund\b", re.IGNORECASE),
    re.compile(r"\byour issue has (already )?been resolved\b", re.IGNORECASE),
    re.compile(r"\bwe have (already )?fixed your account\b", re.IGNORECASE),
]

_CONTROL_CHARS_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]")


def sanitize_text(value: str) -> str:
    """Strip unsafe null/control characters while preserving normal newlines and punctuation."""
    return _CONTROL_CHARS_RE.sub("", value).strip()


class TicketCreateRequest(BaseModel):
    """Validated user input payload when submitting a new support complaint."""

    model_config = ConfigDict(str_strip_whitespace=True)

    customer_name: str = Field(..., min_length=1, max_length=120)
    customer_email: Optional[EmailStr] = Field(default=None)
    subject: str = Field(..., min_length=2, max_length=200)
    message: str = Field(..., min_length=10, max_length=5000)

    @field_validator("customer_email", mode="before")
    @classmethod
    def empty_email_to_none(cls, value: object) -> object:
        if value is None:
            return None
        if isinstance(value, str) and not value.strip():
            return None
        return value

    @field_validator("customer_name", "subject", "message")
    @classmethod
    def clean_control_chars(cls, value: str) -> str:
        cleaned = sanitize_text(value)
        if not cleaned:
            raise ValueError("Field cannot be blank or contain only control characters.")
        return cleaned


class AIClassificationResult(BaseModel):
    """Strict Pydantic model enforcing every field of Gemini's structured JSON output."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    category: TicketCategory
    priority: TicketPriority
    sentiment: TicketSentiment
    assigned_team: SupportTeam
    summary: str = Field(..., min_length=10, max_length=500)
    suggested_reply: str = Field(..., min_length=20, max_length=2000)

    @field_validator("summary", "suggested_reply")
    @classmethod
    def clean_ai_strings(cls, value: str) -> str:
        cleaned = sanitize_text(value)
        if not cleaned:
            raise ValueError("AI text field cannot be empty.")
        return cleaned

    @field_validator("suggested_reply")
    @classmethod
    def reject_unverified_resolution_claims(cls, value: str) -> str:
        for pattern in _UNVERIFIED_CLAIM_PATTERNS:
            if pattern.search(value):
                raise ValueError(
                    "Suggested reply must not claim a refund was already processed or issue already resolved without human verification."
                )
        return value

    @model_validator(mode="after")
    def verify_team_consistency(self) -> "AIClassificationResult":
        """Ensure assigned_team strictly matches the authoritative category-to-team map."""
        expected_team = CATEGORY_TO_TEAM[self.category]
        if self.assigned_team != expected_team:
            self.assigned_team = expected_team
        return self


class TicketStatusUpdate(BaseModel):
    """Payload for updating a ticket's workflow status."""

    status: TicketStatus


class TicketResponse(BaseModel):
    """Serialized ticket record returned to the frontend."""

    id: int
    ticket_code: str
    customer_name: str
    customer_email: Optional[str] = None
    subject: str
    message: str
    category: TicketCategory
    priority: TicketPriority
    sentiment: TicketSentiment
    assigned_team: SupportTeam
    summary: str
    suggested_reply: str
    status: TicketStatus
    created_at: str


class CountItem(BaseModel):
    label: str
    count: int


class DailyVolumeItem(BaseModel):
    date: str
    count: int


class DashboardStatsResponse(BaseModel):
    total_tickets: int
    high_priority_tickets: int
    critical_tickets: int
    open_tickets: int
    resolved_tickets: int
    by_category: list[CountItem]
    by_priority: list[CountItem]
    by_sentiment: list[CountItem]
    by_team: list[CountItem]
    daily_volume: list[DailyVolumeItem]
    recent_tickets: list[TicketResponse]


class CSVRowError(BaseModel):
    row: int
    customer: Optional[str] = None
    error: str


class CSVUploadResponse(BaseModel):
    total_rows: int
    succeeded: int
    failed: int
    errors: list[CSVRowError]
    tickets: list[TicketResponse]


class EvaluationDatasetItem(BaseModel):
    id: str
    customer_name: str
    customer_email: Optional[str] = None
    subject: str
    message: str
    expected_category: TicketCategory
    expected_priority: TicketPriority
    expected_sentiment: TicketSentiment
    expected_team: SupportTeam
    rationale: str


class EvaluationItemResult(BaseModel):
    id: str
    customer_name: str
    subject: str
    message: str
    expected_category: TicketCategory
    predicted_category: Optional[TicketCategory] = None
    category_match: bool
    expected_priority: TicketPriority
    predicted_priority: Optional[TicketPriority] = None
    priority_match: bool
    expected_sentiment: TicketSentiment
    predicted_sentiment: Optional[TicketSentiment] = None
    sentiment_match: bool
    expected_team: SupportTeam
    predicted_team: Optional[SupportTeam] = None
    team_match: bool
    error: Optional[str] = None


class EvaluationReportResponse(BaseModel):
    total_tested: int
    succeeded: int
    failed: int
    overall_accuracy: float
    category_accuracy: float
    priority_accuracy: float
    sentiment_accuracy: float
    team_accuracy: float
    methodology_note: str
    results: list[EvaluationItemResult]
