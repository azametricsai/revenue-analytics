# Changelog

## Unreleased (planned as 1.0.0)

### Data
- Sample online store **Northlake Home Co.** (made up, labelled as sample everywhere): `scripts/make_sample.py`
  writes daily orders, sessions and funnel steps, ad spend, products and regions for Jan 2025 – Nov 2026, with
  Black Friday, December and January patterns and repeat buying that fades with time.
- `src/revenue_analytics/build.py` turns it into `docs/data.json`, the one file the page reads.

### Dashboard
- Dark and light themes (follows the device, remembers the switch), works on phones.
- Six key numbers with sparklines and the change against the period before; click one to flip it for what is
  behind it.
- Revenue trend (total with a 7-day average and the peak marked, or weekly by channel), channel share, shopping
  funnel with the biggest drop called out, paid channels (spend vs revenue, return per dollar, cost per new
  customer next to 180-day value), cohort retention grid, weekday × hour grid, top products, category mix and
  regions.
- Date presets, custom dates and channel chips; everything follows them.
- Insights strip: five plain-English findings written from the numbers on screen, each with a "Show me" link.
- Drill-through side panel for a channel, product, region or day. It works from the keyboard: Enter on a product
  row opens it, Tab stays inside it, Esc closes it and puts you back where you were.
- Compare with the previous period or the same days a year before (weekdays lined up), with a dotted comparison
  line on the revenue trend.
- 30-day revenue forecast with an 80% band on the trend; method in the README, checked by a backtest in Python
  (`python -m revenue_analytics.forecast`: band caught 71% of days, said plainly).
- Download CSV of the chosen dates and channels, one row per day and channel.
- On phones: regions as horizontal bars, tile notes wrap, funnel counts sit beside short bars.
- Money axes use one style all the way up ($0, $4K, $14K, $1.5M) instead of "$8,000" under "$14.0K".

### Project
- `docs/POWER_BI_EXCEL.md`: the same measures in DAX, the model, Excel pivot notes and check totals.
- Tests and GitHub Actions (tests on every push, the page deployed to GitHub Pages).
