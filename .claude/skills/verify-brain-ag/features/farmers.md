# Farmers

Register and maintain rural producers identified by a unique CPF or CNPJ.

## Sub-features

- `create`, `read` (by id or document), `list`, `update`, `delete`
- `document`: CPF/CNPJ validated and stored as digits only

## How to get to it (user POV)

- `POST /farmer`, `GET /farmer`, `GET /farmer/:idOrDocument`, `PATCH /farmer/:id`, `DELETE /farmer/:id`

## Driving it with verify.mjs

Preconditions: baseline.

- **Create:** `req POST /farmer '{"name":"Maria Teste","document":"292.057.320-95"}'` → 201 with `id`; `sql "select document from farmers where name='Maria Teste'"` → `29205732095`.
- **Duplicate:** repeat the create → 400 `farmer.duplicate.document`; still one row.
- **Invalid document:** document `123` → 400 `farmer.invalid.document`.
- **Read by document:** `req GET /farmer/39119901038` → 200, Antonio.
- **Update:** `req PATCH /farmer/<id> '{"name":"Maria Alterada"}'` → 200, empty body; confirm with `sql`.
- **Delete with farms:** `req DELETE /farmer/b7bd191c-6e93-4029-9d42-15be407cb8e9` → 400 `there.are.farms.for.this.farmer`.
- **Delete:** `req DELETE /farmer/<id>` → 200; GET then returns 404.

## Gotchas

- Read by document needs digits only.
- PATCH and DELETE accept only the id, not the document.
