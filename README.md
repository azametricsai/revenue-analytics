# Revenue Analytics

Revenue and marketing analytics for an online store: where sales come from, what each ad dollar brings back, where shoppers drop off, and which customers come back.

Built on a made-up store, **Northlake Home Co. (sample data)**. Nothing here comes from a real business; `scripts/make_sample.py` writes every file, the same way each time.

## Run it

```
pip install -e ".[dev]"
python scripts/make_sample.py   # data/*.csv and docs/data.json
pytest -q
```

## Data

| File | One row per | Columns |
|---|---|---|
| `orders.csv` | order | date, hour, channel, customer, new or returning, region, items, revenue, discount, cost |
| `order_lines.csv` | product on an order | product, category, qty, price, cost |
| `traffic.csv` | day and channel | sessions, product views, add to cart, checkouts, orders |
| `spend.csv` | day and paid channel | spend, clicks, impressions |

Two years of days (Jan 2025 to Nov 2026), six channels (Paid Search, Paid Social, Email, Organic Search, Direct, Referral), 24 products in 5 categories, 16 provinces and states in Canada and the USA.
