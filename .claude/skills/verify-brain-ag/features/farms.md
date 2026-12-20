# Farms

Register farms of a farmer, with areas and crops.

## Sub-features

- `create`, `read`, `list`, `filter` by farmer, `update`, `delete`
- `areas`: cultivable area is the sum of the crops; cultivable plus vegetation cannot exceed total

## How to get to it (user POV)

- `POST /farm`, `GET /farm`, `GET /farm?farmer=<farmerId>`, `GET /farm/:id`, `PATCH /farm/:id`, `DELETE /farm/:id`

## Driving it with verify.mjs

Preconditions: baseline.

- **Create:** `req POST /farm '{"name":"Fazenda Teste","city":"Campinas","state":"sp","totalArea":100,"vegetationArea":20,"farmerId":"d50fc2b1-e672-421a-a148-530e90cf1bfc","crops":[{"type":"soy","totalArea":30},{"type":"corn","totalArea":10}]}'` → 201; `sql "select city,state,\"cultivableArea\" from farms where name='Fazenda Teste'"` → `CAMPINAS`, `SP`, `40`.
- **Areas too large:** same body with `"totalArea":50` → 400; no new row.
- **Unknown farmer:** `farmerId` `00000000-0000-4000-8000-000000000000` → 404 `farmer.not.found`.
- **Filter:** `req GET '/farm?farmer=b7bd191c-6e93-4029-9d42-15be407cb8e9'` → 2 farms.
- **Update crops:** `req PATCH /farm/<id> '{"crops":[{"type":"coffee","totalArea":25}]}'` → 200; `cultivableArea` becomes `25`.
- **Delete:** `req DELETE /farm/<id>` → 200; GET then returns 404.

## Gotchas

- Column names are camelCase, so quote them in SQL.
- Crop types: `soy`, `corn`, `cotton`, `coffee`, `sugarCane`.
