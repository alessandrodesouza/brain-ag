---
name: verify-brain-ag
description: Drive the real brain-ag HTTP API against a disposable PostgreSQL and capture evidence. Use to prove any change to farmer, farm or dashboard endpoints, Prisma schema, migrations or seed.
---

# Verify brain-ag

Surface: JSON HTTP API (NestJS). Jest e2e tests mock Prisma, so only this skill proves database behaviour.

`V=.claude/skills/verify-brain-ag/scripts/verify.mjs` in the commands below. Needs Docker and Node 22+.

## Launch

```bash
node $V up
```

Starts a throwaway Postgres container and the built API, both on free ports, then migrates and seeds. It prints `ready: http://127.0.0.1:<port>` once seeded data is served. The first run also downloads the image, so run it in the background or with a long timeout. It passes its own `DATABASE_URL`, so `.env` is never used.

One instance per checkout; separate git worktrees can run side by side.

**Before state:** create a worktree at the base commit and drive it with this same script: `node $V up --dir <worktree>`. Pass `--dir` to every command for that instance, and run `down` before removing the worktree.

## Doctor

```bash
node $V doctor
```

Run it before the first drive and whenever something looks off. It also fails when the source changed after the build: run `down`, then `up`.

## Drive

```bash
node $V req POST /farmer '{"name":"Maria Teste","document":"292.057.320-95"}' --name create-farmer
node $V sql 'select id, document, name from farmers order by name' --name farmers-after
```

Pick the recipe from [features/README.md](features/README.md). `sql` is read-only: change data through the API only.

## Evidence

`req` and `sql` save numbered files in `.verify/evidence/<run>/` (ignored by git), with the commit, request, status and body.

- A write needs three items: the request, its response, and a `sql` or GET showing the stored result.
- A rejected request needs the status, the `message`, and proof that nothing was stored.
- The repo is public: paste only seed or made-up data into a PR.

## Cleanup

```bash
node $V down
```

Stops only the process and container this run started. Evidence stays.
