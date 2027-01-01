// Comando único de verificação. Uso:
//   node scripts/verify.mjs                      o que mudou em relação a develop
//   node scripts/verify.mjs --full               acrescenta as verificações lentas da CI
//   node scripts/verify.mjs --area app|backend   só essa área, mesmo sem alterações
//   node scripts/verify.mjs --area database --full   cria a base do zero e testa-a; precisa de Docker
// Saída: 0 passou, 1 falhou, 3 não foi possível verificar.
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { selectChecks } from './ci-paths.mjs';

export class CannotVerify extends Error {}

const SUPABASE = ['--yes', 'supabase@3.8.0'];

const CHECKS = {
  app: {
    fast: [
      ['Lint', 'npm', ['run', 'lint']],
      ['Tipos', 'npx', ['--no-install', 'tsc', '--noEmit']],
      ['Testes da app', 'npm', ['test', '--', '--ci', '--runInBand']],
    ],
    full: [
      ['Dependências Expo', 'npx', ['--no-install', 'expo', 'install', '--check']],
      ['Exportação iOS', 'npx', ['--no-install', 'expo', 'export', '--platform', 'ios', '--output-dir', 'dist']],
    ],
  },
  backend: { fast: [['Testes do backend', 'npm', ['test']]], full: [] },
  database: {
    fast: [['Criar a base do zero', 'npx', [...SUPABASE, 'db', 'start']]],
    full: [['Testes de acesso', 'npx', [...SUPABASE, 'test', 'db']]],
  },
  scripts: {
    fast: [['Testes dos scripts', 'node', ['--test', 'scripts/*.test.mjs', '.github/release/*.test.cjs']]],
    full: [],
  },
};

function git(root, ...args) {
  return execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
}

// Alterações desde develop, com ou sem commit, e a impressão digital do seu conteúdo.
export function readChanges(root) {
  let base;
  try {
    base = git(root, 'merge-base', 'HEAD', 'origin/develop').trim();
  } catch {
    throw new CannotVerify('Falta origin/develop. Correr: git fetch origin develop');
  }
  const list = (...args) => git(root, ...args).split('\0').filter(Boolean);
  const untracked = list('ls-files', '--others', '--exclude-standard', '-z');
  const files = [...new Set([...list('diff', '--name-only', '--no-renames', '-z', base), ...untracked])].sort();
  const hash = createHash('sha256').update(base);
  for (const file of files) {
    const full = path.join(root, file);
    const isFile = existsSync(full) && lstatSync(full).isFile();
    hash.update(`\0${file}\0`).update(isFile ? readFileSync(full) : 'sem conteúdo');
  }
  return { files, fingerprint: hash.digest('hex') };
}

export function selectAreas(files) {
  const { app, backend, database } = selectChecks(files);
  const scripts = files.some(file => /^(scripts|\.githooks|\.github)\//.test(file) && !/\.md$/i.test(file));
  return { areas: Object.entries({ app, backend, scripts }).filter(([, on]) => on).map(([name]) => name), database };
}

function assertReady(root, areas) {
  const wanted = readFileSync(path.join(root, '.nvmrc'), 'utf8').trim();
  const current = process.versions.node;
  if (current.split('.')[0] !== wanted.split('.')[0]) {
    throw new CannotVerify(`O projeto usa Node ${wanted} e este computador tem ${current}.`);
  }
  if (current !== wanted) console.warn(`Aviso: o projeto fixa Node ${wanted} e está a correr ${current}.`);
  for (const area of areas.filter(name => existsSync(path.join(root, name, 'package.json')))) {
    if (!existsSync(path.join(root, area, 'node_modules'))) {
      throw new CannotVerify(`Faltam dependências. Correr: cd ${area} && npm ci`);
    }
  }
}

function runCheck(root, area, [label, command, args]) {
  return new Promise(resolve => {
    const started = Date.now();
    const child = spawn(command, args, {
      cwd: ['scripts', 'database'].includes(area) ? root : path.join(root, area),
      env: { ...process.env, CI: 'true' },
      shell: process.platform === 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    child.stdout.on('data', chunk => { output += chunk; });
    child.stderr.on('data', chunk => { output += chunk; });
    const finish = ok => resolve({ label, ok, output, seconds: Math.round((Date.now() - started) / 1000) });
    child.on('error', error => { output += error.message; finish(false); });
    child.on('close', code => finish(code === 0));
  });
}

export async function verify(root, { full = false, area } = {}) {
  if (area && !CHECKS[area]) throw new CannotVerify(`Área desconhecida: ${area}`);
  const { areas, database } = area ? { areas: [area], database: false } : selectAreas(readChanges(root).files);
  assertReady(root, areas);
  const results = [];
  // As rápidas correm em paralelo; as lentas só depois, para não competirem com os testes.
  for (const group of full ? ['fast', 'full'] : ['fast']) {
    const checks = areas.flatMap(name => CHECKS[name][group].map(check => runCheck(root, name, check)));
    results.push(...await Promise.all(checks));
  }
  return { ok: results.every(result => result.ok), results, database };
}

export function report({ ok, results, database }, showAll = false) {
  const note = database ? ['Base de dados por testar aqui: a CI cria-a do zero e testa-a no PR.'] : [];
  if (!results.length) return note[0] ?? 'Nada para verificar: só mudaram documentos, ou nada mudou.';
  const details = results.filter(result => showAll || !result.ok)
    .map(result => `\n--- ${result.label} ---\n${result.output.trim()}\n`);
  const summary = results.map(result => `${result.ok ? '✓' : '✗'} ${result.label} (${result.seconds} s)`);
  return [...details, ...summary, ...note, ok ? 'Verificação aprovada.' : 'Verificação falhou.'].join('\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const at = args.indexOf('--area');
  try {
    const root = git(process.cwd(), 'rev-parse', '--show-toplevel').trim();
    const outcome = await verify(root, { full: args.includes('--full'), area: at < 0 ? undefined : args[at + 1] ?? '' });
    console.log(report(outcome, Boolean(process.env.CI)));
    process.exitCode = outcome.ok ? 0 : 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = error instanceof CannotVerify ? 3 : 1;
  }
}
