"""The 30-day revenue forecast from the dashboard, in Python, plus a backtest of it.

Same method as docs/app.js (keep the two in step):
  forecast for day t = average revenue of days t-365..t-363 (52 weeks back, +/- 1 day)
                       x growth (last 8 weeks / the same 8 weeks a year before)
  band = 10th..90th percentile of actual / forecast over the 30 days before the end,
         forecast as if the data had stopped 30 days earlier.

    python -m revenue_analytics.forecast [docs/data.json]

prints how the method would have done if it had been run at the end of each of the
last 12 months: the error on the next 30 days and how many of those days fell in the band.
"""

import json
import sys
from pathlib import Path

AHEAD, BACK, RECENT = 30, 364, 56


def daily_revenue(report, channels=None):
    chans = channels or report["channels"]
    n = len(report["days"])
    return [sum(report["daily"][c]["revenue"][i] for c in chans) for i in range(n)]


def last_year(rev, t):
    vals = [rev[j] for j in range(t - BACK - 1, t - BACK + 2) if 0 <= j < len(rev)]
    return sum(vals) / len(vals) if vals else None


def growth(rev, end):
    now = sum(rev[end - RECENT + 1:end + 1])
    then = sum(rev[end - RECENT + 1 - BACK:end + 1 - BACK])
    return now / then if then else None


def quantile(values, q):
    b = sorted(values)
    k = (len(b) - 1) * q
    f = int(k)
    return b[f] + (b[min(f + 1, len(b) - 1)] - b[f]) * (k - f)


def forecast(rev, end):
    """Forecast the AHEAD days after index `end`, using only rev[:end + 1]."""
    if end - AHEAD - RECENT - BACK - 1 < 0:
        return None
    g0 = growth(rev, end - AHEAD)
    ratios = []
    for t in range(end - AHEAD + 1, end + 1):
        f0 = last_year(rev, t) * g0
        if f0 > 0:
            ratios.append(rev[t] / f0)
    lo, hi, g = quantile(ratios, 0.1), quantile(ratios, 0.9), growth(rev, end)
    mid = [last_year(rev, end + k) * g for k in range(1, AHEAD + 1)]
    return {"growth": g, "lo_ratio": lo, "hi_ratio": hi, "mid": mid,
            "lo": [m * lo for m in mid], "hi": [m * hi for m in mid]}


def backtest(report, channels=None, months=12):
    """Run the forecast at the end of each of the last `months` full months that have 30 days after them."""
    rev = daily_revenue(report, channels)
    days = report["days"]
    ends = [i for i in range(len(days) - 1) if days[i][:7] != days[i + 1][:7] and i + AHEAD < len(days)]
    rows = []
    for end in ends[-months:]:
        fc = forecast(rev, end)
        if not fc:
            continue
        actual = rev[end + 1:end + 1 + AHEAD]
        inside = sum(lo <= a <= hi for a, lo, hi in zip(actual, fc["lo"], fc["hi"]))
        rows.append({
            "made_on": days[end],
            "growth": round(fc["growth"], 3),
            "forecast_30d": round(sum(fc["mid"]), 2),
            "actual_30d": round(sum(actual), 2),
            "total_error_pct": round(100 * (sum(fc["mid"]) / sum(actual) - 1), 1),
            "daily_error_pct": round(100 * sum(abs(f - a) / a for f, a in zip(fc["mid"], actual)) / AHEAD, 1),
            "days_in_band": inside,
        })
    return rows


def main(path="docs/data.json"):
    report = json.loads(Path(path).read_text())
    rows = backtest(report)
    print(f"{'made on':<12}{'growth':>8}{'forecast':>14}{'actual':>14}{'30-day':>9}{'per day':>9}{'in band':>9}")
    for r in rows:
        print(f"{r['made_on']:<12}{r['growth']:>8.2f}{r['forecast_30d']:>14,.0f}{r['actual_30d']:>14,.0f}"
              f"{r['total_error_pct']:>+8.1f}%{r['daily_error_pct']:>8.1f}%{r['days_in_band']:>6}/{AHEAD}")
    inside = sum(r["days_in_band"] for r in rows)
    print(f"{len(rows)} forecasts, {inside} of {AHEAD * len(rows)} days inside the 80% band "
          f"({100 * inside / (AHEAD * len(rows)):.0f}%)")


if __name__ == "__main__":
    main(*sys.argv[1:])
