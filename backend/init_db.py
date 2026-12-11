"""Standalone database initialization script for the Customer Support Ticket Triage System."""

from app.config import settings
from app.database import init_db


def main() -> None:
    init_db()
    print(f"Initialized SQLite database at: {settings.DATABASE_PATH}")


if __name__ == "__main__":
    main()
