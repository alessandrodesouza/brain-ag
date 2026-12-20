# Dashboard

Totals of all farms, for charts.

## Sub-features

- `totals`, `by-state`, `by-crop`

## How to get to it (user POV)

- `GET /farm/dashboard/totalizers`

## Driving it with verify.mjs

Preconditions: baseline with no writes yet.

- **Seed totals:** `req GET /farm/dashboard/totalizers` → 3 farms, total 15000, cultivable 4900, vegetation 6000; by state SP 4200 and MG 700; by crop soy 1800, corn 2500, coffee 600.
- **Cross-check:** `sql 'select state, sum("cultivableArea") from farms group by state'` → same state numbers.
- **After a farm is created:** totals grow by exactly that farm's areas.

## Gotchas

- Any farm written earlier in the run changes the numbers. Restart for the seed totals.
