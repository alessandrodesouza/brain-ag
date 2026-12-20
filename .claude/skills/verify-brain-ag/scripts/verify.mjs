#!/usr/bin/env node
// Drives a disposable brain-ag instance: own Postgres container, own ports, never .env.
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const USAGE = `usage: verify.mjs <command> [--dir <checkout>]
  up                                start Postgres, migrate, seed, build and start the API
  doctor                            is this instance worth driving?
  req <METHOD> <path> [json]        send a request and save it as evidence  [--name <label>]
  sql <query>                       read-only query, saved as evidence      [--name <label>]
  down                              stop what "up" started, keep the evidence`;

const args = process.argv.slice(2);
function option(name) {
  const i = args.indexOf(`--${name}`);
  if (i < 0) return undefined;
  const value = args[i + 1];
  if (!value) die(USAGE, 2);
  args.splice(i, 2);
  return value;
}
function die(message, code = 1) {
  console.error(message);
  process.exit(code);
}

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.resolve(option('dir') ?? path.join(here, '../../../..'));
const label = option('name');
const [command, ...rest] = args;
const root = path.join(dir, '.verify');
const stateFile = path.join(root, 'state.json');
const IMAGE = process.env.VERIFY_PG_IMAGE ?? 'postgres:17';

const readState = () =>
  fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, 'utf8')) : null;
const writeState = (s) => fs.writeFileSync(stateFile, JSON.stringify(s, null, 2));
const needState = () => readState() ?? die('No instance here. Run "up" first.');

function run(cmd, argv, extra = {}) {
  const r = spawnSync(cmd, argv, { cwd: dir, encoding: 'utf8', ...extra });
  if (r.error) throw new Error(`${cmd}: ${r.error.message}`);
  if (r.status !== 0)
    throw new Error(`${cmd} ${argv.join(' ')} failed (${r.status})\n${r.stdout ?? ''}${r.stderr ?? ''}`);
  return (r.stdout ?? '').trim();
}
const git = (...argv) => run('git', argv);

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

async function until(what, seconds, check) {
  const end = Date.now() + seconds * 1000;
  let last;
  while (Date.now() < end) {
    try {
      const value = await check();
      if (value) return value;
    } catch (e) {
      last = e;
    }
    await sleep(500);
  }
  throw new Error(`Timed out waiting for ${what}${last ? `: ${last.message}` : ''}`);
}

// The PID may have been reused, so check that it is still our server.
function appAlive(state) {
  if (!state.pid) return false;
  const r = spawnSync('ps', ['-o', 'args=', '-p', String(state.pid)], { encoding: 'utf8' });
  return r.status === 0 && r.stdout.includes(path.join(dir, 'dist/main'));
}

function evidence(state, name, ext, text) {
  const folder = path.join(root, 'evidence', state.run);
  fs.mkdirSync(folder, { recursive: true });
  state.seq = (state.seq ?? 0) + 1;
  writeState(state);
  const safe = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
  const file = path.join(folder, `${String(state.seq).padStart(2, '0')}-${safe}.${ext}`);
  fs.writeFileSync(file, text);
  console.log(`evidence: ${file}`);
}

async function up() {
  if (readState()) die('An instance is already registered here. Run "doctor" or "down".');
  const docker = spawnSync('docker', ['info', '--format', '{{.ServerVersion}}'], { encoding: 'utf8' });
  if (docker.error || docker.status !== 0)
    die('Docker is not reachable. Start Docker (on WSL, also enable the integration for this distro in Docker Desktop > Settings > Resources > WSL integration).');

  fs.mkdirSync(root, { recursive: true });
  const id = randomBytes(3).toString('hex');
  const state = {
    run: `${new Date().toISOString().replace(/[:.]/g, '-')}-${id}`,
    container: `verify-brain-ag-${id}`,
    sha: git('rev-parse', 'HEAD'),
    dirty: git('status', '--porcelain') !== '',
    appPort: await freePort(),
    log: path.join(root, `app-${id}.log`),
  };
  writeState(state);
  try {
    const password = randomBytes(12).toString('hex');
    console.log(`starting ${IMAGE} as ${state.container}`);
    run('docker', ['run', '-d', '--rm', '--name', state.container,
      '-e', 'POSTGRES_USER=verify', '-e', 'POSTGRES_DB=verify', '-e', 'POSTGRES_PASSWORD',
      '-p', '127.0.0.1::5432', IMAGE],
      { env: { ...process.env, POSTGRES_PASSWORD: password } });
    // TCP check: during init the image only listens on the unix socket.
    await until('Postgres', 60, () =>
      spawnSync('docker', ['exec', state.container, 'pg_isready', '-h', '127.0.0.1', '-U', 'verify']).status === 0);
    state.dbPort = Number(run('docker', ['port', state.container, '5432/tcp']).split('\n')[0].split(':').pop());
    writeState(state);

    const env = {
      ...process.env,
      DATABASE_URL: `postgresql://verify:${password}@127.0.0.1:${state.dbPort}/verify?schema=public`,
      PORT: String(state.appPort),
    };
    if (!fs.existsSync(path.join(dir, 'node_modules'))) {
      console.log('installing dependencies');
      run('npm', ['ci'], { env });
    }
    console.log('migrating, seeding and building');
    run('npx', ['prisma', 'generate'], { env });
    run('npx', ['prisma', 'migrate', 'deploy'], { env });
    run('npx', ['prisma', 'db', 'seed'], { env });
    run('npm', ['run', 'build'], { env });

    const out = fs.openSync(state.log, 'a');
    const child = spawn(process.execPath, [path.join(dir, 'dist/main')], {
      cwd: dir, env, detached: true, stdio: ['ignore', out, out],
    });
    child.unref();
    state.pid = child.pid;
    state.builtAt = Date.now();
    writeState(state);
    await until('the API', 40, async () => {
      if (!appAlive(state)) die(`API exited. Log: ${state.log}\n${fs.readFileSync(state.log, 'utf8').slice(-2000)}`);
      const r = await fetch(`http://127.0.0.1:${state.appPort}/farm/dashboard/totalizers`);
      return r.ok && (await r.json()).numberOfFarms > 0;
    });
  } catch (e) {
    console.error(e.message);
    await down();
    process.exit(1);
  }
  console.log(`ready: http://127.0.0.1:${state.appPort}  (commit ${state.sha.slice(0, 7)}${state.dirty ? ' + local changes' : ''})`);
}

async function doctor() {
  const state = needState();
  const checks = [];
  const check = async (name, fn) => {
    try { checks.push([name, await fn()]); } catch (e) { checks.push([name, false, e.message]); }
  };
  await check('API process started by this run is alive', () => appAlive(state));
  await check('API answers on its port', async () =>
    (await (await fetch(`http://127.0.0.1:${state.appPort}/`)).text()) === 'ok');
  await check('database answers', () =>
    spawnSync('docker', ['exec', state.container, 'pg_isready', '-h', '127.0.0.1', '-U', 'verify']).status === 0);
  await check('build matches the checked-out commit', () => git('rev-parse', 'HEAD') === state.sha);
  await check('no source changed since the build', () =>
    !['src', 'prisma'].some((d) =>
      fs.readdirSync(path.join(dir, d), { recursive: true }).some((f) => {
        const s = fs.statSync(path.join(dir, d, f));
        return s.isFile() && s.mtimeMs > state.builtAt;
      })));
  for (const [name, ok, why] of checks) console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${why ? `: ${why}` : ''}`);
  if (checks.some(([, ok]) => !ok)) die('Not worth driving. Run "down" and then "up".');
}

async function req([method, route, body]) {
  if (!method || !route?.startsWith('/')) die(USAGE, 2);
  const state = needState();
  const r = await fetch(`http://127.0.0.1:${state.appPort}${route}`, {
    method: method.toUpperCase(),
    headers: body ? { 'content-type': 'application/json' } : {},
    body,
  });
  const text = await r.text();
  let shown = text;
  try { shown = JSON.stringify(JSON.parse(text), null, 2); } catch {}
  const report = `commit ${state.sha}${state.dirty ? ' + local changes' : ''}\n` +
    `${method.toUpperCase()} ${route}\n${body ?? ''}\n\nHTTP ${r.status}\n${shown}\n`;
  console.log(report);
  evidence(state, label ?? `${method} ${route}`, 'txt', report);
}

function sql([query]) {
  if (!query) die(USAGE, 2);
  const state = needState();
  const out = run('docker', ['exec', '-e', 'PGOPTIONS=-c default_transaction_read_only=on', state.container,
    'psql', '-U', 'verify', '-d', 'verify', '-v', 'ON_ERROR_STOP=1', '-c', query]);
  const report = `${query}\n\n${out}\n`;
  console.log(report);
  evidence(state, label ?? 'sql', 'txt', report);
}

async function down() {
  const state = readState();
  if (!state) return console.log('Nothing to stop.');
  if (appAlive(state)) {
    process.kill(state.pid, 'SIGTERM');
    await until('the API to stop', 10, () => !appAlive(state));
  }
  const listed = spawnSync('docker', ['ps', '-aq', '--filter', `name=^${state.container}$`], { encoding: 'utf8' });
  if (listed.error || listed.status !== 0)
    die(`Docker is not reachable, so ${state.container} may still be running. Start Docker and run "down" again.`);
  if (listed.stdout.trim()) run('docker', ['rm', '-f', state.container]);
  fs.rmSync(stateFile);
  console.log(`stopped. Evidence kept in ${path.join(root, 'evidence')}`);
}

const commands = { up, doctor, req: () => req(rest), sql: () => sql(rest), down };
if (!commands[command]) die(USAGE, 2);
try {
  await commands[command]();
} catch (e) {
  die(e.message);
}
