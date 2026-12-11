"""Secure CSV parsing, validation, and batch ticket triage processing."""

from __future__ import annotations

import csv
import io
from pathlib import Path
from typing import Optional
from pydantic import ValidationError

from .ai_service import AIClassificationError, classify_ticket
from .config import settings
from .database import create_ticket
from .schemas import CSVRowError, CSVUploadResponse, TicketCreateRequest, TicketResponse


class CSVValidationError(Exception):
    """Raised when an uploaded CSV file fails structure, encoding, or size validation."""


def parse_and_validate_csv(raw_bytes: bytes, filename: str = "upload.csv") -> list[dict[str, str]]:
    """Validate file size, extension, UTF-8 encoding, header schema, and row limits."""
    if not filename.lower().endswith(".csv"):
        raise CSVValidationError("Only .csv files are accepted.")

    if len(raw_bytes) == 0:
        raise CSVValidationError("Uploaded CSV file is empty.")

    if len(raw_bytes) > settings.MAX_CSV_SIZE_BYTES:
        max_mb = settings.MAX_CSV_SIZE_BYTES // (1024 * 1024)
        raise CSVValidationError(f"CSV file exceeds the maximum allowed size of {max_mb} MB.")

    try:
        decoded = raw_bytes.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise CSVValidationError("CSV file must be valid UTF-8 encoded text.") from exc

    reader = csv.DictReader(io.StringIO(decoded))
    if not reader.fieldnames:
        raise CSVValidationError("CSV file is missing a header row.")

    normalized_headers = {h.strip().lower(): h for h in reader.fieldnames if h is not None}
    if "message" not in normalized_headers:
        raise CSVValidationError("CSV header must include the required 'message' column.")

    rows: list[dict[str, str]] = []
    for raw_row in reader:
        normalized_row = {
            (k.strip().lower() if k else ""): (v.strip() if isinstance(v, str) else "")
            for k, v in raw_row.items()
        }
        # Skip completely blank trailing lines
        if not any(normalized_row.values()):
            continue
        rows.append(normalized_row)
        if len(rows) > settings.MAX_CSV_ROWS:
            raise CSVValidationError(
                f"CSV exceeds the maximum limit of {settings.MAX_CSV_ROWS} tickets per upload."
            )

    if not rows:
        raise CSVValidationError("CSV file contains headers but no ticket rows.")

    return rows


def process_csv_tickets(
    raw_bytes: bytes,
    filename: str = "upload.csv",
    max_rows: Optional[int] = None,
    db_path: Optional[Path] = None,
) -> CSVUploadResponse:
    """Validate and classify every row in a CSV file, storing only valid AI-classified tickets."""
    rows = parse_and_validate_csv(raw_bytes, filename=filename)
    if max_rows is not None:
        rows = rows[:max_rows]

    created_tickets: list[TicketResponse] = []
    errors: list[CSVRowError] = []

    for index, row in enumerate(rows, start=2):  # Row 1 is CSV header
        customer = row.get("customer") or row.get("customer_name") or f"Customer #{index - 1}"
        email = row.get("email") or row.get("customer_email") or None
        message = row.get("message", "")
        subject = row.get("subject") or (message[:72].strip() + ("..." if len(message) > 72 else ""))

        try:
            ticket_req = TicketCreateRequest(
                customer_name=customer,
                customer_email=email,
                subject=subject,
                message=message,
            )
        except ValidationError as exc:
            first_msg = exc.errors()[0].get("msg", "Invalid input fields")
            errors.append(CSVRowError(row=index, customer=customer, error=f"Validation error: {first_msg}"))
            continue

        try:
            ai_result = classify_ticket(
                customer_name=ticket_req.customer_name,
                subject=ticket_req.subject,
                message=ticket_req.message,
            )
            saved = create_ticket(ticket_req, ai_result, db_path=db_path)
            created_tickets.append(saved)
        except AIClassificationError as exc:
            errors.append(CSVRowError(row=index, customer=customer, error=str(exc)))
        except Exception:
            errors.append(
                CSVRowError(
                    row=index,
                    customer=customer,
                    error="Unexpected error while processing ticket row.",
                )
            )

    return CSVUploadResponse(
        total_rows=len(rows),
        succeeded=len(created_tickets),
        failed=len(errors),
        errors=errors,
        tickets=created_tickets,
    )
