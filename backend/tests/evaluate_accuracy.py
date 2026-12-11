"""Standalone CLI script to measure real Gemini classification accuracy against 20 labelled tickets."""

from __future__ import annotations

import json
import sys
from pathlib import Path

# Allow running directly as `python tests/evaluate_accuracy.py` from backend/
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.ai_service import classify_ticket
from app.config import settings
from app.schemas import EvaluationDatasetItem


def main() -> None:
    dataset_path = settings.EVALUATION_DATASET_PATH
    if not dataset_path.exists():
        print(f"ERROR: Evaluation dataset not found at {dataset_path}")
        sys.exit(1)

    raw_items = json.loads(dataset_path.read_text(encoding="utf-8"))
    items = [EvaluationDatasetItem.model_validate(item) for item in raw_items]

    cat_hits = 0
    pri_hits = 0
    sent_hits = 0
    team_hits = 0
    succeeded = 0

    print(f"\nRunning Gemini classification evaluation on {len(items)} labelled tickets...\n")
    print(f"{'ID':<8} {'Cat':<5} {'Pri':<5} {'Sent':<5} {'Team':<5} Subject")
    print("-" * 78)

    for item in items:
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

            print(
                f"{item.id:<8} "
                f"{'OK' if c_ok else 'MISS':<5} "
                f"{'OK' if p_ok else 'MISS':<5} "
                f"{'OK' if s_ok else 'MISS':<5} "
                f"{'OK' if t_ok else 'MISS':<5} "
                f"{item.subject[:42]}"
            )
        except Exception as exc:
            print(f"{item.id:<8} ERR   ERR   ERR   ERR   {item.subject[:32]} ({exc})")

    total = max(len(items), 1)
    cat_acc = (cat_hits / total) * 100
    pri_acc = (pri_hits / total) * 100
    sent_acc = (sent_hits / total) * 100
    team_acc = (team_hits / total) * 100
    overall = ((cat_hits + pri_hits + sent_hits + team_hits) / (total * 4)) * 100

    print("\n" + "=" * 78)
    print(f"Evaluated:          {succeeded}/{len(items)}")
    print(f"Overall Accuracy:   {overall:.1f}%")
    print(f"Category Accuracy:  {cat_acc:.1f}% ({cat_hits}/{len(items)})")
    print(f"Priority Accuracy:  {pri_acc:.1f}% ({pri_hits}/{len(items)})")
    print(f"Sentiment Accuracy: {sent_acc:.1f}% ({sent_hits}/{len(items)})")
    print(f"Team Assignment:    {team_acc:.1f}% ({team_hits}/{len(items)})")
    print("=" * 78)


if __name__ == "__main__":
    main()
