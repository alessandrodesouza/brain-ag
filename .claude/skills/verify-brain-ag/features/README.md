# brain-ag verification map

Read this index, then use the matching file as the recipe.

## Baseline

- Instance started by `verify.mjs up`, with `doctor` all `ok`.
- Seed: 2 farmers and 3 farms, from `prisma/seed.js`.
  - Antonio `b7bd191c-6e93-4029-9d42-15be407cb8e9`, document `39119901038`, 2 farms
  - Pedro `d50fc2b1-e672-421a-a148-530e90cf1bfc`, document `05520212023`, 1 farm
- Valid unused documents: `292.057.320-95` (CPF), `33.487.511/0001-39` (CNPJ).
- For a clean baseline after writes, run `down` and `up`.

## Features

- [Farmers](farmers.md): create, read, update, delete, unique document.
- [Farms](farms.md): create, read, filter, update, delete, area rules.
- [Dashboard](dashboard.md): totals by farm, state and crop.

Errors come as `{"message","field"}`. A lookup with no match returns 404 with an empty body.
