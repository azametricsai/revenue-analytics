"""Turn the raw store files into the one JSON file the dashboard reads.

The page filters by date range and channel in the browser, so most numbers
are kept per day (or per month) and per channel, and added up on the page.
Cohorts and the hour-by-weekday grid are worked out here over the whole period.
"""

from __future__ import annotations

import json
from pathlib import Path

import pandas as pd

from .sample import CHANNELS, PAID

COHORT_MONTHS = 12


def _r(values, nd=2):
    return [round(float(v), nd) for v in values]


def build(data: Path) -> dict:
    orders = pd.read_csv(data / "orders.csv", parse_dates=["date"])
    lines = pd.read_csv(data / "order_lines.csv")
    traffic = pd.read_csv(data / "traffic.csv", parse_dates=["date"])
    spend = pd.read_csv(data / "spend.csv", parse_dates=["date"])

    days = pd.date_range(traffic.date.min(), traffic.date.max(), freq="D")
    months = pd.period_range(days[0], days[-1], freq="M")
    orders["month"] = orders.date.dt.to_period("M")
    orders["margin"] = orders.revenue - orders.cost

    daily = {}
    o_day = orders.groupby(["channel", "date"]).agg(
        revenue=("revenue", "sum"), margin=("margin", "sum"), discount=("discount", "sum"),
        new_customers=("new_customer", "sum"), orders=("order_id", "count"))
    for ch in CHANNELS:
        t = traffic[traffic.channel == ch].drop(columns="channel").set_index("date").reindex(days, fill_value=0)
        s = spend[spend.channel == ch].drop(columns="channel").set_index("date").reindex(days, fill_value=0)
        o = o_day.loc[ch].reindex(days, fill_value=0) if ch in o_day.index.levels[0] else None
        daily[ch] = {
            "sessions": [int(v) for v in t.sessions],
            "views": [int(v) for v in t.product_views],
            "carts": [int(v) for v in t.add_to_cart],
            "checkouts": [int(v) for v in t.checkouts],
            "orders": [int(v) for v in o.orders],
            "revenue": _r(o.revenue),
            "margin": _r(o.margin),
            "discount": _r(o.discount),
            "new_customers": [int(v) for v in o.new_customers],
            "spend": _r(s.spend) if ch in PAID else None,
            "impressions": [int(v) for v in s.impressions] if ch in PAID else None,
        }

    # products, categories and regions: per month and channel
    li = lines.merge(orders[["order_id", "channel", "month"]], on="order_id")
    li["revenue"] = li.qty * li.unit_price
    month_idx = {m: i for i, m in enumerate(months)}

    def grid(df, key, value):
        out = {}
        for (k, ch, m), v in df.groupby([key, "channel", "month"])[value].sum().items():
            out.setdefault(k, {c: [0] * len(months) for c in CHANNELS})[ch][month_idx[m]] = round(float(v), 2)
        return out

    products = grid(li, "product", "revenue")
    units = grid(li, "product", "qty")
    categories = grid(li, "category", "revenue")
    regions = grid(orders, "region", "revenue")
    region_country = dict(orders[["region", "country"]].drop_duplicates().values)
    prod_cat = dict(lines[["product", "category"]].drop_duplicates().values)

    # cohorts: customers grouped by the month of their first order
    # only customers whose first order is inside the data (new_customer = 1)
    first = orders[orders.new_customer == 1].groupby("customer_id").agg(first=("month", "min"))
    o2 = orders.join(first, on="customer_id", how="inner")
    o2["age"] = (o2.month - o2["first"]).apply(lambda x: x.n)
    cohorts = []
    for m in months:
        members = o2[o2["first"] == m]
        size = members.customer_id.nunique()
        if not size:
            continue
        active = members.groupby("age").customer_id.nunique()
        left = len(months) - month_idx[m]
        row = [round(float(active.get(k, 0)) / size, 4) if k < left else None
               for k in range(COHORT_MONTHS + 1)]
        cohorts.append({"month": str(m), "customers": int(size), "active": row})

    # value of a customer by the channel of their first order (first 180 days)
    firsts = orders[orders.new_customer == 1].sort_values(["date", "order_id"]).groupby("customer_id").first()
    o3 = orders.join(firsts[["date", "channel"]].rename(columns={"date": "d0", "channel": "ch0"}),
                     on="customer_id", how="inner")
    window = o3[(o3.date - o3.d0).dt.days < 180]
    cutoff = days[-1] - pd.Timedelta(days=180)
    eligible = firsts[firsts.date <= cutoff].index
    w = window[window.customer_id.isin(eligible)]
    ltv = (w.groupby("ch0").revenue.sum() / w.groupby("ch0").customer_id.nunique()).round(2)
    repeat = (w.groupby(["ch0", "customer_id"]).size() > 1).groupby("ch0").mean().round(4)

    # when people buy: weekday x hour, per channel, whole period
    orders["wd"] = orders.date.dt.weekday
    heat = {}
    for ch in CHANNELS:
        g = orders[orders.channel == ch].groupby(["wd", "hour"]).size()
        heat[ch] = [[int(g.get((wd, h), 0)) for h in range(24)] for wd in range(7)]

    return {
        "store": "Northlake Home Co.",
        "sample": True,
        "note": "Made-up store. Every number comes from scripts/make_sample.py, not from a real business.",
        "currency": "USD",
        "start": str(days[0].date()),
        "end": str(days[-1].date()),
        "channels": CHANNELS,
        "paid": sorted(PAID),
        "days": [str(d.date()) for d in days],
        "months": [str(m) for m in months],
        "daily": daily,
        "products": products,
        "product_units": units,
        "product_category": prod_cat,
        "categories": categories,
        "regions": regions,
        "region_country": region_country,
        "cohorts": cohorts,
        "ltv_180": {ch: float(ltv.get(ch, 0)) for ch in CHANNELS},
        "repeat_180": {ch: float(repeat.get(ch, 0)) for ch in CHANNELS},
        "heat": heat,
    }


def write(data: Path, target: Path) -> dict:
    report = build(data)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(report, separators=(",", ":")))
    return report


if __name__ == "__main__":
    import sys

    src = Path(sys.argv[1] if len(sys.argv) > 1 else "data")
    dst = Path(sys.argv[2] if len(sys.argv) > 2 else "docs/data.json")
    r = write(src, dst)
    print(f"{dst}: {len(r['days'])} days, {len(r['cohorts'])} cohorts, {dst.stat().st_size // 1024} KB")
