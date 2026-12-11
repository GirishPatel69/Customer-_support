"""FastAPI entry point for the Customer Support Ticket Triage System."""

from __future__ import annotations

import json
import logging
from contextlib import asynccontextmanager
from typing import Optional

from fastapi import FastAPI, File, HTTPException, Query, Request, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from .ai_service import AIClassificationError, classify_ticket
from .config import settings
from .csv_processor import CSVValidationError, process_csv_tickets
from .database import (
    create_ticket,
    delete_ticket,
    get_dashboard_stats,
    get_ticket_by_id,
    init_db,
    list_tickets,
    update_ticket_status,
)
from .schemas import (
    CSVUploadResponse,
    DashboardStatsResponse,
    EvaluationDatasetItem,
    EvaluationItemResult,
    EvaluationReportResponse,
    TicketCreateRequest,
    TicketResponse,
    TicketStatusUpdate,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("ticket_triage.api")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    logger.info("SQLite database initialized at %s", settings.DATABASE_PATH)
    yield


app = FastAPI(
    title="Customer Support Ticket Triage System API",
    description="AI-powered ticket classification, priority scoring, team routing, and analytics using Gemini AI, Pydantic, and SQLite.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "Accept"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return response


@app.get("/api/health")
def health_check() -> dict[str, object]:
    return {
        "status": "ok",
        "backend": "python-fastapi",
        "model": settings.GEMINI_MODEL,
        "database": "sqlite",
    }


@app.get("/api/dashboard/stats", response_model=DashboardStatsResponse)
def api_dashboard_stats() -> DashboardStatsResponse:
    return get_dashboard_stats()


@app.get("/api/tickets", response_model=list[TicketResponse])
def api_list_tickets(
    search: Optional[str] = Query(default=None, max_length=200),
    category: Optional[str] = Query(default=None, max_length=60),
    priority: Optional[str] = Query(default=None, max_length=40),
    team: Optional[str] = Query(default=None, max_length=60),
    ticket_status: Optional[str] = Query(default=None, alias="status", max_length=40),
    limit: int = Query(default=200, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
) -> list[TicketResponse]:
    return list_tickets(
        search=search,
        category=category,
        priority=priority,
        team=team,
        status=ticket_status,
        limit=limit,
        offset=offset,
    )


@app.post("/api/tickets", response_model=TicketResponse, status_code=status.HTTP_201_CREATED)
def api_create_ticket(payload: TicketCreateRequest) -> TicketResponse:
    try:
        ai_result = classify_ticket(
            customer_name=payload.customer_name,
            subject=payload.subject,
            message=payload.message,
        )
    except AIClassificationError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    return create_ticket(payload, ai_result)


@app.get("/api/tickets/{ticket_id}", response_model=TicketResponse)
def api_get_ticket(ticket_id: int) -> TicketResponse:
    ticket = get_ticket_by_id(ticket_id)
    if not ticket:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ticket not found.")
    return ticket


@app.patch("/api/tickets/{ticket_id}/status", response_model=TicketResponse)
def api_update_ticket_status(ticket_id: int, payload: TicketStatusUpdate) -> TicketResponse:
    updated = update_ticket_status(ticket_id, payload.status)
    if not updated:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ticket not found.")
    return updated


@app.delete("/api/tickets/{ticket_id}", status_code=status.HTTP_204_NO_CONTENT)
def api_delete_ticket(ticket_id: int):
    deleted = delete_ticket(ticket_id)
    if not deleted:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Ticket not found.")
    return JSONResponse(status_code=status.HTTP_204_NO_CONTENT, content=None)


@app.post("/api/tickets/upload-csv", response_model=CSVUploadResponse)
async def api_upload_csv(file: UploadFile = File(...)) -> CSVUploadResponse:
    filename = file.filename or "upload.csv"
    raw_bytes = await file.read(settings.MAX_CSV_SIZE_BYTES + 1)
    if len(raw_bytes) > settings.MAX_CSV_SIZE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="CSV file exceeds the 2 MB upload limit.",
        )
    try:
        return process_csv_tickets(raw_bytes=raw_bytes, filename=filename)
    except CSVValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@app.post("/api/tickets/load-sample", response_model=CSVUploadResponse)
def api_load_sample_tickets(count: int = Query(default=10, ge=1, le=40)) -> CSVUploadResponse:
    if not settings.SAMPLE_CSV_PATH.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sample CSV dataset not found.")
    raw_bytes = settings.SAMPLE_CSV_PATH.read_bytes()
    try:
        return process_csv_tickets(raw_bytes=raw_bytes, filename="sample_tickets.csv", max_rows=count)
    except CSVValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@app.get("/api/sample-csv")
def api_download_sample_csv():
    if not settings.SAMPLE_CSV_PATH.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sample CSV file not found.")
    return FileResponse(
        path=settings.SAMPLE_CSV_PATH,
        media_type="text/csv",
        filename="sample_tickets.csv",
    )


@app.get("/api/evaluation/dataset", response_model=list[EvaluationDatasetItem])
def api_get_evaluation_dataset() -> list[EvaluationDatasetItem]:
    if not settings.EVALUATION_DATASET_PATH.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Evaluation dataset not found.")
    raw = json.loads(settings.EVALUATION_DATASET_PATH.read_text(encoding="utf-8"))
    return [EvaluationDatasetItem.model_validate(item) for item in raw]


@app.post("/api/evaluation/run", response_model=EvaluationReportResponse)
def api_run_evaluation(limit: int = Query(default=20, ge=1, le=20)) -> EvaluationReportResponse:
    dataset = api_get_evaluation_dataset()[:limit]
    results: list[EvaluationItemResult] = []

    cat_hits = 0
    pri_hits = 0
    sent_hits = 0
    team_hits = 0
    succeeded = 0

    for item in dataset:
        try:
            pred = classify_ticket(
                customer_name=item.customer_name,
                subject=item.subject,
                message=item.message,
            )
            c_ok = pred.category == item.expected_category
            p_ok = pred.priority == item.expected_priority
            s_ok = pred.sentiment == item.expected_sentiment
            t_ok = pred.assigned_team == item.expected_team

            succeeded += 1
            cat_hits += int(c_ok)
            pri_hits += int(p_ok)
            sent_hits += int(s_ok)
            team_hits += int(t_ok)

            results.append(
                EvaluationItemResult(
                    id=item.id,
                    customer_name=item.customer_name,
                    subject=item.subject,
                    message=item.message,
                    expected_category=item.expected_category,
                    predicted_category=pred.category,
                    category_match=c_ok,
                    expected_priority=item.expected_priority,
                    predicted_priority=pred.priority,
                    priority_match=p_ok,
                    expected_sentiment=item.expected_sentiment,
                    predicted_sentiment=pred.sentiment,
                    sentiment_match=s_ok,
                    expected_team=item.expected_team,
                    predicted_team=pred.assigned_team,
                    team_match=t_ok,
                )
            )
        except Exception as exc:
            results.append(
                EvaluationItemResult(
                    id=item.id,
                    customer_name=item.customer_name,
                    subject=item.subject,
                    message=item.message,
                    expected_category=item.expected_category,
                    category_match=False,
                    expected_priority=item.expected_priority,
                    priority_match=False,
                    expected_sentiment=item.expected_sentiment,
                    sentiment_match=False,
                    expected_team=item.expected_team,
                    team_match=False,
                    error=str(exc),
                )
            )

    total = len(dataset)
    denom = max(total, 1)
    cat_acc = round((cat_hits / denom) * 100, 1)
    pri_acc = round((pri_hits / denom) * 100, 1)
    sent_acc = round((sent_hits / denom) * 100, 1)
    team_acc = round((team_hits / denom) * 100, 1)
    overall_acc = round(((cat_hits + pri_hits + sent_hits + team_hits) / (denom * 4)) * 100, 1)

    return EvaluationReportResponse(
        total_tested=total,
        succeeded=succeeded,
        failed=total - succeeded,
        overall_accuracy=overall_acc,
        category_accuracy=cat_acc,
        priority_accuracy=pri_acc,
        sentiment_accuracy=sent_acc,
        team_accuracy=team_acc,
        methodology_note=(
            "Accuracy is calculated live against the 20 manually labelled benchmark tickets across "
            "4 exact-match dimensions (Category, Priority, Sentiment, Team Assignment). "
            "Overall accuracy is the unweighted average across all 4 × N label comparisons. "
            "Limitations: subtle distinctions between Angry vs. Frustrated or P2 vs. P3 can be subjective."
        ),
        results=results,
    )


# Optionally serve compiled static frontend when running FastAPI standalone in production
if settings.FRONTEND_DIST_DIR.exists():
    assets_dir = settings.FRONTEND_DIST_DIR / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        candidate = (settings.FRONTEND_DIST_DIR / full_path).resolve()
        dist_root = settings.FRONTEND_DIST_DIR.resolve()
        if full_path and candidate.is_relative_to(dist_root) and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(dist_root / "index.html")
