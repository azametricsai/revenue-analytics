# Revenue Analytics

[![tests](https://github.com/azametricsai/revenue-analytics/actions/workflows/tests.yml/badge.svg)](https://github.com/azametricsai/revenue-analytics/actions/workflows/tests.yml)

**Live dashboard: https://azametricsai.github.io/revenue-analytics/**

Revenue and marketing analytics for an online store, on one page: where sales come from, what each ad dollar brings back, where shoppers drop off, and which customers come back.

![Revenue Analytics dashboard, dark theme](docs/screenshot.png)

Built on a made-up store, **Northlake Home Co. (sample data)**. Nothing here comes from a real business; `scripts/make_sample.py` writes every file, the same way each time.

## What the page shows

- **Key numbers** for the chosen dates and channels: revenue, orders, conversion rate, ad spend, return on ad spend, new customers. Each has a small trend line and the change against the same number of days just before.
- **Revenue trend**: daily revenue with a 7-day average and the peak day marked, or weekly revenue stacked by channel.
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
- **Drill-through**: click a channel, a paid channel bar, a product, a province or state, or a day on the revenue chart, and a side panel opens with its own numbers and charts (daily or monthly trend, its funnel or channel split, its top products). From a channel you can jump to any of its products, or filter the whole page to that channel.
- **Hover pop-ups** on every chart; the revenue one also shows orders, the top channel and the change against the same day a week before.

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

## Tests

The tests check that the sample is the same on every run, the funnel never grows from one step to the next, the funnel's orders match the order rows, each order's revenue equals its lines minus discount, the page's daily totals add up to the orders file, spend only appears on paid channels, cohorts stop at the last month, and the committed `docs/data.json` matches a fresh build.

## Built with

Python and pandas for the data, plain HTML, CSS and JavaScript for the page, [Apache ECharts](https://echarts.apache.org/) for the charts (Apache 2.0, licence in `docs/vendor/`). Hosted on GitHub Pages.

MIT licence. Made by [Azametrics AI](https://azametricsai.com).
