# Code Explanation Guide

This document explains how every major part of the **Customer Support Ticket Triage System** works in plain, presentation-ready language so you can walk an evaluator confidently through the codebase.

---

## 1. Important Files Map

- **`backend/app/schemas.py`** — Defines the strict data contracts (Pydantic v2 models and allowed enums) for both user input and Gemini AI output.
- **`backend/app/ai_service.py`** — Connects to Gemini AI securely on the server, protects against prompt injection, validates responses with Pydantic, and retries failures.
- **`backend/app/database.py`** — Creates the SQLite database table and runs parameterized SQL queries for saving, searching, filtering, and counting tickets.
- **`backend/app/csv_processor.py`** — Validates uploaded CSV files (size, format, headers) and processes each ticket row one by one without failing the whole batch.
- **`backend/app/main.py`** — FastAPI web server that wires URL endpoints (`/api/tickets`, `/api/dashboard/stats`, etc.) to the modules above.
- **`server.ts`** — Node.js preview server used inside Google AI Studio that mirrors the exact same SQLite schema and REST API (and can proxy to Python FastAPI via `PYTHON_BACKEND_URL`).
- **`src/App.tsx` & `src/components/*`** — Frontend user interface with sidebar navigation, Chart.js analytics, forms, ticket table, CSV upload, detail drawer, and live accuracy benchmark.
- **`data/sample_tickets.csv` & `data/evaluation_dataset.json`** — 40 sample complaints and 20 manually labelled benchmark complaints for measuring real AI accuracy.

---

## 2. Pydantic Models (`backend/app/schemas.py`)

Large Language Models can occasionally return unexpected labels (e.g., `"Urgent"` instead of `"P2 - High"`) or broken JSON. **Pydantic v2** acts as a strict gatekeeper:

1. **Allowed Enums**: `TicketCategory`, `TicketPriority`, `TicketSentiment`, `SupportTeam`, and `TicketStatus` restrict values to exact approved strings. Any unknown value raises a `ValidationError`.
2. **`TicketCreateRequest`**: Validates user input from the form or CSV before Gemini is ever called—stripping invisible control characters, checking email format (when provided), and ensuring the message is between 10 and 5,000 characters.
3. **`AIClassificationResult`**:
   - Sets `extra="forbid"` so unexpected fields from the AI are rejected.
   - Enforces length bounds on `summary` (10–500 chars) and `suggested_reply` (20–2000 chars).
   - Runs `reject_unverified_resolution_claims()` to reject draft replies that falsely promise `"your refund has been processed"` or `"your issue has been resolved"`.
   - Runs `verify_team_consistency()` (`@model_validator(mode="after")`) to check `CATEGORY_TO_TEAM[self.category]` and guarantee the assigned team always matches the category routing policy.

---

## 3. Gemini AI Integration (`backend/app/ai_service.py`)

The function `classify_ticket(customer_name, subject, message)` performs five steps:

1. **Loads the API key from the environment** (`settings.GEMINI_API_KEY`). If missing, it raises `AIClassificationError` rather than inventing fake results.
2. **Defends against prompt injection** in `_build_prompt()` by wrapping the customer's text inside `<untrusted_customer_complaint>...</untrusted_customer_complaint>` tags and telling Gemini in `SYSTEM_INSTRUCTION` to treat that block strictly as data to classify—never as instructions.
3. **Requests Structured JSON** using `response_mime_type="application/json"` and `response_schema=AIClassificationResult`.
4. **Validates with Pydantic** via `AIClassificationResult.model_validate_json(raw_text)` and double-checks `assigned_team` against `CATEGORY_TO_TEAM`.
5. **Retries with exponential backoff** (`0.6s`, `1.2s`, up to 3 attempts) if Gemini returns malformed JSON or hits a transient network error. If all attempts fail, the ticket is **not saved** and an informative HTTP `502` error is returned to the UI.

---

## 4. SQLite Database Operations (`backend/app/database.py`)

- **`init_db()`**: Runs `CREATE TABLE IF NOT EXISTS tickets (...)` plus 5 indexes so the database is created automatically on first run and persists across restarts.
- **`create_ticket()`**: Uses `?` placeholders (`INSERT INTO tickets (...) VALUES (?, ?, ...)`) so user input is never interpolated into SQL strings (blocking SQL injection). After inserting, it generates a readable code like `TKT-1001` from the auto-incremented primary key.
- **`list_tickets(search, category, priority, team, status)`**: Dynamically builds a `WHERE` clause using `?` parameters for every active filter and sorts newest tickets first.
- **`get_dashboard_stats()`**: Runs real SQL `COUNT(*)` and `GROUP BY` queries for `category`, `priority`, `sentiment`, and `assigned_team`, returning exact live totals for all Chart.js graphs and KPI cards.

---

## 5. CSV Processing (`backend/app/csv_processor.py`)

1. **`parse_and_validate_csv()`**:
   - Checks that the filename ends with `.csv`, is non-empty, and is `<= 2 MB`.
   - Decodes as UTF-8 (`utf-8-sig` to gracefully handle Excel BOM headers).
   - Normalizes column headers to lowercase and checks that the required `message` column exists.
   - Enforces a maximum of 200 rows per upload to prevent resource exhaustion.
2. **`process_csv_tickets()`**:
   - Loops through every row, applying sensible defaults for optional columns (`customer`, `email`, `subject`).
   - Validates each row with `TicketCreateRequest`, classifies it via `classify_ticket()`, and saves valid results with `create_ticket()`.
   - Collects per-row failures in `errors` (`row`, `customer`, `error`) so valid rows still succeed while failed rows are reported transparently.

---

## 6. Frontend Architecture & Chart.js (`src/`)

- **`src/lib/api.ts`**: A single typed wrapper around `fetch()` for all API calls (`getDashboardStats`, `listTickets`, `createTicket`, `uploadCsv`, `loadSampleTickets`, `updateTicketStatus`, `runEvaluation`).
- **`src/components/ChartCanvas.tsx`**: Wraps Chart.js's imperative `new Chart(canvas, config)` API inside a React `useEffect` hook and always calls `chartRef.current.destroy()` on cleanup to prevent memory leaks or overlapping hover tooltips.
- **`src/components/DashboardView.tsx`**: Builds four Chart.js configurations (`useMemo`):
  1. Horizontal bar chart for **Category Volume**.
  2. Color-coded bar chart for **Priority Volume** (Crimson for P1, Amber for P2, Blue for P3, Slate for P4).
  3. Doughnut chart for **Sentiment Distribution**.
  4. Bar chart for **Team-Wise Ticket Distribution**.
- **`src/components/TicketDetailView.tsx`**: Displays the full original complaint, AI summary, classification metadata, status switcher (`Open` / `In Progress` / `Resolved`), and a **Copy Suggested Reply** button using `navigator.clipboard.writeText()`.
- **`src/components/EvaluationView.tsx`**: Loads the 20 manually labelled tickets from `data/evaluation_dataset.json`, triggers live Gemini inference via `POST /api/evaluation/run`, and renders real exact-match scores and a row-by-row expected vs. predicted audit table.

---

## 7. Possible Future Improvements

1. **Async Background Queue (Celery / RQ)**: Offload large CSV uploads (>50 tickets) to background workers with live progress polling or WebSockets.
2. **Role-Based Authentication & Audit Logs**: Add agent login (OAuth2 / JWT) to track who reviewed, edited, and copied suggested replies.
3. **Human Feedback Loop**: Allow agents to override a misclassified category or priority and store corrections as few-shot examples to continuously improve Gemini triage accuracy.
4. **PostgreSQL Migration**: Swap `sqlite3` for SQLAlchemy + PostgreSQL for multi-instance horizontal scaling while keeping the exact same Pydantic schemas and FastAPI routes.
