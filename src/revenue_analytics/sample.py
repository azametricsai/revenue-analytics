"""Make the sample data for a made-up online store.

Northlake Home Co. does not exist. Every number here comes from this script,
seeded so the same files come out every time. The point is to have data that
behaves like a real store: weekends and Mondays differ, November spikes,
paid channels cost money, some customers come back and most do not.

Writes four CSV files into the output folder:
  orders.csv       one row per order
  order_lines.csv  one row per product on an order
  traffic.csv      one row per day and channel: sessions down the funnel
  spend.csv        one row per day and paid channel: ad spend, clicks
"""

from __future__ import annotations

import csv
import math
import random
from dataclasses import dataclass
from datetime import date, timedelta
from pathlib import Path

START = date(2025, 1, 1)
WARM_UP = date(2024, 1, 1)  # the store already has customers when the data starts
END = date(2026, 11, 30)
SEED = 20261222

CHANNELS = ["Paid Search", "Paid Social", "Email", "Organic Search", "Direct", "Referral"]
PAID = {"Paid Search", "Paid Social"}


@dataclass(frozen=True)
class Channel:
    sessions: float      # average daily sessions at the start
    growth: float        # yearly growth in sessions
    view: float          # share of sessions that view a product
    cart: float          # share of viewers that add to cart
    checkout: float      # share of carts that start checkout
    buy: float           # share of checkouts that order
    cpc: float = 0.0     # cost per click (paid only); a session is a click
    new_share: float = 0.75  # share of orders from first-time customers


PROFILE = {
    "Paid Search": Channel(620, 0.18, 0.62, 0.17, 0.55, 0.62, cpc=0.74, new_share=0.86),
    "Paid Social": Channel(780, 0.32, 0.48, 0.11, 0.48, 0.55, cpc=0.41, new_share=0.92),
    "Email": Channel(210, 0.22, 0.71, 0.24, 0.63, 0.70, new_share=0.12),
    "Organic Search": Channel(540, 0.27, 0.58, 0.15, 0.54, 0.63, new_share=0.76),
    "Direct": Channel(330, 0.15, 0.66, 0.19, 0.60, 0.68, new_share=0.45),
    "Referral": Channel(95, 0.10, 0.60, 0.16, 0.55, 0.62, new_share=0.66),
}

# (name, category, price, unit cost, popularity)
PRODUCTS = [
    ("Linen Duvet Cover", "Bedding", 139.0, 52.0, 1.3),
    ("Waffle Bath Towel Set", "Bath", 64.0, 21.0, 1.6),
    ("Stoneware Dinner Plates (4)", "Kitchen", 58.0, 19.0, 1.4),
    ("Cast Iron Skillet 10in", "Kitchen", 49.0, 18.0, 1.2),
    ("Merino Throw Blanket", "Living", 119.0, 44.0, 1.1),
    ("Ceramic Table Lamp", "Lighting", 96.0, 37.0, 0.8),
    ("Oak Serving Board", "Kitchen", 42.0, 14.0, 1.0),
    ("Percale Sheet Set", "Bedding", 112.0, 39.0, 1.2),
    ("Glass Storage Jars (6)", "Kitchen", 36.0, 11.0, 1.5),
    ("Wool Area Rug 5x8", "Living", 289.0, 118.0, 0.45),
    ("Scented Soy Candle", "Living", 26.0, 7.0, 2.2),
    ("Bamboo Bath Mat", "Bath", 38.0, 12.0, 1.0),
    ("Pendant Light Rattan", "Lighting", 148.0, 58.0, 0.5),
    ("Down Alternative Pillow", "Bedding", 54.0, 17.0, 1.4),
    ("Chef Knife 8in", "Kitchen", 89.0, 31.0, 0.9),
    ("Velvet Cushion Cover", "Living", 32.0, 9.0, 1.7),
    ("Shower Curtain Organic", "Bath", 46.0, 15.0, 0.9),
    ("Brass Floor Lamp", "Lighting", 219.0, 86.0, 0.35),
    ("Enamel Dutch Oven", "Kitchen", 159.0, 63.0, 0.7),
    ("Weighted Blanket", "Bedding", 169.0, 66.0, 0.6),
    ("Hand Soap Refill Kit", "Bath", 24.0, 6.0, 1.8),
    ("Woven Storage Basket", "Living", 44.0, 14.0, 1.3),
    ("Coffee Grinder Burr", "Kitchen", 129.0, 54.0, 0.55),
    ("LED Reading Light", "Lighting", 58.0, 20.0, 0.8),
]

# (region, country, weight)
REGIONS = [
    ("Ontario", "Canada", 24), ("British Columbia", "Canada", 9), ("Quebec", "Canada", 8),
    ("Alberta", "Canada", 7), ("Manitoba", "Canada", 2), ("Nova Scotia", "Canada", 2),
    ("Saskatchewan", "Canada", 1.5), ("New York", "USA", 9), ("California", "USA", 10),
    ("Texas", "USA", 6), ("Illinois", "USA", 4), ("Washington", "USA", 4),
    ("Massachusetts", "USA", 3), ("Florida", "USA", 4.5), ("Michigan", "USA", 2.5),
    ("Pennsylvania", "USA", 3),
]

# how likely a past buyer is to buy again, by the channel that first brought them
LOYALTY = {"Paid Search": 0.45, "Paid Social": 0.28, "Email": 0.8, "Organic Search": 0.55,
           "Direct": 0.7, "Referral": 0.6}

WEEKDAY = [1.06, 1.0, 0.97, 0.99, 0.94, 0.88, 1.08]  # Mon..Sun traffic
HOURS = [0.2, 0.12, 0.08, 0.06, 0.07, 0.14, 0.32, 0.55, 0.78, 0.92, 1.0, 1.05,
         1.12, 1.08, 1.0, 0.98, 1.02, 1.1, 1.22, 1.38, 1.46, 1.3, 0.92, 0.48]

# weekends start later and stay busy through the afternoon
WEEKEND_HOURS = [0.3, 0.2, 0.12, 0.08, 0.06, 0.07, 0.12, 0.25, 0.48, 0.8, 1.12, 1.3,
                 1.36, 1.34, 1.3, 1.26, 1.2, 1.12, 1.08, 1.12, 1.14, 1.04, 0.8, 0.5]


def _near(last_seen: list[int], day: int, rnd: random.Random) -> int:
    """A customer whose last order was close to the given day."""
    lo, hi = 0, len(last_seen) - 1
    # first orders are added in time order, so first-order days are sorted; the
    # list of last orders is close enough to sorted for a nearby pick
    while lo < hi:
        mid = (lo + hi) // 2
        if last_seen[mid] < day:
            lo = mid + 1
        else:
            hi = mid
    return max(0, min(len(last_seen) - 1, lo + int(rnd.gauss(0, 40))))


def season(d: date) -> float:
    """Demand on a day compared with an ordinary day."""
    m = 1.0 + 0.08 * math.cos(2 * math.pi * (d.timetuple().tm_yday - 15) / 365)
    if d.month == 12 and d.day <= 20:
        m *= 1.35
    if d.month == 12 and d.day >= 24:
        m *= 0.7
    if d.month == 11:
        # Black Friday: fourth Friday of November, plus the run-up and Cyber Monday
        first = date(d.year, 11, 1)
        bf = first + timedelta(days=(4 - first.weekday()) % 7 + 21)
        gap = (d - bf).days
        if gap in (0, 3):
            m *= 2.9 if gap == 0 else 2.2
        elif 1 <= gap <= 2:
            m *= 1.9
        elif -10 <= gap < 0:
            m *= 1.25
    if d.month == 1 and d.day <= 10:
        m *= 1.15  # January sale
    return m


def make(out: Path) -> dict:
    rnd = random.Random(SEED)
    out.mkdir(parents=True, exist_ok=True)
    pweights = [p[4] for p in PRODUCTS]
    rweights = [r[2] for r in REGIONS]
    customers: list[tuple[int, str, str]] = []  # (customer id, region, first channel)
    last_seen: list[int] = []
    order_id = 100000
    counts = {"orders": 0, "lines": 0, "days": 0}

    with open(out / "orders.csv", "w", newline="") as fo, \
         open(out / "order_lines.csv", "w", newline="") as fl, \
         open(out / "traffic.csv", "w", newline="") as ft, \
         open(out / "spend.csv", "w", newline="") as fs:
        wo, wl, wt, ws = csv.writer(fo), csv.writer(fl), csv.writer(ft), csv.writer(fs)
        wo.writerow(["order_id", "date", "hour", "channel", "customer_id", "new_customer",
                     "region", "country", "items", "revenue", "discount", "cost"])
        wl.writerow(["order_id", "product", "category", "qty", "unit_price", "unit_cost"])
        wt.writerow(["date", "channel", "sessions", "product_views", "add_to_cart",
                     "checkouts", "orders"])
        ws.writerow(["date", "channel", "spend", "clicks", "impressions"])

        d = WARM_UP
        day_no = 0
        while d <= END:
            years = (d - START).days / 365.0
            s = season(d) * WEEKDAY[d.weekday()]
            promo = d.month == 11 or (d.month == 12 and d.day <= 20)
            for ch in CHANNELS:
                p = PROFILE[ch]
                lift = s if ch != "Email" else s * (1.6 if promo else 1.0)
                mean = p.sessions * (1 + p.growth) ** years * lift
                sessions = max(0, int(rnd.gauss(mean, mean * 0.07)))
                # funnel steps with a little day-to-day wobble
                views = int(sessions * min(0.95, p.view * rnd.uniform(0.95, 1.05)))
                conv = 1.08 if promo else 1.0
                carts = int(views * p.cart * conv * rnd.uniform(0.92, 1.08))
                checks = int(carts * p.checkout * rnd.uniform(0.93, 1.07))
                orders = int(checks * p.buy * rnd.uniform(0.94, 1.06))
                keep = d >= START
                if keep:
                    wt.writerow([d.isoformat(), ch, sessions, views, carts, checks, orders])
                if ch in PAID and keep:
                    cpc = p.cpc * (1.45 if promo else 1.0) * (1 + 0.06 * years) * rnd.uniform(0.92, 1.08)
                    ctr = 0.031 if ch == "Paid Search" else 0.011
                    ws.writerow([d.isoformat(), ch, round(sessions * cpc, 2), sessions,
                                 int(sessions / ctr * rnd.uniform(0.9, 1.1))])
                for _ in range(orders):
                    order_id += 1
                    hour = rnd.choices(range(24), WEEKEND_HOURS if d.weekday() >= 5 else HOURS)[0]
                    is_new = rnd.random() < p.new_share or not customers
                    if is_new:
                        cid = 50000 + len(customers)
                        region = rnd.choices(REGIONS, rweights)[0]
                        customers.append((cid, region[0], ch))
                        last_seen.append(day_no)
                        idx = len(customers) - 1
                    else:
                        # returning buyers lean to people who bought recently
                        idx = -1
                        for _try in range(12):
                            # how long since their last order: most come back within
                            # a few months, a long tail much later
                            back = int(rnd.expovariate(1 / 95))
                            k = _near(last_seen, day_no - back, rnd)
                            stay = LOYALTY[customers[k][2]]
                            if rnd.random() < stay:
                                idx = k
                                break
                        if idx < 0:
                            idx = len(customers) - 1 - int(rnd.random() * min(500, len(customers)))
                        cid = customers[idx][0]
                        last_seen[idx] = day_no
                        region = next(r for r in REGIONS if r[0] == customers[idx][1])
                    n_items = rnd.choices([1, 2, 3, 4], [0.52, 0.30, 0.13, 0.05])[0]
                    rev = cost = 0.0
                    items = 0
                    for prod in rnd.choices(PRODUCTS, pweights, k=n_items):
                        qty = 1 if prod[2] > 80 else rnd.choices([1, 2, 3], [0.7, 0.22, 0.08])[0]
                        if keep:
                            wl.writerow([order_id, prod[0], prod[1], qty, prod[2], prod[3]])
                            counts["lines"] += 1
                        rev += qty * prod[2]
                        cost += qty * prod[3]
                        items += qty
                    disc = 0.0
                    if promo and rnd.random() < 0.6:
                        disc = round(rev * rnd.choice([0.15, 0.2, 0.25]), 2)
                    elif ch == "Email" and rnd.random() < 0.35:
                        disc = round(rev * 0.1, 2)
                    if keep:
                        wo.writerow([order_id, d.isoformat(), hour, ch, cid, int(is_new), region[0],
                                     region[1], items, round(rev - disc, 2), disc, round(cost, 2)])
                        counts["orders"] += 1
            counts["days"] += d >= START
            d += timedelta(days=1)
            day_no += 1
    counts["customers"] = len(customers)
    return counts


if __name__ == "__main__":
    import sys

    target = Path(sys.argv[1] if len(sys.argv) > 1 else "data")
    print(make(target))
