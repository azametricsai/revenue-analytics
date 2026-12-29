import csv
import json
from pathlib import Path

import pytest

from revenue_analytics import build, sample

ROOT = Path(__file__).resolve().parents[1]


@pytest.fixture(scope="module")
def data(tmp_path_factory):
    d = tmp_path_factory.mktemp("data")
    sample.make(d)
    return d


@pytest.fixture(scope="module")
def report(data):
    return build.build(data)


def test_sample_is_repeatable(data, tmp_path):
    sample.make(tmp_path)
    for name in ("orders.csv", "traffic.csv", "spend.csv"):
        assert (tmp_path / name).read_bytes() == (data / name).read_bytes()


def test_funnel_never_grows(data):
    with open(data / "traffic.csv") as f:
        for row in csv.DictReader(f):
            steps = [int(row[k]) for k in ("sessions", "product_views", "add_to_cart", "checkouts", "orders")]
            assert steps == sorted(steps, reverse=True), row


def test_traffic_orders_match_order_rows(data):
    with open(data / "traffic.csv") as f:
        funnel = sum(int(r["orders"]) for r in csv.DictReader(f))
    with open(data / "orders.csv") as f:
        rows = sum(1 for _ in csv.DictReader(f))
    assert funnel == rows


def test_order_revenue_is_lines_minus_discount(data):
    lines = {}
    with open(data / "order_lines.csv") as f:
        for r in csv.DictReader(f):
            lines[r["order_id"]] = lines.get(r["order_id"], 0) + int(r["qty"]) * float(r["unit_price"])
    with open(data / "orders.csv") as f:
        for r in csv.DictReader(f):
            assert abs(lines[r["order_id"]] - float(r["discount"]) - float(r["revenue"])) < 0.02


def test_daily_totals_add_up(report, data):
    total = sum(sum(report["daily"][ch]["revenue"]) for ch in report["channels"])
    with open(data / "orders.csv") as f:
        expected = sum(float(r["revenue"]) for r in csv.DictReader(f))
    assert abs(total - expected) < 1


def test_spend_only_on_paid_channels(report):
    for ch in report["channels"]:
        has = report["daily"][ch]["spend"] is not None
        assert has == (ch in report["paid"])


def test_cohorts_start_at_full_and_stop_at_today(report):
    months = report["months"]
    for c in report["cohorts"]:
        assert c["active"][0] == 1.0
        left = len(months) - months.index(c["month"])
        assert all(v is None for v in c["active"][left:])
        assert all(v is not None and 0 <= v <= 1 for v in c["active"][:left])


def test_heat_grid_counts_every_order(report):
    for ch in report["channels"]:
        assert sum(map(sum, report["heat"][ch])) == sum(report["daily"][ch]["orders"])


def test_committed_dashboard_file_is_current(report):
    shipped = json.loads((ROOT / "docs" / "data.json").read_text())
    assert shipped == json.loads(json.dumps(report, separators=(",", ":")))


def test_forecast_matches_the_page_and_holds_up():
    import re
    from revenue_analytics import forecast as fc

    js = (ROOT / "docs" / "app.js").read_text()
    m = re.search(r"var AHEAD = (\d+), BACK = (\d+), RECENT = (\d+);", js)
    assert m, "forecast constants not found in docs/app.js"
    assert tuple(map(int, m.groups())) == (fc.AHEAD, fc.BACK, fc.RECENT)

    report = json.loads((ROOT / "docs" / "data.json").read_text())
    rows = fc.backtest(report)
    assert len(rows) >= 6
    for r in rows:
        assert abs(r["total_error_pct"]) < 10, r
    inside = sum(r["days_in_band"] for r in rows)
    assert inside / (fc.AHEAD * len(rows)) > 0.6
