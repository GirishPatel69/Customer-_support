# Technical Documentation — Customer Support Ticket Triage System

## 1. System Architecture

The application follows a decoupled, API-first three-tier architecture designed for security, reliability, and clear separation of concerns:

```text
+-----------------------------------------------------------------------+
|                       Browser Client (Frontend)                       |
|   HTML5 · Tailwind CSS · TypeScript/React · Chart.js Canvas Charts    |
|   - Dashboard · Submit Ticket · Ticket Table · CSV Upload · Eval UI   |
+----------------------------------+------------------------------------+
                                   | HTTPS / JSON / Multipart CSV
                                   v
+-----------------------------------------------------------------------+
|                Backend REST API (Python FastAPI / Preview)            |
|   - Input Validation (Pydantic v2 / strict runtime guards)            |
|   - CSV Validator (size <= 2MB, UTF-8, required 'message' column)     |
|   - Deterministic Team Routing Verifier (CATEGORY_TO_TEAM)            |
|   - Security Headers & Strict CORS Allowlist                          |
+----------------+---------------------------------------+--------------+
                 |                                       |
                 | Server-Side SDK (GEMINI_API_KEY)      | Parameterized SQL
                 v                                       v
+----------------------------------+    +-------------------------------+
|       Google Gemini API          |    |       SQLite Database         |
|  - Model: gemini-4-hydrogen      |    |   - File: data/tickets.db     |
|  - Strict JSON responseSchema    |    |   - WAL mode & 5 indexes      |
|  - Prompt-injection delimiters   |    |   - Persistent across restarts|
|  - Retry backoff (max 3 tries)   |    +-------------------------------+
+----------------------------------+
```

### Dual-Runtime Compatibility Strategy
Because Google AI Studio Build executes a Node.js web preview container on port 3000 while the academic/engineering specification requires **Python + FastAPI + Pydantic**, the repository delivers:
1. **Primary Python Backend (`backend/`)**: Complete FastAPI + Pydantic v2 + `google-genai` + `sqlite3` service with Pytest suite, Dockerfile, and Render blueprint.
2. **Preview & Proxy Server (`server.ts`)**: Implements the exact same REST routes, identical SQLite schema (`data/tickets.db` via Node 22 `node:sqlite`), and identical validation rules so the app works live out-of-the-box—and proxies `/api/*` directly to Python FastAPI whenever `PYTHON_BACKEND_URL` is configured.

---

## 2. Frontend Architecture

- **Framework & Rendering**: Modular component-based single-page application compiled by Vite into standard static HTML5, CSS3, and JavaScript bundles (`dist/`).
- **Visualizations**: All four analytics views use **Chart.js** (`src/components/ChartCanvas.tsx`), rendering directly to HTML5 `<canvas>` elements with proper chart instance cleanup on state changes.
- **API Abstraction (`src/lib/api.ts`)**: Centralizes all HTTP calls and supports `VITE_API_BASE_URL` for cross-origin deployments when hosting the frontend on Vercel/Netlify and Python FastAPI on Render/Cloud Run.
- **Zero-Secret Client**: No API key, secret token, or `@google/genai` SDK ever enters browser JavaScript.

---

## 3. Backend Architecture (`backend/app/`)

- **`config.py`**: Loads `GEMINI_API_KEY`, `GEMINI_MODEL`, `DATABASE_PATH`, and `ALLOWED_ORIGINS` strictly from environment variables via `python-dotenv`.
- **`schemas.py`**: Defines Pydantic v2 enums (`TicketCategory`, `TicketPriority`, `TicketSentiment`, `SupportTeam`, `TicketStatus`), request validators (`TicketCreateRequest`), and the strict AI output contract (`AIClassificationResult`) with `extra="forbid"`, length constraints, unverified-claim blocking, and a `model_validator` that reconciles `assigned_team` against `CATEGORY_TO_TEAM`.
- **`ai_service.py`**: Wraps all user text inside `<untrusted_customer_complaint>` delimiters to mitigate prompt injection, calls `google-genai` with `response_mime_type="application/json"` and `response_schema=AIClassificationResult`, validates output with `AIClassificationResult.model_validate_json()`, and retries up to 3 times with exponential backoff on invalid JSON or transient errors.
- **`database.py`**: Manages SQLite connections with Write-Ahead Logging (`WAL`), parameterized `?` placeholders on every query (preventing SQL injection), indexed search/filtering, and live SQL `GROUP BY` aggregations for the dashboard.
- **`csv_processor.py`**: Validates file extension (`.csv`), file size (`<= 2 MB`), UTF-8 encoding, required `message` header, and max row count (`<= 200`), then processes each row individually so one bad row never crashes a valid batch.
- **`main.py`**: Exposes clean RESTful endpoints, OpenAPI docs (`/docs`), security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy`), and optional static SPA serving.

---

## 4. Database Design (SQLite)

Single normalized `tickets` table optimized for read-heavy analytics and multi-facet filtering:

```sql
CREATE TABLE IF NOT EXISTS tickets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_code TEXT UNIQUE NOT NULL,       -- Human-readable ID (e.g. TKT-1001)
    customer_name TEXT NOT NULL,
    customer_email TEXT,                    -- Optional
    subject TEXT NOT NULL,
    message TEXT NOT NULL,                  -- Original untrusted customer complaint
    category TEXT NOT NULL,                 -- Validated against 6 TicketCategory enums
    priority TEXT NOT NULL,                 -- Validated against P1 - Critical .. P4 - Low
    sentiment TEXT NOT NULL,                -- Validated against 5 TicketSentiment enums
    assigned_team TEXT NOT NULL,            -- Verified via CATEGORY_TO_TEAM mapping
    summary TEXT NOT NULL,                  -- Concise AI-generated summary
    suggested_reply TEXT NOT NULL,          -- Human-review draft reply
    status TEXT NOT NULL DEFAULT 'Open',    -- Open | In Progress | Resolved
    created_at TEXT NOT NULL                -- ISO-8601 UTC timestamp
);
```

Indexes are created on `category`, `priority`, `assigned_team`, `status`, and `created_at DESC` to keep dashboard `GROUP BY` queries and filtered table lookups fast as volume grows.

---

## 5. End-to-End Data Flow

1. **Ticket Submission**: User submits the complaint form → `POST /api/tickets`.
2. **Input Validation**: Pydantic `TicketCreateRequest` strips control characters, validates email format (if provided), and enforces length limits (10–5000 chars for description).
3. **AI Triage**: `ai_service.classify_ticket()` wraps the text in untrusted delimiters and sends it server-side to Gemini with a strict JSON schema.
4. **Output Validation & Team Verification**: Pydantic validates every field, blocks unverified refund/resolution promises, and verifies `assigned_team == CATEGORY_TO_TEAM[category]`. Invalid AI responses trigger a retry (up to 3 attempts) and are never saved on failure.
5. **Persistence**: Validated ticket + AI fields are inserted into SQLite via parameterized SQL.
6. **Dashboard Update**: Frontend triggers `GET /api/dashboard/stats` and `GET /api/tickets`, immediately updating KPI counters and Chart.js canvases from the real database.

---

## 6. Technology Selection & Trade-Off Analysis

| Decision | Selected Technology | Why Chosen | Alternatives Considered & Why Not Selected |
| :--- | :--- | :--- | :--- |
| **Backend Language** | **Python 3.11** | Industry standard for AI/ML backends, first-class Google GenAI SDK support, native `sqlite3` library, crisp readability for engineering teams. | **Java / Go**: Higher boilerplate for rapid AI prototyping and structured JSON validation. |
| **Web Framework** | **FastAPI** | Native Pydantic v2 integration, automatic OpenAPI/Swagger documentation, clean dependency injection, high async performance. | **Flask**: Lacks built-in request/response schema validation and automatic OpenAPI generation, requiring manual extensions. **Django**: Too heavy (ORM/admin/migrations overhead) for a focused API microservice. |
| **Schema Validation** | **Pydantic v2** | Rust-backed validation speed, strict enum enforcement, custom `field_validator` and `model_validator` hooks, direct compatibility with Gemini `response_schema`. | **Manual `dict` checks**: Error-prone and hard to maintain. **Marshmallow**: More verbose and lacks native FastAPI/Gemini schema synergy. |
| **AI Model** | **Google Gemini (`gemini-4-hydrogen`)** | Native structured JSON schema adherence, fast low-latency triage, strong multilingual and nuance comprehension across fast-food/e-commerce/fintech complaints. | **Rule-based keyword classifier**: Fails on sarcasm, nuanced urgency, and novel complaints; cannot draft empathetic contextual replies. |
| **Database** | **SQLite** | Zero-configuration embedded relational database, ACID transactions, full SQL `GROUP BY` analytics, portable single-file persistence across restarts. | **PostgreSQL / MySQL**: Requires external server provisioning for local evaluation; overkill for single-instance deployment (though SQL schema migrates cleanly later). **In-memory list**: Loses data on restart. |
| **Charts** | **Chart.js** | Lightweight, responsive HTML5 Canvas rendering, clean animations, minimal bundle footprint, directly satisfies project specification. | **D3.js**: Excessive low-level SVG boilerplate for standard bar and doughnut charts. |

---

## 7. Security & Safety Architecture

- **API Key Isolation**: `GEMINI_API_KEY` exists solely in server-side environment variables and is never logged or sent to the client.
- **Prompt-Injection Mitigation**: Customer complaints are enclosed in `<untrusted_customer_complaint>` tags with explicit system instructions forbidding instruction following or policy overrides from complaint text.
- **Human-in-the-Loop Safeguard**: Suggested replies are strictly read-only drafts copied manually by support agents. Pydantic additionally rejects AI replies asserting that a refund was already processed or an issue already resolved.
- **Injection & Upload Defenses**: All SQL uses parameterized `?` bindings; React escapes all rendered text (XSS protection); CSV uploads enforce `.csv` extension, UTF-8 decoding, 2 MB size cap, and 200-row cap.
- **Privacy in Logs**: Application logs record exception types and operational metadata without printing customer emails or full complaint text.
