"""Application configuration loaded exclusively from environment variables."""

from __future__ import annotations

import os
from pathlib import Path
from dotenv import load_dotenv

# Resolve repository root so both `backend/` and root execution find `.env` and `data/`
REPO_ROOT = Path(__file__).resolve().parents[2]
load_dotenv(REPO_ROOT / ".env")
load_dotenv(Path(__file__).resolve().parents[1] / ".env")


class Settings:
    """Centralized runtime settings with safe defaults and zero hardcoded secrets."""

    GEMINI_API_KEY: str = os.getenv("GEMINI_API_KEY", "").strip()
    GEMINI_MODEL: str = os.getenv("GEMINI_MODEL", "gemini-4-hydrogen").strip() or "gemini-4-hydrogen"

    _raw_db_path: str = os.getenv("DATABASE_PATH", "data/tickets.db").strip() or "data/tickets.db"
    DATABASE_PATH: Path = (
        Path(_raw_db_path) if Path(_raw_db_path).is_absolute() else (REPO_ROOT / _raw_db_path)
    )

    SAMPLE_CSV_PATH: Path = REPO_ROOT / "data" / "sample_tickets.csv"
    EVALUATION_DATASET_PATH: Path = REPO_ROOT / "data" / "evaluation_dataset.json"
    FRONTEND_DIST_DIR: Path = REPO_ROOT / "dist"

    ALLOWED_ORIGINS: list[str] = [
        origin.strip()
        for origin in os.getenv(
            "ALLOWED_ORIGINS",
            "http://localhost:3000,http://localhost:5173,http://127.0.0.1:3000",
        ).split(",")
        if origin.strip()
    ]

    MAX_CSV_SIZE_BYTES: int = 2 * 1024 * 1024  # 2 MB
    MAX_CSV_ROWS: int = 200
    AI_MAX_RETRIES: int = 3


settings = Settings()
