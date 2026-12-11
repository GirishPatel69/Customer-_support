# Customer Support Ticket Triage System

An AI-powered, full-stack customer support triage platform that automatically analyzes incoming complaints using **Google Gemini AI**, validates every structured AI output with **Pydantic v2**, enforces deterministic **category-to-team routing**, persists tickets in **SQLite**, and visualizes live operational analytics with **Chart.js**.

---

## Features

- **Automated AI Ticket Classification**: Classifies customer complaints into 6 categories (`Billing`, `Technical Support`, `Account Access`, `Orders & Shipping`, `Refunds`, `Other`), 4 priority levels (`P1 - Critical` through `P4 - Low`), and 5 sentiments (`Angry`, `Frustrated`, `Neutral`, `Positive`, `Confused`).
- **Strict Pydantic v2 Validation & Retry Logic**: Rejects malformed JSON, invalid enum values, or unsafe unverified refund/resolution claims, automatically retrying failed AI outputs before saving to SQLite.
- **Authoritative Team Routing**: Verifies and reconciles Gemini's recommended team against the deterministic category-to-team mapping (`Billing → Billing Team`, `Technical Support → Technical Team`, `Account Access → Account Support Team`, `Orders & Shipping → Order Support Team`, `Refunds → Refund Team`, `Other → General Support Team`).
- **Human-in-the-Loop Reply Drafting**: Generates polite, professional suggested customer replies with one-click copy. Replies are **never** sent automatically and require human agent review.
- **Interactive Dashboard Analytics**: Four live **Chart.js** visualizations (Volume by Category, Volume by Priority, Sentiment Distribution, and Team-Wise Distribution) plus KPI cards and recent tickets—computed directly from SQLite records.
- **Ticket Management**: Search across ID, customer, email, subject, message, and summary; filter by Category, Priority, Assigned Team, and Status; update workflow status (`Open`, `In Progress`, `Resolved`).
- **Batch CSV Upload & Sample Data**: Upload `.csv` files (up to 2 MB / 200 rows) with required `message` column and optional `customer`, `email`, and `subject` columns. Includes a 40-ticket sample dataset (`data/sample_tickets.csv`) covering fast-food, e-commerce, and fintech scenarios.
- **Live Accuracy Evaluation**: Benchmark Gemini against 20 manually labelled ground-truth tickets (`data/evaluation_dataset.json`) in the UI or via Python CLI to calculate real Overall, Category, Priority, Sentiment, and Team Assignment accuracy.

---

## Technology Stack

| Layer | Technology | Role |
| :--- | :--- | :--- |
| **Primary Backend** | **Python 3.11 + FastAPI + Pydantic v2** (`backend/`) | REST API, strict schema validation, retry logic, CSV processing, SQLite persistence |
| **AI Engine** | **Google Gemini API** (`google-genai` / `@google/genai`, `gemini-4-hydrogen`) | Structured JSON ticket classification, summarization, and draft replies |
| **Database** | **SQLite** (`data/tickets.db`) | Persistent relational storage with parameterized SQL queries and WAL mode |
| **Frontend** | **HTML5, CSS3 (Tailwind CSS), TypeScript/JavaScript, React, Chart.js** | Responsive dark-navy SaaS interface with interactive charts |
| **AI Studio Preview Bridge** | **Node.js + Express + `node:sqlite`** (`server.ts`) | Executes live in Google AI Studio preview using the exact same SQLite schema & API contract, and transparently proxies to FastAPI when `PYTHON_BACKEND_URL` is set |

---

## Project Structure

```text
.
├── backend/                        # Complete Python FastAPI + Pydantic v2 backend
│   ├── app/
│   │   ├── main.py                 # FastAPI routes, CORS, security headers, static mount
│   │   ├── schemas.py              # Pydantic v2 models, enums, category->team rules
│   │   ├── ai_service.py           # Gemini SDK integration, retries, prompt-injection defense
│   │   ├── database.py             # Parameterized SQLite CRUD & dashboard SQL analytics
│   │   ├── csv_processor.py        # CSV file validation & batch triage processing
│   │   └── config.py               # Environment variable configuration
│   ├── tests/
│   │   ├── test_validation.py      # Pydantic & CSV validation unit tests
│   │   ├── test_database.py        # SQLite CRUD & SQL-injection safety tests
│   │   ├── test_api.py             # FastAPI TestClient integration tests
│   │   └── evaluate_accuracy.py    # 20-ticket CLI accuracy evaluation script
│   ├── init_db.py                  # Standalone SQLite initialization script
│   ├── requirements.txt            # Pinned Python dependencies
│   ├── Dockerfile                  # Production Docker image for FastAPI
│   └── Procfile                    # PaaS startup command
├── data/
│   ├── sample_tickets.csv          # 40 realistic fictional support tickets
│   └── evaluation_dataset.json     # 20 manually labelled test tickets
├── src/                            # Frontend UI (React + Tailwind + Chart.js)
│   ├── components/                 # Dashboard, Submit, Ticket Table, CSV, Details, Evaluation
│   ├── lib/api.ts                  # Typed API client (supports VITE_API_BASE_URL)
│   └── types/ticket.ts             # Shared TypeScript interfaces
├── server.ts                       # Preview/proxy server sharing the identical SQLite schema
├── render.yaml                     # Render deployment blueprint (FastAPI + static frontend)
├── .env.example                    # Environment variable placeholders (no secrets)
├── .gitignore                      # Excludes .env, *.db, __pycache__, venv, node_modules
├── README.md
├── TECHNICAL_DOCUMENTATION.md
├── CODE_EXPLANATION.md
└── TESTING.md
```

---

## Installation & Configuration

### 1. Configure Environment Variables

Copy `.env.example` to `.env` in the repository root and set your Gemini API key:

```bash
cp .env.example .env
```

Edit `.env`:

```env
GEMINI_API_KEY="your-real-gemini-api-key"
GEMINI_MODEL="gemini-4-hydrogen"
DATABASE_PATH="data/tickets.db"
ALLOWED_ORIGINS="http://localhost:3000,http://localhost:5173"
```

> **Security Note:** Never commit `.env` or real API keys to GitHub. The `.gitignore` file excludes `.env` and all `.db` files automatically.

---

## How to Run the Application

### Option A: Run with the Python FastAPI + Pydantic Backend (Recommended Production Architecture)

1. **Create a Python virtual environment and install dependencies:**
   ```bash
   cd backend
   python3 -m venv .venv
   source .venv/bin/activate        # On Windows: .venv\Scripts\activate
   pip install -r requirements.txt
   ```
2. **Initialize the SQLite database:**
   ```bash
   python init_db.py
   ```
3. **Start the Python FastAPI server (port 8000):**
   ```bash
   uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
   ```
   Interactive OpenAPI / Swagger docs are available at `http://localhost:8000/docs`.
4. **Build and connect the Frontend:**
   - **Single-origin mode (simplest):** From the repo root, run `npm install && npm run build`. FastAPI automatically serves `dist/` at `http://localhost:8000`.
   - **Dev-proxy mode:** Set `PYTHON_BACKEND_URL=http://127.0.0.1:8000` in `.env` and run `npm run dev` on port `3000`. All `/api/*` requests proxy directly to Python FastAPI.
   - **Separate-origin mode:** Set `VITE_API_BASE_URL=http://localhost:8000` before building/running the frontend and include the frontend origin in FastAPI's `ALLOWED_ORIGINS`.

### Option B: Run in Google AI Studio Preview (Node.js + Native SQLite)

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. The preview server uses the exact same SQLite schema (`data/tickets.db`), REST contract, validation rules, and Gemini API integration.

---

## How to Test the Application

### Automated Python Backend Tests (Pytest)

```bash
cd backend
source .venv/bin/activate
pytest -v
```

### Live 20-Ticket AI Accuracy Evaluation

- **In the Web UI:** Open **AI Evaluation** in the sidebar and click **Run Full Evaluation (20 Tickets)**.
- **Via Python CLI:**
  ```bash
  cd backend
  python tests/evaluate_accuracy.py
  ```

See [TESTING.md](TESTING.md) for the complete test matrix, edge cases, and accuracy methodology.

---

## Screenshots

*(Add screenshots captured from your running environment before submitting your GitHub repository.)*

- `docs/screenshots/dashboard.png` — Interactive Chart.js Analytics Dashboard & KPI Summary
- `docs/screenshots/submit-ticket.png` — Submit Ticket Form with Live Gemini AI Triage Result
- `docs/screenshots/ticket-management.png` — Searchable & Filterable Ticket Table
- `docs/screenshots/csv-upload.png` — Batch CSV Upload & Classification Report
- `docs/screenshots/ticket-details.png` — Ticket Detail View with Copyable Human-Review Reply
- `docs/screenshots/ai-evaluation.png` — 20-Ticket Live Accuracy Evaluation Benchmark

---

## Deployment

This project includes `backend/Dockerfile`, `backend/Procfile`, and `render.yaml` for production hosting.

### Deploying Python FastAPI Backend + Static Frontend Separately (Render / Railway + Vercel)

1. **Deploy the Python Backend (Render / Railway / Cloud Run):**
   - Root directory: `backend`
   - Build command: `pip install -r requirements.txt`
   - Start command: `python init_db.py && uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - Attach a persistent volume (e.g., `/var/data`) and set `DATABASE_PATH=/var/data/tickets.db`.
   - Configure secret environment variable `GEMINI_API_KEY` in the hosting dashboard.
   - Set `ALLOWED_ORIGINS=https://your-frontend-domain.com`.
2. **Deploy the Frontend (Vercel / Netlify / Render Static Site):**
   - Build command: `npm ci && npm run build`
   - Publish directory: `dist`
   - Set build-time environment variable `VITE_API_BASE_URL=https://your-python-api-domain.com`.
3. **Verify Connectivity:**
   - Visit `https://your-python-api-domain.com/api/health` to confirm `{"status": "ok", "backend": "python-fastapi"}`.
   - Submit a test ticket from the hosted frontend and confirm it persists across page reloads.

---

## GitHub Publication Instructions

*(Note: This project has not been automatically pushed to GitHub. Follow these steps on your machine to publish it safely.)*

1. Verify no secrets or local databases are staged:
   ```bash
   git status
   ```
   Confirm `.env` and `data/tickets.db` do **not** appear in untracked or staged files.
2. Initialize Git and create the initial commit:
   ```bash
   git init
   git branch -M main
   git add .
   git commit -m "Initial commit: AI-Powered Customer Support Ticket Triage System"
   ```
3. Create a new public repository on GitHub (e.g., `customer-support-ticket-triage-system`) without initializing an extra README.
4. Connect the remote and push:
   ```bash
   git remote add origin https://github.com/<your-username>/customer-support-ticket-triage-system.git
   git push -u origin main
   ```
5. Verify on GitHub that `.env.example`, `README.md`, `backend/`, `src/`, `data/`, and all documentation files are visible while `.env` and `*.db` remain excluded.
