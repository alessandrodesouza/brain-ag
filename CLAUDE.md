# brain-ag

NestJS + Prisma + PostgreSQL API for farmers and farms.

- `npm run lint` rewrites files (`--fix`). To only check: `npx eslint "{src,test}/**/*.ts"`.
- `test/*.e2e-spec.ts` mock Prisma, so they never prove database behaviour. Use the `verify-brain-ag` skill for that.
- `.env` points to the developer's own database. Never migrate, seed or write to it during verification.

## Agent skills

### Issue tracker

Issues live in GitHub Issues of `alessandrodesouza/brain-ag`, a public repo. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: `GLOSSARY.md` and `docs/adr/` at the root, created when first needed. See `docs/agents/domain.md`.
