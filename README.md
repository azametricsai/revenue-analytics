# Revenue Analytics

[![tests](https://github.com/azametricsai/revenue-analytics/actions/workflows/tests.yml/badge.svg)](https://github.com/azametricsai/revenue-analytics/actions/workflows/tests.yml)

**Live dashboard: https://azametricsai.github.io/revenue-analytics/**

Revenue and marketing analytics for an online store, on one page: where sales come from, what each ad dollar brings back, where shoppers drop off, and which customers come back.

![Revenue Analytics dashboard, dark theme: KPI tiles, smart insights, revenue trend with the 30-day forecast band and the previous period dotted](docs/screenshot.png)

Built on a made-up store, **Northlake Home Co. (sample data)**. Nothing here comes from a real business; `scripts/make_sample.py` writes every file, the same way each time.

## What the page shows

- **Key numbers** for the chosen dates and channels: revenue, orders, conversion rate, ad spend, return on ad spend, new customers. Each has a small trend line and the change against the same number of days just before.
- **Revenue trend**: daily revenue with a 7-day average and the peak day marked, or weekly revenue stacked by channel. When the range ends on the last day of data, a dashed line shows the next 30 days with a shaded band (see *Forecast* below).
- **Where revenue comes from**: share by channel.
- **Shopping funnel**: sessions, product views, add to cart, checkout, order, with the rate at each step and the biggest drop called out.
- **Paid channels**: ad spend next to the revenue it brought, return per dollar, click rate, cost per new customer, and what a new customer from that channel spends in their first 180 days.
- **Customers who come back**: a cohort grid of new customers by month and the share who ordered again 1 to 12 months later.
- **When people buy**: orders by weekday and hour.
- **Top products, category mix by month, revenue by province and state.**

Pick a date range (30 days, 90 days, year to date, 12 months, all, or your own dates) and click channels to focus on one or a few; every chart follows. Light and dark themes, works on phones.

### Interactions

- **Flip cards**: click any key number and it turns over to show what is behind it (revenue by channel and the best day, new vs returning orders, conversion by channel, spend and cost per click, return per ad dollar by channel, first orders by channel).
- **Smart insights**: five short findings written from the numbers on screen, for example which channel moved revenue most against the previous period, which paid channel earns more per ad dollar, the weakest funnel step, the fastest-rising product and the busiest hour. They are plain rules over the data (no language model), so they always match the charts. Each has a "Show me" link.
- **Drill-through**: click a channel, a paid channel bar, a product, a province or state, or a day on the revenue chart, and a side panel opens with its own numbers and charts (daily or monthly trend, its funnel or channel split, its top products). From a channel you can jump to any of its products, or filter the whole page to that channel. From the keyboard, Enter on a product row opens the panel, Tab stays inside it and Esc takes you back to the row.
- **Compare with** (the "vs" menu): the KPI changes, the backs of the tiles and the insights compare the chosen dates either with the same number of days just before, or with the same days a year earlier (52 weeks back, so a Monday is compared with a Monday). On the revenue trend the compared period shows as a dotted grey 7-day average, and the tooltip gives that day's revenue. If the data doesn't reach back far enough, the changes are left blank.
- **Download CSV** (the arrow button at the top): one row per day and channel for the dates and channels you have picked, with sessions, funnel steps, orders, revenue, margin, discount, new customers and ad spend. It opens straight in Excel or Power BI.
- **Hover pop-ups** on every chart; the revenue one also shows orders, the top channel and the change against the same day a week before.

### Forecast

The 30-day forecast is deliberately simple, so anyone can check it by hand:

1. **Same days last year.** For each future day, take revenue on the day 52 weeks earlier (so a Saturday is
   compared with a Saturday), averaged with the day either side to smooth out one-off spikes.
2. **Scale by recent growth.** Multiply by how the last 8 weeks compare with the same 8 weeks a year before.
   On the sample data that is about 1.28 with all channels on.
3. **Band from a backtest.** Run the same two steps as if the data had stopped 30 days earlier, and compare
   with what actually happened. The band runs from the 10th to the 90th percentile of actual ÷ forecast,
   so about 80% of those past days fell inside it.

**How well it holds up.** `python -m revenue_analytics.forecast` reruns the forecast as if it had been made
at the end of each month from March to October 2026 (the months with a full year behind them and 30 days after),
then compares with what happened:

| Made on | Growth | Forecast, next 30 days | Actual | 30-day total off by | Average daily error | Days in band |
|---|---|---|---|---|---|---|
| Mar 31, 2026 | 1.25 | $448,642 | $441,958 | +1.5% | 8.2% | 19 / 30 |
| Apr 30 | 1.24 | $427,008 | $420,264 | +1.6% | 9.9% | 21 / 30 |
| May 31 | 1.23 | $410,197 | $420,025 | −2.3% | 11.0% | 18 / 30 |
| Jun 30 | 1.25 | $427,242 | $428,285 | −0.2% | 9.1% | 26 / 30 |
| Jul 31 | 1.26 | $446,410 | $429,664 | +3.9% | 10.5% | 25 / 30 |
| Aug 31 | 1.24 | $445,504 | $460,561 | −3.3% | 7.8% | 21 / 30 |
| Sep 30 | 1.25 | $477,803 | $481,513 | −0.8% | 7.6% | 22 / 30 |
| Oct 31 | 1.26 | $678,968 | $695,695 | −2.4% | 12.2% | 19 / 30 |

The 30-day total was within 4% every time; single days are noisier (about 8–12% off on average).
The band caught **171 of 240 days (71%)**, not the 80% it is drawn for: it is fitted on only 30 days,
so it comes out a little narrow. Read it as a rough range, not a promise. A test reruns this backtest
and fails if any 30-day total is more than 10% off or the band catches fewer than 60% of days.
The Python copy (`src/revenue_analytics/forecast.py`) and the page use the same steps; the test also checks
they use the same settings.

Because it uses last year, it knows about Black Friday, December and the January dip without any extra rules.
It follows the channel filter. It doesn't know about anything new, such as a sale that didn't happen last year,
and it needs at least 15 months of history. The tooltip on each future day shows the forecast, the band and
the growth factor used.

## What the sample shows

Over the whole sample (Jan 2025 to Nov 2026) unless a period is named. These are the same numbers the page
shows with "All" picked; they describe made-up data, so read them as what the dashboard can tell a store owner.

- **Growth:** Jan–Nov 2026 revenue $5.20M, up 25.0% on Jan–Nov 2025 ($4.16M). November 2026 alone was
  $695,695, up 31.4% on November 2025; the best day was Black Friday, Nov 27, 2026, at $50,195.
- **Where it comes from:** Paid Search brings 26% of revenue, Email 20%, Organic Search 20%, Direct 19%,
  Paid Social 14% and Referral 2%.
- **Ads:** Paid Search returns $5.91 per ad dollar against $3.99 for Paid Social. A new customer costs $27.89 from
  search and $38.58 from social, and spends $201.46 against $179.49 in their first 180 days, so search wins on
  both ends.
- **Funnel:** 58% of sessions look at a product but only 16% of those add one to the cart, by far the biggest drop;
  after that, 55% of carts reach checkout and 62% of checkouts become an order. 3.12% of sessions end in an order.
- **Coming back:** half of the customers who first came from Email (52.7%) order again within 180 days, against
  23.7% of those from Paid Social.

## Run it

```
pip install -e ".[dev]"
python scripts/make_sample.py   # data/*.csv and docs/data.json
pytest -q
cd docs && python -m http.server   # then open http://localhost:8000
```

## Data

| File | One row per | Columns |
|---|---|---|
| `orders.csv` | order | date, hour, channel, customer, new or returning, region, items, revenue, discount, cost |
| `order_lines.csv` | product on an order | product, category, qty, price, cost |
| `traffic.csv` | day and channel | sessions, product views, add to cart, checkouts, orders |
| `spend.csv` | day and paid channel | spend, clicks, impressions |

Two years of days (Jan 2025 to Nov 2026), six channels (Paid Search, Paid Social, Email, Organic Search, Direct, Referral), 24 products in 5 categories, 16 provinces and states in Canada and the USA. About 71,000 orders and $9.9M of revenue over the period. Black Friday, the December run-up and a January sale show up the way they would in a real store; repeat orders fade with time since the last one.

`src/revenue_analytics/build.py` turns the CSV files into `docs/data.json`, the one file the page reads. Most numbers are kept per day (or month) and channel so the page can add them up for any filter; cohorts and the weekday grid are worked out over the whole period.

## Power BI and Excel

[`docs/POWER_BI_EXCEL.md`](docs/POWER_BI_EXCEL.md) rebuilds the same numbers in Power BI or Excel: loading the four CSV files, a date and a channel table, every dashboard measure written in DAX (including return on ad spend that only counts paid channels, and the change against the previous period), and the totals your copy should show on the sample data.

## Tests

The tests check that the sample is the same on every run, the funnel never grows from one step to the next, the funnel's orders match the order rows, each order's revenue equals its lines minus discount, the page's daily totals add up to the orders file, spend only appears on paid channels, cohorts stop at the last month, and the committed `docs/data.json` matches a fresh build.

## Built with

Python and pandas for the data, plain HTML, CSS and JavaScript for the page, [Apache ECharts](https://echarts.apache.org/) for the charts (Apache 2.0, licence in `docs/vendor/`). Hosted on GitHub Pages.

MIT licence. Made by [Azametrics AI](https://azametricsai.com).
