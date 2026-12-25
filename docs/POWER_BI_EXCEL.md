# The same numbers in Power BI or Excel

The dashboard is plain HTML so it opens from a link, but most teams will want the same measures in their own
Power BI report or Excel workbook. This page shows how each number on the dashboard is defined, written as DAX,
and how to check that your copy matches.

Everything here uses the sample files from `python scripts/make_sample.py` (Northlake Home Co., made-up data).
The **Download CSV** button on the dashboard gives one row per day and channel and works the same way.

## 1. Load the four files

In Power BI: **Get data → Text/CSV**, once for each file in `data/`. In Excel: **Data → From Text/CSV**, then
**Load To… → Only create connection** and tick **Add this data to the Data Model**, so the DAX below works in
Power Pivot too.

| Table | Key columns | Set the type of |
|---|---|---|
| `orders` | `order_id`, `date`, `channel`, `customer_id` | `date` → Date; `revenue`, `discount`, `cost` → Decimal; `new_customer` → Whole number |
| `order_lines` | `order_id`, `product` | `qty` → Whole number; `unit_price`, `unit_cost` → Decimal |
| `traffic` | `date`, `channel` | all counts → Whole number |
| `spend` | `date`, `channel` | `spend` → Decimal; `clicks`, `impressions` → Whole number |

`revenue` in `orders` is already after discount (the lines added up, minus `discount`), so don't subtract it again.

## 2. Two small tables to filter by

`orders`, `traffic` and `spend` all have a day and a channel, but at different grains, so don't relate them to
each other. Give them shared date and channel tables instead (**Modeling → New table**):

```dax
Dates =
ADDCOLUMNS (
    CALENDAR ( MIN ( orders[date] ), MAX ( orders[date] ) ),
    "Month", FORMAT ( [Date], "yyyy-mm" ),
    "Weekday", FORMAT ( [Date], "ddd" ),
    "Weekday no", WEEKDAY ( [Date], 2 )
)

Channels =
DISTINCT ( UNION ( VALUES ( traffic[channel] ), VALUES ( orders[channel] ) ) )
```

Mark `Dates` as a date table (**Table tools → Mark as date table**, column `Date`). Then relate, all
one-to-many with a single direction:

- `Dates[Date]` → `orders[date]`, `traffic[date]`, `spend[date]`
- `Channels[channel]` → `orders[channel]`, `traffic[channel]`, `spend[channel]`
- `orders[order_id]` → `order_lines[order_id]`

Put slicers on `Dates[Date]` and `Channels[channel]`; that is the dashboard's date range and channel chips.

## 3. The measures

The key numbers at the top of the dashboard:

```dax
Revenue = SUM ( orders[revenue] )

Orders = COUNTROWS ( orders )

Average order = DIVIDE ( [Revenue], [Orders] )

Sessions = SUM ( traffic[sessions] )

Conversion rate = DIVIDE ( [Orders], [Sessions] )

Ad spend = SUM ( spend[spend] )

New customers = SUM ( orders[new_customer] )

Margin = SUM ( orders[revenue] ) - SUM ( orders[cost] )
```

Return on ad spend only counts revenue from channels that have spend, like the dashboard does, so picking
Email and Paid Search together doesn't credit Email's sales to the ads:

```dax
Paid revenue =
CALCULATE ( [Revenue], KEEPFILTERS ( TREATAS ( VALUES ( spend[channel] ), Channels[channel] ) ) )

Return on ad spend = DIVIDE ( [Paid revenue], [Ad spend] )

Cost per new customer =
VAR paidNew =
    CALCULATE ( [New customers], KEEPFILTERS ( TREATAS ( VALUES ( spend[channel] ), Channels[channel] ) ) )
RETURN DIVIDE ( [Ad spend], paidNew )

Click rate = DIVIDE ( SUM ( spend[clicks] ), SUM ( spend[impressions] ) )
```

### Change against the previous period

Each tile on the dashboard compares the chosen days with the same number of days just before them:

```dax
Revenue, previous period =
VAR first = MIN ( Dates[Date] )
VAR last = MAX ( Dates[Date] )
VAR days = DATEDIFF ( first, last, DAY ) + 1
RETURN
    CALCULATE (
        [Revenue],
        DATESBETWEEN ( Dates[Date], first - days, first - 1 )
    )

Revenue change = DIVIDE ( [Revenue] - [Revenue, previous period], [Revenue, previous period] )
```

Swap `[Revenue]` for any other measure to get its change. For conversion rate, show the change in
percentage points instead (`[Conversion rate] - [Conversion rate, previous period]`), since a percent of a percent
is hard to read.

### Funnel

One measure per step, then a funnel visual with the five measures as values:

```dax
Product views = SUM ( traffic[product_views] )
Added to cart = SUM ( traffic[add_to_cart] )
Checkouts = SUM ( traffic[checkouts] )
Funnel orders = SUM ( traffic[orders] )

Cart to checkout = DIVIDE ( [Checkouts], [Added to cart] )
```

`traffic[orders]` and `COUNTROWS ( orders )` agree day by day and channel by channel (a test checks this), so
either can be the last step.

### Top products and category mix

From the lines table; the date and channel slicers reach it through `orders`:

```dax
Units sold = SUM ( order_lines[qty] )

Product sales = SUMX ( order_lines, order_lines[qty] * order_lines[unit_price] )
```

Product sales are before order discounts, as on the dashboard's top products chart, so they add up to a little
more than Revenue.

### 7-day average on the revenue trend

```dax
Revenue, 7-day average =
AVERAGEX ( DATESINPERIOD ( Dates[Date], MAX ( Dates[Date] ), -7, DAY ), [Revenue] )
```

## 4. In Excel without the Data Model

A pivot table on `orders` gets most of the way: rows `date` (grouped by month), columns `channel`, values
**Sum of revenue** and **Count of order_id**. For conversion rate and return on ad spend, put the totals side by
side and divide with a normal formula, for example `=GETPIVOTDATA("revenue", Orders!$A$3) / SUM(spend[spend])`.
Ratios have to be worked out from totals like this: an average of daily conversion rates is not the same number.

## 5. Check that your copy matches

With every date and every channel selected, the sample data gives:

| Measure | Value |
|---|---:|
| Revenue | $9,898,329.15 |
| Orders | 70,928 |
| Average order | $139.55 |
| Sessions | 2,275,576 |
| Conversion rate | 3.12% |
| Ad spend | $775,957.04 |
| Return on ad spend | 5.07x |
| New customers | 43,727 |
| Margin | $6,327,133.15 |

And for one month, November 2026: revenue $695,694.95 from 5,532 orders (November 2025: $529,479.55).

If revenue matches but orders don't, a relationship is probably pointing the wrong way, or `orders` was loaded
twice. If return on ad spend is lower than 5.07x with all channels on, `Paid revenue` is counting every channel.
