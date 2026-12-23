"""Make the sample store data and the dashboard file.

    python scripts/make_sample.py            # data/ and docs/data.json
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from revenue_analytics import build, sample  # noqa: E402

root = Path(__file__).resolve().parents[1]
print(sample.make(root / "data"))
r = build.write(root / "data", root / "docs" / "data.json")
print(f"docs/data.json: {len(r['days'])} days, {len(r['cohorts'])} cohorts")
